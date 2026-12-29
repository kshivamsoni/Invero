from datetime import date, timedelta
import re

from sqlalchemy.orm import Session

from .models import InventoryComponent, PurchaseOrder
from .schemas import (
    AlertOut,
    ComponentDetailOut,
    ComponentOut,
    InventorySummaryOut,
    PurchaseOrderOut,
    ReorderRecommendationOut,
    RiskStatus,
    SupplierOut,
)

# Deterministic snapshot date matching the seeded dataset timeline
SNAPSHOT_DATE = date(2026, 12, 28)


def slugify_sku(sku: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9]+", "-", sku.strip().lower()).strip("-")
    return cleaned or "component"


def compute_days_until_stockout(component: InventoryComponent) -> int:
    if component.daily_usage <= 0:
        return 999
    return max(0, round(component.current_stock / component.daily_usage))


def compute_risk_status(component: InventoryComponent) -> RiskStatus:
    days_left = compute_days_until_stockout(component)
    lead_time = component.supplier_lead_time_days

    if component.current_stock <= component.safety_stock or days_left <= lead_time + 1:
        return "critical"
    if component.current_stock <= component.reorder_point or days_left <= lead_time + 7:
        return "warning"
    return "healthy"


def compute_order_deadline(
    component: InventoryComponent,
    status: RiskStatus,
    days_until_stockout: int,
) -> tuple[str, str]:
    buffer_days = days_until_stockout - component.supplier_lead_time_days
    order_date = SNAPSHOT_DATE + timedelta(days=buffer_days)
    date_label = order_date.strftime("%b %d")

    if status == "healthy":
        return "No action needed", date_label
    if buffer_days < 0:
        return f"Overdue by {abs(buffer_days)}d", date_label
    if buffer_days == 0:
        return "Due today", date_label
    if buffer_days == 1:
        return "Due in 1 day", date_label
    return f"Due in {buffer_days} days", date_label


def compute_recommended_order_qty(component: InventoryComponent, status: RiskStatus) -> int:
    if status == "healthy":
        return 0
    # Aim to restore inventory to ~85% of max capacity (rounded cleanly to tens where large)
    target = int(round(component.max_capacity * 0.85))
    shortfall = max(0, target - component.current_stock)
    if shortfall == 0:
        return 0
    if shortfall >= 100:
        return int(round(shortfall / 10.0) * 10)
    return shortfall


def serialize_component(component: InventoryComponent) -> ComponentOut:
    days_left = compute_days_until_stockout(component)
    status = compute_risk_status(component)
    deadline_label, order_by_date = compute_order_deadline(component, status, days_left)
    recommended_qty = compute_recommended_order_qty(component, status)

    note = component.alert_note
    if not note:
        if status == "critical":
            note = f"Projected stockout ({days_left}d) overlaps {component.supplier_lead_time_days}d supplier lead time."
        elif status == "warning":
            note = "Approaching reorder point; schedule purchase order this week."
        else:
            note = "Inventory buffer comfortably covers planned consumption."

    return ComponentOut(
        id=component.id,
        slug=component.slug,
        sku=component.sku,
        name=component.name,
        category=component.category,
        plant_zone=component.plant_zone,
        unit=component.unit,
        current_stock=component.current_stock,
        safety_stock=component.safety_stock,
        reorder_point=component.reorder_point,
        max_capacity=component.max_capacity,
        daily_usage=component.daily_usage,
        unit_cost_inr=component.unit_cost_inr,
        operational_criticality=component.operational_criticality,  # type: ignore[arg-type]
        supplier_id=component.supplier_id,
        supplier_name=component.supplier.name,
        supplier_lead_time_days=component.supplier_lead_time_days,
        min_order_qty=component.min_order_qty,
        pack_size=component.pack_size,
        days_until_stockout=days_left,
        order_deadline_label=deadline_label,
        order_by_date=order_by_date,
        recommended_order_qty=recommended_qty,
        status=status,
        alert_note=note,
        updated_at=component.updated_at,
    )


def serialize_component_detail(component: InventoryComponent) -> ComponentDetailOut:
    base = serialize_component(component)
    incoming_qty = sum(
        po.quantity_ordered
        for po in component.purchase_orders
        if po.status in ("in_transit", "ordered", "scheduled")
    )
    records = component.consumption_records[-7:]
    avg_usage = (
        round(sum(r.units_consumed for r in records) / len(records), 2)
        if records
        else component.daily_usage
    )
    return ComponentDetailOut(
        **base.model_dump(),
        supplier=SupplierOut.model_validate(component.supplier),
        incoming_quantity=incoming_qty,
        recent_consumption_avg=avg_usage,
    )


def serialize_purchase_order(po: PurchaseOrder) -> PurchaseOrderOut:
    return PurchaseOrderOut(
        id=po.id,
        po_number=po.po_number,
        component_id=po.component_id,
        component_slug=po.component.slug,
        component_sku=po.component.sku,
        component_name=po.component.name,
        category=po.component.category,
        supplier_id=po.supplier_id,
        supplier_name=po.supplier.name,
        quantity_ordered=po.quantity_ordered,
        unit=po.component.unit,
        unit_cost_inr=po.unit_cost_inr,
        total_cost_inr=round(po.quantity_ordered * po.unit_cost_inr, 2),
        order_date=po.order_date,
        expected_arrival_date=po.expected_arrival_date,
        status=po.status,  # type: ignore[arg-type]
        notes=po.notes,
    )


