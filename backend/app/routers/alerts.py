from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..models import InventoryComponent, PurchaseOrder
from ..risk_engine import (
    DEFAULT_RISK_HORIZON,
    RISK_THRESHOLDS_DOC,
    evaluate_component_risk,
    evaluate_fleet_risk,
)
from ..schemas import (
    AlertsResponseOut,
    ComponentRiskDetailOut,
    ComponentRiskOut,
    OperationalCriticality,
    RiskStatus,
    RiskThresholdsOut,
)
from ..services import SNAPSHOT_DATE, find_component_by_identifier

router = APIRouter(prefix="/api/alerts", tags=["Alerts & Risk"])


@router.get("", response_model=AlertsResponseOut)
def list_risk_alerts(
    horizon: int = Query(
        default=DEFAULT_RISK_HORIZON,
        ge=7,
        le=30,
        description="Simulation horizon in days (7–30)",
    ),
    severity: RiskStatus | None = Query(
        default=None,
        description="Filter by risk category: critical, warning, or healthy",
    ),
    search: str | None = Query(
        default=None,
        description="Search by component name, SKU, or supplier",
    ),
    category: str | None = Query(
        default=None,
        description="Filter by component category",
    ),
    criticality: OperationalCriticality | None = Query(
        default=None,
        description="Filter by operational criticality",
    ),
    unpreventable_only: bool = Query(
        default=False,
        description="Return only shortages that cannot be prevented by standard lead time",
    ),
    db: Session = Depends(get_db),
) -> AlertsResponseOut:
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

    all_risks = evaluate_fleet_risk(components, horizon=horizon)

    critical_count = sum(1 for r in all_risks if r["severity"] == "critical")
    warning_count = sum(1 for r in all_risks if r["severity"] == "warning")
    healthy_count = sum(1 for r in all_risks if r["severity"] == "healthy")
    unpreventable_count = sum(1 for r in all_risks if not r["standard_delivery_in_time"])
    delayed_po_count = sum(1 for r in all_risks if r["delayed_po_after_shortage"])
    overdue_count = sum(
        1
        for r in all_risks
        if r["days_remaining_to_order"] is not None and r["days_remaining_to_order"] < 0
    )

    filtered = all_risks
    if severity:
        filtered = [r for r in filtered if r["severity"] == severity]
    if category:
        cat_lower = category.strip().lower()
        filtered = [r for r in filtered if r["category"].lower() == cat_lower]
    if criticality:
        filtered = [r for r in filtered if r["operational_criticality"] == criticality]
    if unpreventable_only:
        filtered = [r for r in filtered if not r["standard_delivery_in_time"]]
    if search:
        term = search.strip().lower()
        filtered = [
            r
            for r in filtered
            if term in r["component_name"].lower()
            or term in r["sku"].lower()
            or term in r["supplier_name"].lower()
            or term in r["category"].lower()
        ]

    snapshot = all_risks[0]["snapshot_date"] if all_risks else SNAPSHOT_DATE

    return AlertsResponseOut(
        snapshot_date=snapshot,
        horizon=horizon,
        total_components=len(all_risks),
        critical_count=critical_count,
        warning_count=warning_count,
        healthy_count=healthy_count,
        unpreventable_shortages_count=unpreventable_count,
        delayed_po_risk_count=delayed_po_count,
        overdue_orders_count=overdue_count,
        thresholds=RiskThresholdsOut(**RISK_THRESHOLDS_DOC),
        alerts=[
            ComponentRiskOut(**{k: v for k, v in r.items() if k != "daily_simulation"})
            for r in filtered
        ],
    )


@router.get("/{component_id}", response_model=ComponentRiskDetailOut)
def get_component_risk(
    component_id: str,
    horizon: int = Query(
        default=DEFAULT_RISK_HORIZON,
        ge=7,
        le=30,
        description="Simulation horizon in days (7–30)",
    ),
    db: Session = Depends(get_db),
) -> ComponentRiskDetailOut:
    component = find_component_by_identifier(db, component_id)
    if component is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Component '{component_id}' not found.",
        )

    risk = evaluate_component_risk(component, horizon=horizon)
    return ComponentRiskDetailOut(**risk)
