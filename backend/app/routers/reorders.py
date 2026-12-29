import csv
from datetime import datetime, timezone
import io

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..models import InventoryComponent, PurchaseOrder, PurchaseOrderDraft
from ..replenishment import (
    DEFAULT_REVIEW_PERIOD_DAYS,
    build_reorder_planner,
    calculate_replenishment_plan,
)
from ..schemas import (
    PurchaseOrderDraftCreate,
    PurchaseOrderDraftOut,
    PurchaseOrderDraftUpdate,
    ReorderPlannerResponseOut,
)

router = APIRouter(prefix="/api/reorders", tags=["Reorders & Drafts"])


def _serialize_draft(draft: PurchaseOrderDraft) -> PurchaseOrderDraftOut:
    return PurchaseOrderDraftOut(
        id=draft.id,
        draft_number=draft.draft_number,
        component_id=draft.component_id,
        component_slug=draft.component.slug,
        component_sku=draft.component.sku,
        component_name=draft.component.name,
        category=draft.component.category,
        unit=draft.component.unit,
        supplier_id=draft.supplier_id,
        supplier_name=draft.supplier.name,
        recommended_qty=draft.recommended_qty,
        draft_qty=draft.draft_qty,
        unit_cost_inr=draft.unit_cost_inr,
        estimated_cost_inr=draft.estimated_cost_inr,
        latest_safe_order_date=draft.latest_safe_order_date,
        order_deadline_label=draft.order_deadline_label,
        risk_level=draft.risk_level,  # type: ignore[arg-type]
        projected_stock_after=draft.projected_stock_after,
        calculation_note=draft.calculation_note,
        status="draft",
        notes=draft.notes,
        created_at=draft.created_at,
        updated_at=draft.updated_at,
    )


def _generate_draft_number(db: Session) -> str:
    last_draft = (
        db.query(PurchaseOrderDraft)
        .order_by(PurchaseOrderDraft.id.desc())
        .first()
    )
    next_seq = (last_draft.id + 1) if last_draft else 1
    candidate = f"DRF-2026-{next_seq:04d}"
    while db.query(PurchaseOrderDraft).filter_by(draft_number=candidate).first() is not None:
        next_seq += 1
        candidate = f"DRF-2026-{next_seq:04d}"
    return candidate


@router.get("", response_model=ReorderPlannerResponseOut)
def get_reorder_plan(
    review_period_days: int = Query(
        default=DEFAULT_REVIEW_PERIOD_DAYS,
        ge=1,
        le=60,
        description="Review period horizon in days added on top of supplier lead time",
    ),
    db: Session = Depends(get_db),
) -> ReorderPlannerResponseOut:
    components = (
        db.query(InventoryComponent)
        .options(
            joinedload(InventoryComponent.supplier),
            joinedload(InventoryComponent.consumption_records),
            joinedload(InventoryComponent.purchase_orders).joinedload(PurchaseOrder.supplier),
        )
        .order_by(InventoryComponent.id.asc())
        .all()
    )
    drafts = db.query(PurchaseOrderDraft).all()
    plan = build_reorder_planner(components, drafts, review_period_days=review_period_days)
    return ReorderPlannerResponseOut(**plan)


@router.get("/drafts", response_model=list[PurchaseOrderDraftOut])
def list_drafts(db: Session = Depends(get_db)) -> list[PurchaseOrderDraftOut]:
    drafts = (
        db.query(PurchaseOrderDraft)
        .options(
            joinedload(PurchaseOrderDraft.component),
            joinedload(PurchaseOrderDraft.supplier),
        )
        .order_by(PurchaseOrderDraft.updated_at.desc(), PurchaseOrderDraft.id.desc())
        .all()
    )
    return [_serialize_draft(d) for d in drafts]