def find_component_by_identifier(
    db: Session,
    identifier: str,
) -> InventoryComponent | None:
    if identifier.isdigit():
        found = db.get(InventoryComponent, int(identifier))
        if found is not None:
            return found
    return (
        db.query(InventoryComponent)
        .filter((InventoryComponent.slug == identifier) | (InventoryComponent.sku == identifier))
        .first()
    )


def build_inventory_summary(
    components: list[InventoryComponent],
    purchase_orders: list[PurchaseOrder],
) -> InventorySummaryOut:
    # Import locally to avoid circular import between services and risk_engine
    from .forecasting import generate_component_forecast
    from .replenishment import DEFAULT_REVIEW_PERIOD_DAYS, calculate_replenishment_plan
    from .risk_engine import DEFAULT_RISK_HORIZON, _risk_sort_key, evaluate_component_risk

    # Build/reuse ONE cached forecast per component so risk + replenishment never double-train
    forecast_by_comp_id = {
        c.id: generate_component_forecast(
            component=c,
            consumption_records=list(c.consumption_records),
            purchase_orders=list(c.purchase_orders),
            horizon=max(DEFAULT_RISK_HORIZON, c.supplier_lead_time_days + DEFAULT_REVIEW_PERIOD_DAYS),
        )
        for c in components
    }

    risks = [
        evaluate_component_risk(
            c,
            horizon=DEFAULT_RISK_HORIZON,
            forecast_result={
                **forecast_by_comp_id[c.id],
                "forecast": forecast_by_comp_id[c.id]["forecast"][:DEFAULT_RISK_HORIZON],
            },
        )
        for c in components
    ]
    risks.sort(key=_risk_sort_key)
    comp_map = {c.id: c for c in components}

    critical_count = sum(1 for r in risks if r["severity"] == "critical")
    warning_count = sum(1 for r in risks if r["severity"] == "warning")
    healthy_count = sum(1 for r in risks if r["severity"] == "healthy")

    at_risk = [r for r in risks if r["severity"] in ("critical", "warning")]

    alerts = [
        AlertOut(
            id=f"alert-{r['component_slug']}",
            component_id=r["component_id"],
            component_slug=r["component_slug"],
            sku=r["sku"],
            component_name=r["component_name"],
            category=r["category"],
            severity="critical" if r["severity"] == "critical" else "warning",
            operational_criticality=r["operational_criticality"],
            supplier_name=r["supplier_name"],
            lead_time_days=r["lead_time_days"],
            order_deadline_label=r["order_deadline_label"],
            order_by_date=r["order_by_date"],
            recommended_action=r["recommended_action"],
            days_until_stockout=r["projected_stockout_day"],
            projected_stockout_date=r["projected_stockout_date"],
            safety_breach_date=r["safety_breach_date"],
            latest_safe_order_date=r["latest_safe_order_date"],
            days_remaining_to_order=r["days_remaining_to_order"],
            standard_delivery_in_time=r["standard_delivery_in_time"],
            delayed_po_after_shortage=r["delayed_po_after_shortage"],
            current_stock=r["current_stock"],
            reorder_point=r["reorder_point"],
            recommended_order_qty=r["recommended_order_qty"],
            risk_flags=r["risk_flags"],
            reason=r["explanation"],
        )
        for r in at_risk
    ]

    # Use the Stage 5 replenishment engine for Dashboard reorder recommendations
    # (reuses cached forecast_result & risk_result — zero duplicate training!)
    recommendations: list[ReorderRecommendationOut] = []
    for r in risks:
        comp = comp_map[r["component_id"]]
        plan = calculate_replenishment_plan(
            comp,
            forecast_result=forecast_by_comp_id[comp.id],
            risk_result=r,
        )
        if plan["recommended_qty"] > 0:
            recommendations.append(
                ReorderRecommendationOut(
                    id=f"ro-{plan['component_slug']}",
                    component_id=plan["component_id"],
                    component_slug=plan["component_slug"],
                    sku=plan["sku"],
                    component_name=plan["component_name"],
                    category=plan["category"],
                    supplier_name=plan["supplier_name"],
                    current_stock=plan["current_stock"],
                    reorder_point=plan["reorder_point"],
                    lead_time_days=plan["lead_time_days"],
                    recommended_qty=plan["recommended_qty"],
                    unit=plan["unit"],
                    estimated_cost_inr=plan["estimated_cost_inr"],
                    order_by_date=plan["order_by_date"],
                    order_deadline_label=plan["order_deadline_label"],
                    recommended_action=plan["recommended_action"],
                    priority=plan["risk_level"],
                    operational_criticality=plan["operational_criticality"],
                )
            )

    open_pos = [po for po in purchase_orders if po.status in ("in_transit", "ordered", "scheduled")]

    return InventorySummaryOut(
        snapshot_date=SNAPSHOT_DATE,
        total_components=len(risks),
        critical_risks=critical_count,
        upcoming_warnings=warning_count,
        healthy_stock=healthy_count,
        incoming_orders_count=len(open_pos),
        incoming_units_total=sum(po.quantity_ordered for po in open_pos),
        estimated_reorder_cost_inr=round(sum(r.estimated_cost_inr for r in recommendations), 2),
        alerts=alerts,
        reorder_recommendations=recommendations,
    )
