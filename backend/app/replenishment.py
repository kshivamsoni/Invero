from __future__ import annotations

from datetime import date, timedelta
import math

from .forecasting import OPEN_PO_STATUSES, generate_component_forecast
from .models import InventoryComponent, PurchaseOrder, PurchaseOrderDraft
from .risk_engine import CRITICALITY_RANK, evaluate_component_risk

DEFAULT_REVIEW_PERIOD_DAYS = 14


def _fmt_date(d: date) -> str:
    return d.strftime("%b %d")


def apply_moq_and_pack_rounding(
    raw_qty: float,
    min_order_qty: int,
    pack_size: int,
) -> int:
    """
    Round a positive raw shortfall up to satisfy supplier minimum order quantity (MOQ)
    and pack size multiples. Returns 0 when raw_qty <= 0.
    """
    if raw_qty <= 0:
        return 0
    qty = int(math.ceil(raw_qty))
    moq = max(1, int(min_order_qty))
    pack = max(1, int(pack_size))
    if qty < moq:
        qty = moq
    if pack > 1:
        qty = int(math.ceil(qty / pack) * pack)
    return qty


def calculate_replenishment_plan(
    component: InventoryComponent,
    review_period_days: int = DEFAULT_REVIEW_PERIOD_DAYS,
    forecast_result: dict | None = None,
    risk_result: dict | None = None,
    existing_draft: PurchaseOrderDraft | None = None,
) -> dict:
    """
    Calculate intelligent reorder quantity for a single component using:
    - Predicted demand over (supplier lead time + review period)
    - Current on-hand stock
    - Safety stock
    - Scheduled incoming POs arriving strictly within the coverage window
    - Supplier minimum order quantity (MOQ) and pack size rounding

    Avoids duplicate recommendations when timely incoming POs already cover demand.
    """
    lead_time = max(1, int(component.supplier_lead_time_days))
    review_days = max(1, int(review_period_days))
    coverage_days = lead_time + review_days
    forecast_horizon = max(30, coverage_days)

    if forecast_result is None:
        forecast_result = generate_component_forecast(
            component=component,
            consumption_records=list(component.consumption_records),
            purchase_orders=list(component.purchase_orders),
            horizon=forecast_horizon,
        )

    if risk_result is None:
        risk_result = evaluate_component_risk(
            component=component,
            horizon=30,
            forecast_result=forecast_result,
        )

    base_date: date = forecast_result["snapshot_date"]
    coverage_end_date = base_date + timedelta(days=coverage_days)

    forecast_pts = forecast_result["forecast"]
    demand_lead_time = sum(float(pt["predicted_demand"]) for pt in forecast_pts[:lead_time])
    demand_review_period = sum(
        float(pt["predicted_demand"]) for pt in forecast_pts[lead_time:coverage_days]
    )
    total_coverage_demand = demand_lead_time + demand_review_period

    # Separate open incoming POs by whether they arrive within the coverage window
    # (and flag any PO arriving strictly after an earlier projected stockout).
    stockout_date: date | None = risk_result["projected_stockout_date"]
    timely_incoming_qty = 0
    excluded_late_qty = 0
    timely_pos: list[dict] = []
    excluded_pos: list[dict] = []

    for po in sorted(component.purchase_orders, key=lambda p: p.expected_arrival_date):
        if po.status not in OPEN_PO_STATUSES:
            continue
        if po.expected_arrival_date <= base_date:
            continue

        arrives_in_window = po.expected_arrival_date <= coverage_end_date
        arrives_after_stockout = (
            stockout_date is not None and po.expected_arrival_date > stockout_date
        )
        entry = {
            "po_number": po.po_number,
            "quantity_ordered": po.quantity_ordered,
            "expected_arrival_date": po.expected_arrival_date,
            "status": po.status,
            "counted_in_coverage": arrives_in_window,
            "arrives_after_stockout": arrives_after_stockout,
        }
        if arrives_in_window:
            timely_incoming_qty += po.quantity_ordered
            timely_pos.append(entry)
        else:
            excluded_late_qty += po.quantity_ordered
            excluded_pos.append(entry)

    target_stock_level = total_coverage_demand + float(component.safety_stock)
    net_position = float(component.current_stock + timely_incoming_qty)
    raw_shortfall = max(0.0, target_stock_level - net_position)

    moq = max(1, int(component.min_order_qty or 10))
    pack = max(1, int(component.pack_size or 1))
    recommended_qty = apply_moq_and_pack_rounding(raw_shortfall, moq, pack)
    estimated_cost_inr = round(recommended_qty * float(component.unit_cost_inr), 2)

    projected_stock_after = max(
        0,
        round(net_position + recommended_qty - total_coverage_demand),
    )

    covered_by_incoming = recommended_qty == 0 and timely_incoming_qty > 0
    needs_order = recommended_qty > 0

    # Transparent step-by-step calculation explanation
    parts = [
        f"Demand ({lead_time}d lead + {review_days}d review): "
        f"{total_coverage_demand:.1f} {component.unit} + safety ({component.safety_stock}) "
        f"= {target_stock_level:.0f} target."
    ]
    if timely_incoming_qty > 0:
        po_nums = ", ".join(p["po_number"] for p in timely_pos)
        parts.append(
            f"Position: {component.current_stock} on hand + {timely_incoming_qty} incoming ({po_nums}) "
            f"= {int(net_position)}."
        )
    else:
        parts.append(f"Position: {component.current_stock} on hand (no incoming PO in {coverage_days}d window).")

    if needs_order:
        rounding_notes: list[str] = []
        if math.ceil(raw_shortfall) < moq:
            rounding_notes.append(f"raised to MOQ {moq}")
        if pack > 1 and recommended_qty != max(math.ceil(raw_shortfall), moq):
            rounding_notes.append(f"rounded to pack of {pack}")
        suffix = f" ({', '.join(rounding_notes)})" if rounding_notes else ""
        parts.append(
            f"Shortfall {raw_shortfall:.1f} {component.unit} → recommend {recommended_qty} {component.unit}{suffix}."
        )
    elif covered_by_incoming:
        parts.append(
            f"Covered by scheduled incoming PO(s) within {coverage_days}d — no duplicate order recommended."
        )
    else:
        parts.append(
            f"On-hand stock covers the {coverage_days}d window with projected ending balance of "
            f"{projected_stock_after} {component.unit}."
        )

    if excluded_pos:
        late_desc = ", ".join(
            f"{p['po_number']} ({p['quantity_ordered']} {component.unit} on {_fmt_date(p['expected_arrival_date'])})"
            for p in excluded_pos
        )
        parts.append(
            f"Excluded from current window (arrives after {_fmt_date(coverage_end_date)}): {late_desc}."
        )

    if risk_result["delayed_po_after_shortage"]:
        parts.append(
            "Warning: an incoming PO arrives after an earlier projected stockout — consider expediting."
        )

    explanation = " ".join(parts)

    return {
        "component_id": component.id,
        "component_slug": component.slug,
        "sku": component.sku,
        "component_name": component.name,
        "category": component.category,
        "plant_zone": component.plant_zone,
        "unit": component.unit,
        "supplier_id": component.supplier_id,
        "supplier_name": component.supplier.name,
        "lead_time_days": lead_time,
        "review_period_days": review_days,
        "coverage_days": coverage_days,
        "operational_criticality": risk_result["operational_criticality"],
        "risk_level": risk_result["severity"],
        "risk_flags": risk_result["risk_flags"],
        "current_stock": component.current_stock,
        "safety_stock": component.safety_stock,
        "reorder_point": component.reorder_point,
        "unit_cost_inr": float(component.unit_cost_inr),
        "demand_lead_time": round(demand_lead_time, 1),
        "demand_review_period": round(demand_review_period, 1),
        "total_coverage_demand": round(total_coverage_demand, 1),
        "target_stock_level": round(target_stock_level, 1),
        "incoming_covered_qty": timely_incoming_qty,
        "excluded_late_incoming_qty": excluded_late_qty,
        "raw_shortfall": round(raw_shortfall, 1),
        "min_order_qty": moq,
        "pack_size": pack,
        "recommended_qty": recommended_qty,
        "estimated_cost_inr": estimated_cost_inr,
        "projected_stock_after": projected_stock_after,
        "latest_safe_order_date": risk_result["latest_safe_order_date"],
        "order_by_date": risk_result["order_by_date"],
        "order_deadline_label": risk_result["order_deadline_label"],
        "recommended_action": risk_result.get("recommended_action", "Monitor"),
        "days_remaining_to_order": risk_result["days_remaining_to_order"],
        "projected_stockout_date": risk_result["projected_stockout_date"],
        "safety_breach_date": risk_result["safety_breach_date"],
        "standard_delivery_in_time": risk_result["standard_delivery_in_time"],
        "covered_by_incoming": covered_by_incoming,
        "needs_order": needs_order,
        "incoming_orders": timely_pos + excluded_pos,
        "explanation": explanation,
        "existing_draft_id": existing_draft.id if existing_draft else None,
        "existing_draft_qty": existing_draft.draft_qty if existing_draft else None,
        "snapshot_date": base_date,
    }


