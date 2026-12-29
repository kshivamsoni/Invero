from __future__ import annotations

from datetime import date, timedelta
from typing import Literal

from .forecasting import OPEN_PO_STATUSES, generate_component_forecast
from .models import InventoryComponent, PurchaseOrder
from .schemas import RiskStatus
from .services import SNAPSHOT_DATE

DEFAULT_RISK_HORIZON = 30

# Documented warning buffer (days remaining before latest safe order date),
# tightened for high operational criticality components.
WARNING_BUFFER_BY_CRITICALITY: dict[str, int] = {
    "high": 7,
    "medium": 5,
    "low": 3,
}

CRITICAL_ORDER_DAYS_THRESHOLD = 1  # Overdue (<0), today (0), or tomorrow (1)

CRITICALITY_RANK: dict[str, int] = {
    "high": 0,
    "medium": 1,
    "low": 2,
}

RISK_THRESHOLDS_DOC = {
    "horizon_days": DEFAULT_RISK_HORIZON,
    "critical_order_days_threshold": CRITICAL_ORDER_DAYS_THRESHOLD,
    "warning_buffer_by_criticality": WARNING_BUFFER_BY_CRITICALITY,
    "rules": [
        {
            "level": "critical",
            "title": "Critical (Immediate Action Required)",
            "condition": (
                "Current stock is 0; OR projected stockout occurs before standard supplier lead time "
                "(unpreventable via normal delivery); OR latest safe order date is overdue, today, "
                "or within 1 day; OR a scheduled incoming PO arrives strictly after the projected stockout."
            ),
        },
        {
            "level": "warning",
            "title": "Warning (Approaching Latest Safe Order Date)",
            "condition": (
                "Not Critical, and either days remaining to order are within the criticality buffer "
                "(High: 7d, Medium: 5d, Low: 3d) OR current stock is at or below the reorder point."
            ),
        },
        {
            "level": "healthy",
            "title": "Healthy (Sufficient Projected Coverage)",
            "condition": (
                "No unpreventable shortage, current stock exceeds the reorder point, and either no "
                "safety-stock breach occurs within the 30-day horizon or the latest safe order date "
                "remains beyond the criticality warning buffer."
            ),
        },
    ],
}


def _fmt_date(d: date) -> str:
    return d.strftime("%b %d")


def _compute_recommended_qty(component: InventoryComponent, status: RiskStatus) -> int:
    if status == "healthy":
        return 0
    target = int(round(component.max_capacity * 0.85))
    shortfall = max(0, target - component.current_stock)
    if shortfall == 0:
        return 0
    if shortfall >= 100:
        return int(round(shortfall / 10.0) * 10)
    return shortfall


