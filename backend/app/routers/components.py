from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from ..cache import invalidate_component_cache
from ..database import get_db
from ..models import ConsumptionRecord, InventoryComponent, Supplier
from ..schemas import (
    ComponentConsumptionOut,
    ComponentCreate,
    ComponentDetailOut,
    ComponentOut,
    ConsumptionRecordOut,
    RiskStatus,
    StockUpdate,
)
from ..services import (
    SNAPSHOT_DATE,
    find_component_by_identifier,
    serialize_component,
    serialize_component_detail,
    slugify_sku,
)

router = APIRouter(prefix="/api/components", tags=["Components"])


@router.get("", response_model=list[ComponentOut])
def list_components(
    category: str | None = Query(default=None, description="Filter by component category"),
    risk_status: RiskStatus | None = Query(
        default=None, alias="status", description="Filter by derived risk status"
    ),
    search: str | None = Query(default=None, description="Search by SKU, name, or supplier"),
    db: Session = Depends(get_db),
) -> list[ComponentOut]:
    query = db.query(InventoryComponent).options(joinedload(InventoryComponent.supplier))

    if category:
        query = query.filter(InventoryComponent.category.ilike(category.strip()))

    if search:
        term = f"%{search.strip()}%"
        query = query.join(Supplier).filter(
            or_(
                InventoryComponent.sku.ilike(term),
                InventoryComponent.name.ilike(term),
                Supplier.name.ilike(term),
            )
        )

    items = query.order_by(InventoryComponent.id.asc()).all()
    results = [serialize_component(item) for item in items]

    if risk_status:
        results = [item for item in results if item.status == risk_status]

    return results


@router.get("/{component_id}", response_model=ComponentDetailOut)
def get_component_detail(
    component_id: str,
    db: Session = Depends(get_db),
) -> ComponentDetailOut:
    component = find_component_by_identifier(db, component_id)
    if component is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Component '{component_id}' not found.",
        )
    return serialize_component_detail(component)


@router.post("", response_model=ComponentDetailOut, status_code=status.HTTP_201_CREATED)
def create_component(
    payload: ComponentCreate,
    db: Session = Depends(get_db),
) -> ComponentDetailOut:
    if payload.safety_stock > payload.max_capacity:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="safety_stock cannot exceed max_capacity.",
        )
    if payload.reorder_point > payload.max_capacity:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="reorder_point cannot exceed max_capacity.",
        )

    supplier = db.get(Supplier, payload.supplier_id)
    if supplier is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Supplier with id {payload.supplier_id} not found.",
        )

    sku = payload.sku.strip().upper()
    existing_sku = db.query(InventoryComponent).filter_by(sku=sku).first()
    if existing_sku is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Component with SKU '{sku}' already exists.",
        )

    base_slug = slugify_sku(payload.slug or sku)
    slug = base_slug
    counter = 2
    while db.query(InventoryComponent).filter_by(slug=slug).first() is not None:
        slug = f"{base_slug}-{counter}"
        counter += 1

    component = InventoryComponent(
        slug=slug,
        sku=sku,
        name=payload.name.strip(),
        category=payload.category.strip(),
        plant_zone=payload.plant_zone.strip(),
        unit=payload.unit.strip(),
        current_stock=payload.current_stock,
        safety_stock=payload.safety_stock,
        reorder_point=payload.reorder_point,
        max_capacity=payload.max_capacity,
        daily_usage=payload.daily_usage,
        unit_cost_inr=payload.unit_cost_inr,
        operational_criticality=payload.operational_criticality,
        supplier_lead_time_days=payload.supplier_lead_time_days or supplier.lead_time_days,
        min_order_qty=payload.min_order_qty,
        pack_size=payload.pack_size,
        alert_note=payload.alert_note.strip(),
        supplier_id=supplier.id,
    )
    db.add(component)
    db.flush()

    # Add an initial snapshot consumption row so chart history endpoints always return data
    db.add(
        ConsumptionRecord(
            component_id=component.id,
            record_date=SNAPSHOT_DATE,
            units_consumed=max(0, round(component.daily_usage)),
            stock_end_of_day=component.current_stock,
            shift_note="Initial stock record",
        )
    )
    db.commit()
    db.refresh(component)
    invalidate_component_cache(component.id)
    return serialize_component_detail(component)


@router.patch("/{component_id}/stock", response_model=ComponentDetailOut)
def update_component_stock(
    component_id: str,
    payload: StockUpdate,
    db: Session = Depends(get_db),
) -> ComponentDetailOut:
    component = find_component_by_identifier(db, component_id)
    if component is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Component '{component_id}' not found.",
        )

    if payload.current_stock is None and payload.delta is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide either 'current_stock' or 'delta'.",
        )

    new_stock = (
        payload.current_stock
        if payload.current_stock is not None
        else component.current_stock + (payload.delta or 0)
    )
    if new_stock < 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Stock level cannot be negative.",
        )

    component.current_stock = new_stock
    component.updated_at = datetime.now(timezone.utc)

    # Keep the latest snapshot-date consumption record aligned with the updated stock
    latest_record = (
        db.query(ConsumptionRecord)
        .filter_by(component_id=component.id, record_date=SNAPSHOT_DATE)
        .first()
    )
    if latest_record is not None:
        latest_record.stock_end_of_day = new_stock
        if payload.note:
            latest_record.shift_note = payload.note

    db.commit()
    db.refresh(component)
    invalidate_component_cache(component.id)
    return serialize_component_detail(component)


@router.get("/{component_id}/consumption", response_model=ComponentConsumptionOut)
def get_component_consumption(
    component_id: str,
    days: int = Query(default=30, ge=1, le=365, description="Number of most recent days"),
    db: Session = Depends(get_db),
) -> ComponentConsumptionOut:
    component = find_component_by_identifier(db, component_id)
    if component is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Component '{component_id}' not found.",
        )

    records = (
        db.query(ConsumptionRecord)
        .filter_by(component_id=component.id)
        .order_by(ConsumptionRecord.record_date.desc())
        .limit(days)
        .all()
    )
    records.reverse()

    return ComponentConsumptionOut(
        component_id=component.id,
        slug=component.slug,
        sku=component.sku,
        name=component.name,
        unit=component.unit,
        records=[ConsumptionRecordOut.model_validate(r) for r in records],
    )