def _plan_sort_key(item: dict) -> tuple:
    sev_rank = {"critical": 0, "warning": 1, "healthy": 2}[item["risk_level"]]
    crit_rank = CRITICALITY_RANK.get(item["operational_criticality"], 1)
    unprev_rank = 0 if not item["standard_delivery_in_time"] else 1
    days_order = item["days_remaining_to_order"]
    order_sort = days_order if days_order is not None else 9999
    return (
        sev_rank,
        unprev_rank,
        order_sort,
        crit_rank,
        -item["estimated_cost_inr"],
        item["sku"],
    )


def build_reorder_planner(
    components: list[InventoryComponent],
    drafts: list[PurchaseOrderDraft],
    review_period_days: int = DEFAULT_REVIEW_PERIOD_DAYS,
) -> dict:
    # Map latest draft per component for quick UI awareness
    draft_by_comp: dict[int, PurchaseOrderDraft] = {}
    for draft in sorted(drafts, key=lambda d: d.updated_at):
        draft_by_comp[draft.component_id] = draft

    plans = [
        calculate_replenishment_plan(
            component=comp,
            review_period_days=review_period_days,
            existing_draft=draft_by_comp.get(comp.id),
        )
        for comp in components
    ]

    recommendations = sorted([p for p in plans if p["needs_order"]], key=_plan_sort_key)
    covered_by_incoming = sorted(
        [p for p in plans if p["covered_by_incoming"]],
        key=_plan_sort_key,
    )
    snapshot = plans[0]["snapshot_date"] if plans else date(2026, 12, 28)

    return {
        "snapshot_date": snapshot,
        "review_period_days": review_period_days,
        "total_recommended_items": len(recommendations),
        "total_estimated_cost_inr": round(
            sum(r["estimated_cost_inr"] for r in recommendations), 2
        ),
        "covered_by_incoming_count": len(covered_by_incoming),
        "draft_count": len(drafts),
        "recommendations": recommendations,
        "covered_by_incoming": covered_by_incoming,
    }