def evaluate_component_risk(
    component: InventoryComponent,
    horizon: int = DEFAULT_RISK_HORIZON,
    forecast_result: dict | None = None,
) -> dict:
    """
    Simulate daily inventory using predicted demand, scheduled incoming POs
    (applied strictly on expected arrival dates), supplier lead time, safety stock,
    and operational criticality.

    Crucial guarantee: Deliveries arriving strictly AFTER a projected stockout
    do NOT retroactively prevent or erase that earlier shortage.
    """
    if forecast_result is None:
        forecast_result = generate_component_forecast(
            component=component,
            consumption_records=list(component.consumption_records),
            purchase_orders=list(component.purchase_orders),
            horizon=horizon,
        )

    base_date: date = forecast_result["snapshot_date"]
    lead_time: int = component.supplier_lead_time_days
    safety_stock: int = component.safety_stock
    current_stock: int = component.current_stock
    criticality: str = component.operational_criticality or "medium"
    warning_buffer: int = WARNING_BUFFER_BY_CRITICALITY.get(criticality, 5)

    # Index open incoming POs arriving strictly after base_date (even if beyond horizon!)
    open_pos: list[PurchaseOrder] = [
        po
        for po in component.purchase_orders
        if po.status in OPEN_PO_STATUSES and po.expected_arrival_date > base_date
    ]
    open_pos.sort(key=lambda po: po.expected_arrival_date)

    pos_by_date: dict[date, list[PurchaseOrder]] = {}
    for po in open_pos:
        pos_by_date.setdefault(po.expected_arrival_date, []).append(po)

    # Check if demand across the entire forecast horizon is effectively zero
    predicted_list = [float(pt["predicted_demand"]) for pt in forecast_result["forecast"]]
    is_zero_demand = len(predicted_list) > 0 and sum(predicted_list) <= 0.0

    # Day 0 checks (already at/below safety stock or stocked out right now)
    first_stockout_day: int | None = 0 if current_stock <= 0 else None
    first_stockout_date: date | None = base_date if current_stock <= 0 else None

    first_safety_breach_day: int | None = 0 if current_stock <= safety_stock else None
    first_safety_breach_date: date | None = base_date if current_stock <= safety_stock else None

    balance = float(current_stock)
    daily_simulation: list[dict] = []

    for pt in forecast_result["forecast"]:
        sim_date: date = pt["date"]
        day_offset: int = pt["day_offset"]
        demand: float = float(pt["predicted_demand"])

        arriving = pos_by_date.get(sim_date, [])
        incoming_qty = sum(po.quantity_ordered for po in arriving)
        po_numbers = [po.po_number for po in arriving]

        # Apply delivery arriving on sim_date, then consume that day's predicted demand
        raw_end = balance + incoming_qty - demand
        is_stockout = raw_end <= 0
        is_safety_breach = raw_end <= safety_stock

        # Record FIRST stockout/safety breach and NEVER let a later delivery erase it
        if is_stockout and first_stockout_day is None:
            first_stockout_day = day_offset
            first_stockout_date = sim_date

        if is_safety_breach and first_safety_breach_day is None:
            first_safety_breach_day = day_offset
            first_safety_breach_date = sim_date

        balance = max(0.0, raw_end)
        daily_simulation.append(
            {
                "date": sim_date,
                "day_offset": day_offset,
                "predicted_demand": round(demand, 2),
                "incoming_po_qty": incoming_qty,
                "po_numbers": po_numbers,
                "projected_stock": round(balance),
                "safety_stock": safety_stock,
                "reorder_point": component.reorder_point,
                "is_stockout": is_stockout,
                "is_safety_breach": is_safety_breach,
            }
        )

    # Identify delayed incoming POs arriving strictly after the first projected stockout
    delayed_pos: list[dict] = []
    timely_pos: list[dict] = []
    for po in open_pos:
        po_info = {
            "po_number": po.po_number,
            "quantity_ordered": po.quantity_ordered,
            "expected_arrival_date": po.expected_arrival_date,
            "status": po.status,
            "arrives_after_stockout": (
                first_stockout_date is not None
                and po.expected_arrival_date > first_stockout_date
            ),
        }
        if po_info["arrives_after_stockout"]:
            delayed_pos.append(po_info)
        else:
            timely_pos.append(po_info)

    delayed_po_after_shortage = len(delayed_pos) > 0

    # Calculate latest safe order date and days remaining to order.
    # Primary reference is first safety breach (if any) so safety buffer stays intact;
    # otherwise falls back to first stockout date.
    trigger_date: date | None = (
        first_safety_breach_date if first_safety_breach_date is not None else first_stockout_date
    )
    if trigger_date is not None:
        latest_safe_order_date: date | None = trigger_date - timedelta(days=lead_time)
        days_remaining_to_order: int | None = (latest_safe_order_date - base_date).days
    else:
        latest_safe_order_date = None
        days_remaining_to_order = None

    # Can standard delivery (arriving on base_date + lead_time) arrive before projected stockout?
    shortage_unpreventable = (
        first_stockout_day is not None and first_stockout_day < lead_time
    )
    standard_delivery_in_time = not shortage_unpreventable

    # Determine risk category using documented thresholds
    if (
        current_stock <= 0
        or shortage_unpreventable
        or delayed_po_after_shortage
        or (
            days_remaining_to_order is not None
            and days_remaining_to_order <= CRITICAL_ORDER_DAYS_THRESHOLD
        )
    ):
        severity: RiskStatus = "critical"
    elif (
        (
            days_remaining_to_order is not None
            and days_remaining_to_order <= warning_buffer
        )
        or current_stock <= component.reorder_point
    ):
        severity = "warning"
    else:
        severity = "healthy"

    # Human-readable order deadline label, preserved calculated date, and separate recommended action
    if severity == "healthy" and days_remaining_to_order is None:
        order_deadline_label = "No action needed"
        order_by_date_label = f"> {_fmt_date(base_date + timedelta(days=horizon))}"
        recommended_action = "No action needed"
    elif shortage_unpreventable:
        # Preserve the ACTUAL calculated overdue latest_safe_order_date instead of masking it with today
        if latest_safe_order_date is not None and days_remaining_to_order is not None and days_remaining_to_order < 0:
            order_deadline_label = f"Overdue by {abs(days_remaining_to_order)}d"
            order_by_date_label = _fmt_date(latest_safe_order_date)
        elif latest_safe_order_date is not None:
            order_deadline_label = "Expedite required"
            order_by_date_label = _fmt_date(latest_safe_order_date)
        else:
            order_deadline_label = "Expedite required"
            order_by_date_label = _fmt_date(base_date)
        recommended_action = "Order now"
    elif days_remaining_to_order is not None and days_remaining_to_order < 0:
        order_deadline_label = f"Overdue by {abs(days_remaining_to_order)}d"
        order_by_date_label = _fmt_date(latest_safe_order_date or base_date)
        recommended_action = "Order now"
    elif days_remaining_to_order == 0:
        order_deadline_label = "Due today"
        order_by_date_label = _fmt_date(base_date)
        recommended_action = "Order now"
    elif days_remaining_to_order == 1:
        order_deadline_label = "Due in 1 day"
        order_by_date_label = _fmt_date(latest_safe_order_date or (base_date + timedelta(days=1)))
        recommended_action = "Order now"
    elif days_remaining_to_order is not None:
        order_deadline_label = f"Due in {days_remaining_to_order} days"
        order_by_date_label = _fmt_date(latest_safe_order_date or base_date)
        recommended_action = "Plan order" if severity == "warning" else "Monitor"
    else:
        order_deadline_label = "Schedule review"
        order_by_date_label = _fmt_date(base_date)
        recommended_action = "Review stock"

    # Generate clear, dynamic explanation from the actual simulation outcome
    parts: list[str] = []
    std_arrival_date = base_date + timedelta(days=lead_time)

    if current_stock <= 0:
        parts.append(
            f"Component is currently out of stock (0 {component.unit}); immediate expedited replenishment is required."
        )
    elif shortage_unpreventable and first_stockout_date is not None:
        parts.append(
            f"Projected stockout on {_fmt_date(first_stockout_date)} (Day {first_stockout_day}) "
            f"occurs before standard {lead_time}-day delivery arrives ({_fmt_date(std_arrival_date)})."
        )
    elif is_zero_demand:
        if first_safety_breach_day == 0:
            parts.append(
                f"Zero predicted demand over the next {horizon} days, but current stock "
                f"({current_stock} {component.unit}) is already at or below safety stock ({safety_stock} {component.unit})."
            )
        else:
            parts.append(
                f"Zero predicted demand over the next {horizon} days; current stock "
                f"({current_stock} {component.unit}) remains safely above safety stock ({safety_stock} {component.unit})."
            )
    elif severity == "critical":
        if first_stockout_date is not None and first_safety_breach_date is not None:
            parts.append(
                f"Safety stock breaches on {_fmt_date(first_safety_breach_date)} and stockout follows on "
                f"{_fmt_date(first_stockout_date)}. With a {lead_time}-day lead time, "
                f"the latest safe order date is {_fmt_date(latest_safe_order_date or base_date)}."
            )
        elif first_safety_breach_date is not None:
            parts.append(
                f"Safety stock ({safety_stock} {component.unit}) breaches on {_fmt_date(first_safety_breach_date)} "
                f"(Day {first_safety_breach_day}); order immediately given the {lead_time}-day supplier lead time."
            )
        else:
            parts.append(
                f"Immediate replenishment review required based on {lead_time}-day lead time and {criticality} criticality."
            )
    elif severity == "warning":
        if first_safety_breach_date is not None and latest_safe_order_date is not None:
            parts.append(
                f"Safety stock breaches on {_fmt_date(first_safety_breach_date)}; latest safe order date is "
                f"{_fmt_date(latest_safe_order_date)} ({days_remaining_to_order}d remaining, {criticality}-criticality {warning_buffer}d buffer)."
            )
        else:
            parts.append(
                f"On-hand stock ({current_stock} {component.unit}) is at or below reorder point "
                f"({component.reorder_point} {component.unit}) despite open coverage over the {horizon}-day window."
            )
    else:
        if timely_pos:
            next_po = timely_pos[0]
            parts.append(
                f"Projected coverage exceeds the {horizon}-day warning window with incoming "
                f"{next_po['po_number']} (+{next_po['quantity_ordered']} {component.unit} on {_fmt_date(next_po['expected_arrival_date'])})."
            )
        else:
            parts.append(
                f"No stockout or urgent safety breach within the {horizon}-day forecast horizon "
                f"at {forecast_result['average_daily_demand']:.1f} {component.unit}/day predicted usage."
            )

    if delayed_pos and first_stockout_date is not None:
        dp = delayed_pos[0]
        parts.append(
            f"Incoming {dp['po_number']} (+{dp['quantity_ordered']} {component.unit}) arrives on "
            f"{_fmt_date(dp['expected_arrival_date'])}—after the projected {_fmt_date(first_stockout_date)} shortage."
        )
    elif timely_pos and severity != "healthy" and not shortage_unpreventable:
        tp = timely_pos[0]
        parts.append(
            f"Scheduled {tp['po_number']} (+{tp['quantity_ordered']} {component.unit} on {_fmt_date(tp['expected_arrival_date'])}) "
            "partially offsets projected depletion."
        )

    if forecast_result["data_sufficiency"] != "sufficient":
        parts.append(
            f"Note: {forecast_result['data_sufficiency'].capitalize()} consumption history "
            f"({forecast_result['history_days']}d); using {forecast_result['selected_model']} baseline."
        )

    explanation = " ".join(parts)

    risk_flags: list[str] = []
    if current_stock <= 0:
        risk_flags.append("out_of_stock")
    if shortage_unpreventable:
        risk_flags.append("unpreventable_shortage")
    if delayed_po_after_shortage:
        risk_flags.append("delayed_po_after_shortage")
    if days_remaining_to_order is not None and days_remaining_to_order < 0:
        risk_flags.append("order_overdue")
    if is_zero_demand:
        risk_flags.append("zero_demand")
    if forecast_result["data_sufficiency"] != "sufficient":
        risk_flags.append("limited_history")

    recommended_order_qty = _compute_recommended_qty(component, severity)

    return {
        "id": f"risk-{component.slug}",
        "component_id": component.id,
        "component_slug": component.slug,
        "sku": component.sku,
        "component_name": component.name,
        "category": component.category,
        "plant_zone": component.plant_zone,
        "unit": component.unit,
        "supplier_name": component.supplier.name,
        "lead_time_days": lead_time,
        "operational_criticality": criticality,
        "current_stock": current_stock,
        "safety_stock": safety_stock,
        "reorder_point": component.reorder_point,
        "max_capacity": component.max_capacity,
        "unit_cost_inr": component.unit_cost_inr,
        "average_daily_demand": forecast_result["average_daily_demand"],
        "selected_model": forecast_result["selected_model"],
        "data_sufficiency": forecast_result["data_sufficiency"],
        "severity": severity,
        "projected_stockout_day": first_stockout_day,
        "projected_stockout_date": first_stockout_date,
        "safety_breach_day": first_safety_breach_day,
        "safety_breach_date": first_safety_breach_date,
        "latest_safe_order_date": latest_safe_order_date,
        "days_remaining_to_order": days_remaining_to_order,
        "standard_delivery_in_time": standard_delivery_in_time,
        "delayed_po_after_shortage": delayed_po_after_shortage,
        "order_deadline_label": order_deadline_label,
        "order_by_date": order_by_date_label,
        "recommended_action": recommended_action,
        "recommended_order_qty": recommended_order_qty,
        "risk_flags": risk_flags,
        "explanation": explanation,
        "incoming_orders": timely_pos + delayed_pos,
        "snapshot_date": base_date,
        "horizon": horizon,
        "daily_simulation": daily_simulation,
    }


def _risk_sort_key(item: dict) -> tuple:
    severity_rank = {"critical": 0, "warning": 1, "healthy": 2}[item["severity"]]
    unpreventable_rank = 0 if not item["standard_delivery_in_time"] else 1
    delayed_rank = 0 if item["delayed_po_after_shortage"] else 1
    crit_rank = CRITICALITY_RANK.get(item["operational_criticality"], 1)
    days_order = item["days_remaining_to_order"]
    order_sort = days_order if days_order is not None else 9999
    return (
        severity_rank,
        unpreventable_rank,
        delayed_rank,
        order_sort,
        crit_rank,
        item["sku"],
    )


def evaluate_fleet_risk(
    components: list[InventoryComponent],
    horizon: int = DEFAULT_RISK_HORIZON,
) -> list[dict]:
    items = [evaluate_component_risk(c, horizon=horizon) for c in components]
    items.sort(key=_risk_sort_key)
    return items