@router.get("/drafts/export.csv")
def export_drafts_csv(db: Session = Depends(get_db)) -> Response:
    drafts = (
        db.query(PurchaseOrderDraft)
        .options(
            joinedload(PurchaseOrderDraft.component),
            joinedload(PurchaseOrderDraft.supplier),
        )
        .order_by(PurchaseOrderDraft.id.asc())
        .all()
    )

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "Draft Number",
            "Status",
            "SKU",
            "Component Name",
            "Category",
            "Supplier",
            "Risk Level",
            "Recommended Qty",
            "Draft Qty",
            "Unit",
            "Unit Cost (INR)",
            "Estimated Cost (INR)",
            "Latest Safe Order Date",
            "Order Deadline",
            "Projected Stock After",
            "Notes",
        ]
    )
    for d in drafts:
        writer.writerow(
            [
                d.draft_number,
                "DRAFT - HUMAN REVIEW",
                d.component.sku,
                d.component.name,
                d.component.category,
                d.supplier.name,
                d.risk_level,
                d.recommended_qty,
                d.draft_qty,
                d.component.unit,
                f"{d.unit_cost_inr:.2f}",
                f"{d.estimated_cost_inr:.2f}",
                d.latest_safe_order_date.isoformat() if d.latest_safe_order_date else "",
                d.order_deadline_label,
                d.projected_stock_after,
                d.notes or "",
            ]
        )

    csv_bytes = buffer.getvalue()
    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="inventoro-purchase-drafts.csv"'
        },
    )


@router.post("/drafts", response_model=PurchaseOrderDraftOut, status_code=status.HTTP_201_CREATED)
def create_draft(
    payload: PurchaseOrderDraftCreate,
    db: Session = Depends(get_db),
) -> PurchaseOrderDraftOut:
    component = (
        db.query(InventoryComponent)
        .options(
            joinedload(InventoryComponent.supplier),
            joinedload(InventoryComponent.consumption_records),
            joinedload(InventoryComponent.purchase_orders).joinedload(PurchaseOrder.supplier),
        )
        .filter(InventoryComponent.id == payload.component_id)
        .first()
    )
    if component is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Component with id {payload.component_id} not found.",
        )

    plan = calculate_replenishment_plan(
        component=component,
        review_period_days=payload.review_period_days,
    )

    net_pos = component.current_stock + plan["incoming_covered_qty"]
    projected_after = max(0, round(net_pos + payload.draft_qty - plan["total_coverage_demand"]))
    estimated_cost = round(payload.draft_qty * float(component.unit_cost_inr), 2)

    draft = PurchaseOrderDraft(
        draft_number=_generate_draft_number(db),
        component_id=component.id,
        supplier_id=component.supplier_id,
        recommended_qty=plan["recommended_qty"],
        draft_qty=payload.draft_qty,
        unit_cost_inr=float(component.unit_cost_inr),
        estimated_cost_inr=estimated_cost,
        latest_safe_order_date=plan["latest_safe_order_date"],
        order_deadline_label=plan["order_deadline_label"],
        risk_level=plan["risk_level"],
        projected_stock_after=projected_after,
        calculation_note=plan["explanation"][:495],
        status="draft",
        notes=payload.notes.strip() if payload.notes else None,
    )
    db.add(draft)
    db.commit()
    db.refresh(draft)
    return _serialize_draft(draft)


@router.patch("/drafts/{draft_id}", response_model=PurchaseOrderDraftOut)
def update_draft(
    draft_id: int,
    payload: PurchaseOrderDraftUpdate,
    db: Session = Depends(get_db),
) -> PurchaseOrderDraftOut:
    draft = (
        db.query(PurchaseOrderDraft)
        .options(
            joinedload(PurchaseOrderDraft.component).joinedload(InventoryComponent.supplier),
            joinedload(PurchaseOrderDraft.component).joinedload(InventoryComponent.consumption_records),
            joinedload(PurchaseOrderDraft.component)
            .joinedload(InventoryComponent.purchase_orders)
            .joinedload(PurchaseOrder.supplier),
            joinedload(PurchaseOrderDraft.supplier),
        )
        .filter(PurchaseOrderDraft.id == draft_id)
        .first()
    )
    if draft is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Purchase draft with id {draft_id} not found.",
        )

    if payload.draft_qty is not None:
        plan = calculate_replenishment_plan(component=draft.component)
        net_pos = draft.component.current_stock + plan["incoming_covered_qty"]
        draft.draft_qty = payload.draft_qty
        draft.estimated_cost_inr = round(payload.draft_qty * draft.unit_cost_inr, 2)
        draft.projected_stock_after = max(
            0, round(net_pos + payload.draft_qty - plan["total_coverage_demand"])
        )

    if payload.notes is not None:
        draft.notes = payload.notes.strip() or None

    draft.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(draft)
    return _serialize_draft(draft)


@router.delete("/drafts/{draft_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_draft(
    draft_id: int,
    db: Session = Depends(get_db),
) -> Response:
    draft = db.get(PurchaseOrderDraft, draft_id)
    if draft is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Purchase draft with id {draft_id} not found.",
        )
    db.delete(draft)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
