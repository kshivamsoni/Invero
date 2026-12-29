from __future__ import annotations

from copy import deepcopy
from datetime import date, timedelta

from .forecasting import OPEN_PO_STATUSES, generate_component_forecast
from .models import InventoryComponent, PurchaseOrder
from .replenishment import DEFAULT_REVIEW_PERIOD_DAYS, calculate_replenishment_plan
from .risk_engine import CRITICALITY_RANK, evaluate_component_risk
from .services import SNAPSHOT_DATE

SCENARIO_PRESETS = [
    {
        "id": "demand_surge",
        "label": "Demand surge +40%",
        "description": "Tests plant inventory resilience under a 40% increase in daily component demand.",
        "demand_change_pct": 40.0,
        "supplier_delay_days": 0,
        "delay_existing_pos": True,
    },
    {
        "id": "supplier_delay",
        "label": "Supplier delay +5 days",
        "description": "Extends supplier lead times and shifts scheduled incoming POs forward by 5 days.",
        "demand_change_pct": 0.0,
        "supplier_delay_days": 5,
        "delay_existing_pos": True,
    },
    {
        "id": "combined_disruption",
        "label": "Combined disruption",
        "description": "Simultaneous +40% demand surge and +5-day supplier delay across the supply chain.",
        "demand_change_pct": 40.0,
        "supplier_delay_days": 5,
        "delay_existing_pos": True,
    },
]


def _clone_component_for_scenario(
    component: InventoryComponent,
    supplier_delay_days: int,
    delay_existing_pos: bool,
) -> InventoryComponent:
    """
    Create a detached, in-memory clone of InventoryComponent and its open
    PurchaseOrders. Never attached to any SQLAlchemy Session — zero DB writes.
    """
    cloned_pos: list[PurchaseOrder] = []
    for po in component.purchase_orders:
        shifted_arrival = (
            po.expected_arrival_date + timedelta(days=supplier_delay_days)
            if (delay_existing_pos and po.status in OPEN_PO_STATUSES)
            else po.expected_arrival_date
        )
        cloned_po = PurchaseOrder(
            id=po.id,
            po_number=po.po_number,
            component_id=po.component_id,
            supplier_id=po.supplier_id,
            quantity_ordered=po.quantity_ordered,
            unit_cost_inr=po.unit_cost_inr,
            order_date=po.order_date,
            expected_arrival_date=shifted_arrival,
            status=po.status,
            notes=po.notes,
        )
        cloned_po.supplier = component.supplier
        cloned_pos.append(cloned_po)

    cloned = InventoryComponent(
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
        operational_criticality=component.operational_criticality,
        supplier_lead_time_days=component.supplier_lead_time_days + supplier_delay_days,
        min_order_qty=component.min_order_qty,
        pack_size=component.pack_size,
        alert_note=component.alert_note,
        supplier_id=component.supplier_id,
    )
    cloned.supplier = component.supplier
    cloned.purchase_orders = cloned_pos
    cloned.consumption_records = []
    return cloned


def _scale_forecast_demand(
    base_forecast: dict,
    demand_change_pct: float,
) -> dict:
    """
    Return a copy of the forecasting result with each forecast day's predicted
    demand scaled by (1 + demand_change_pct / 100), clamped >= 0.
    """
    multiplier = max(0.0, 1.0 + (demand_change_pct / 100.0))
    scaled = deepcopy(base_forecast)
    new_pts = []
    total = 0.0
    for pt in scaled["forecast"]:
        adjusted = round(max(0.0, float(pt["predicted_demand"]) * multiplier), 2)
        pt["predicted_demand"] = adjusted
        total += adjusted
        new_pts.append(pt)

    scaled["forecast"] = new_pts
    scaled["total_predicted_demand"] = round(total, 1)
    scaled["average_daily_demand"] = (
        round(total / len(new_pts), 2) if new_pts else 0.0
    )
    return scaled


def _build_delay_policy_summary(
    supplier_delay_days: int,
    delay_existing_pos: bool,
) -> str:
    if supplier_delay_days == 0:
        return (
            "No supplier delay applied. Both existing incoming purchase orders and new orders "
            "use their baseline arrival dates and lead times."
        )
    if delay_existing_pos:
        return (
            f"Delay (+{supplier_delay_days}d) applies to BOTH new orders (lead time extended by "
            f"+{supplier_delay_days} days) AND open incoming purchase orders (expected arrival dates "
            f"shifted +{supplier_delay_days} days forward)."
        )
    return (
        f"Delay (+{supplier_delay_days}d) applies to NEW orders only (lead time extended by "
        f"+{supplier_delay_days} days). Existing open incoming purchase orders remain on their "
        "original scheduled arrival dates."
    )


def _summarize_fleet(entries: list[dict]) -> dict:
    return {
        "total_components": len(entries),
        "critical_risks": sum(1 for e in entries if e["risk"]["severity"] == "critical"),
        "warning_risks": sum(1 for e in entries if e["risk"]["severity"] == "warning"),
        "healthy_count": sum(1 for e in entries if e["risk"]["severity"] == "healthy"),
        "unpreventable_shortages": sum(
            1 for e in entries if not e["risk"]["standard_delivery_in_time"]
        ),
        "delayed_po_risks": sum(
            1 for e in entries if e["risk"]["delayed_po_after_shortage"]
        ),
        "total_recommended_qty": sum(e["plan"]["recommended_qty"] for e in entries),
        "total_estimated_cost_inr": round(
            sum(e["plan"]["estimated_cost_inr"] for e in entries), 2
        ),
    }


def run_what_if_scenario(
    components: list[InventoryComponent],
    demand_change_pct: float = 0.0,
    supplier_delay_days: int = 0,
    delay_existing_pos: bool = True,
    component_slugs: list[str] | None = None,
    review_period_days: int = DEFAULT_REVIEW_PERIOD_DAYS,
    horizon: int = 30,
    chart_component_slug: str | None = None,
) -> dict:
    """
    Execute a strictly read-only What-if scenario simulation across all components
    or a selected subset, reusing the Stage 3 forecast, Stage 4 risk, and Stage 5
    replenishment engines without mutating SQLite.
    """
    selected_set = (
        {s.strip().lower() for s in component_slugs if s.strip()}
        if component_slugs
        else None
    )
    is_baseline = demand_change_pct == 0.0 and supplier_delay_days == 0

    baseline_entries: list[dict] = []
    scenario_entries: list[dict] = []
    comparison_rows: list[dict] = []

    for comp in components:
        scope_applies = (
            selected_set is None
            or comp.slug.lower() in selected_set
            or comp.sku.lower() in selected_set
        )
        eff_demand_pct = demand_change_pct if scope_applies else 0.0
        eff_delay_days = supplier_delay_days if scope_applies else 0

        # Always fetch the cached 30-day baseline forecast so What-if scenarios
        # NEVER retrain Random Forest, even under extreme +14d lead-time delays.
        needed_horizon = max(
            horizon, comp.supplier_lead_time_days + eff_delay_days + review_period_days
        )
        base_forecast = generate_component_forecast(
            component=comp,
            consumption_records=list(comp.consumption_records),
            purchase_orders=list(comp.purchase_orders),
            horizon=30,
        )
        if needed_horizon > len(base_forecast["forecast"]):
            base_forecast = deepcopy(base_forecast)
            last_pt = base_forecast["forecast"][-1]
            tail_avg = float(base_forecast["average_daily_demand"])
            for extra in range(len(base_forecast["forecast"]) + 1, needed_horizon + 1):
                extra_date = last_pt["date"] + timedelta(days=extra - last_pt["day_offset"])
                base_forecast["forecast"].append(
                    {
                        "date": extra_date,
                        "day_offset": extra,
                        "day_of_week": extra_date.strftime("%a"),
                        "predicted_demand": tail_avg,
                        "seasonal_naive_demand": tail_avg,
                        "random_forest_demand": tail_avg,
                    }
                )
            base_forecast["horizon"] = needed_horizon

        # Baseline evaluation
        base_risk = evaluate_component_risk(
            component=comp,
            horizon=horizon,
            forecast_result={**base_forecast, "forecast": base_forecast["forecast"][:horizon]},
        )
        base_plan = calculate_replenishment_plan(
            component=comp,
            review_period_days=review_period_days,
            forecast_result=base_forecast,
            risk_result=base_risk,
        )
        baseline_entries.append({"component": comp, "risk": base_risk, "plan": base_plan})

        # Scenario evaluation (uses detached clone — never touches DB session)
        if not scope_applies or is_baseline:
            scen_risk = base_risk
            scen_plan = base_plan
        else:
            scen_comp = _clone_component_for_scenario(
                component=comp,
                supplier_delay_days=eff_delay_days,
                delay_existing_pos=delay_existing_pos,
            )
            scen_forecast = _scale_forecast_demand(base_forecast, eff_demand_pct)
            scen_risk = evaluate_component_risk(
                component=scen_comp,
                horizon=horizon,
                forecast_result={**scen_forecast, "forecast": scen_forecast["forecast"][:horizon]},
            )
            scen_plan = calculate_replenishment_plan(
                component=scen_comp,
                review_period_days=review_period_days,
                forecast_result=scen_forecast,
                risk_result=scen_risk,
            )
        scenario_entries.append({"component": comp, "risk": scen_risk, "plan": scen_plan})

        impact_changed = (
            base_risk["severity"] != scen_risk["severity"]
            or base_risk["projected_stockout_date"] != scen_risk["projected_stockout_date"]
            or base_risk["order_by_date"] != scen_risk["order_by_date"]
            or base_plan["recommended_qty"] != scen_plan["recommended_qty"]
        )

        comparison_rows.append(
            {
                "component_id": comp.id,
                "component_slug": comp.slug,
                "sku": comp.sku,
                "component_name": comp.name,
                "category": comp.category,
                "unit": comp.unit,
                "supplier_name": comp.supplier.name,
                "operational_criticality": comp.operational_criticality,
                "scenario_applied": scope_applies and not is_baseline,
                "impact_changed": impact_changed,
                "baseline_severity": base_risk["severity"],
                "scenario_severity": scen_risk["severity"],
                "baseline_stockout_day": base_risk["projected_stockout_day"],
                "baseline_stockout_date": base_risk["projected_stockout_date"],
                "scenario_stockout_day": scen_risk["projected_stockout_day"],
                "scenario_stockout_date": scen_risk["projected_stockout_date"],
                "baseline_order_deadline": base_risk["order_deadline_label"],
                "baseline_order_by_date": base_risk["order_by_date"],
                "baseline_recommended_action": base_risk["recommended_action"],
                "scenario_order_deadline": scen_risk["order_deadline_label"],
                "scenario_order_by_date": scen_risk["order_by_date"],
                "scenario_recommended_action": scen_risk["recommended_action"],
                "baseline_lead_time_days": comp.supplier_lead_time_days,
                "scenario_lead_time_days": comp.supplier_lead_time_days + eff_delay_days,
                "baseline_recommended_qty": base_plan["recommended_qty"],
                "scenario_recommended_qty": scen_plan["recommended_qty"],
                "qty_delta": scen_plan["recommended_qty"] - base_plan["recommended_qty"],
                "baseline_estimated_cost_inr": base_plan["estimated_cost_inr"],
                "scenario_estimated_cost_inr": scen_plan["estimated_cost_inr"],
                "cost_delta_inr": round(
                    scen_plan["estimated_cost_inr"] - base_plan["estimated_cost_inr"], 2
                ),
                "baseline_standard_in_time": base_risk["standard_delivery_in_time"],
                "scenario_standard_in_time": scen_risk["standard_delivery_in_time"],
                "scenario_delayed_po": scen_risk["delayed_po_after_shortage"],
            }
        )

    # Sort comparison rows: impacted first, then scenario severity, criticality, SKU
    sev_order = {"critical": 0, "warning": 1, "healthy": 2}
    comparison_rows.sort(
        key=lambda r: (
            0 if r["impact_changed"] else 1,
            sev_order[r["scenario_severity"]],
            CRITICALITY_RANK.get(r["operational_criticality"], 1),
            -abs(r["cost_delta_inr"]),
            r["sku"],
        )
    )

    baseline_summary = _summarize_fleet(baseline_entries)
    scenario_summary = _summarize_fleet(scenario_entries)

    deltas = {
        "critical_delta": scenario_summary["critical_risks"] - baseline_summary["critical_risks"],
        "warning_delta": scenario_summary["warning_risks"] - baseline_summary["warning_risks"],
        "healthy_delta": scenario_summary["healthy_count"] - baseline_summary["healthy_count"],
        "unpreventable_delta": (
            scenario_summary["unpreventable_shortages"]
            - baseline_summary["unpreventable_shortages"]
        ),
        "qty_delta": (
            scenario_summary["total_recommended_qty"]
            - baseline_summary["total_recommended_qty"]
        ),
        "cost_delta_inr": round(
            scenario_summary["total_estimated_cost_inr"]
            - baseline_summary["total_estimated_cost_inr"],
            2,
        ),
    }

    # Select component for the interactive baseline vs. scenario stock balance chart
    chosen_slug = chart_component_slug
    if not chosen_slug and comparison_rows:
        chosen_slug = comparison_rows[0]["component_slug"]

    base_map = {e["component"].slug: e for e in baseline_entries}
    scen_map = {e["component"].slug: e for e in scenario_entries}

    if chosen_slug not in base_map and baseline_entries:
        chosen_slug = baseline_entries[0]["component"].slug

    chart_payload = None
    if chosen_slug and chosen_slug in base_map:
        b_entry = base_map[chosen_slug]
        s_entry = scen_map[chosen_slug]
        comp = b_entry["component"]
        b_sim = b_entry["risk"]["daily_simulation"]
        s_sim = s_entry["risk"]["daily_simulation"]

        series = [
            {
                "date": SNAPSHOT_DATE,
                "day_offset": 0,
                "baseline_stock": comp.current_stock,
                "scenario_stock": comp.current_stock,
                "baseline_po_qty": 0,
                "scenario_po_qty": 0,
                "safety_stock": comp.safety_stock,
                "reorder_point": comp.reorder_point,
            }
        ]
        for b_pt, s_pt in zip(b_sim, s_sim):
            series.append(
                {
                    "date": b_pt["date"],
                    "day_offset": b_pt["day_offset"],
                    "baseline_stock": b_pt["projected_stock"],
                    "scenario_stock": s_pt["projected_stock"],
                    "baseline_po_qty": b_pt["incoming_po_qty"],
                    "scenario_po_qty": s_pt["incoming_po_qty"],
                    "safety_stock": comp.safety_stock,
                    "reorder_point": comp.reorder_point,
                }
            )

        chart_payload = {
            "component_slug": comp.slug,
            "sku": comp.sku,
            "component_name": comp.name,
            "unit": comp.unit,
            "current_stock": comp.current_stock,
            "safety_stock": comp.safety_stock,
            "reorder_point": comp.reorder_point,
            "baseline_stockout_day": b_entry["risk"]["projected_stockout_day"],
            "baseline_stockout_date": b_entry["risk"]["projected_stockout_date"],
            "scenario_stockout_day": s_entry["risk"]["projected_stockout_day"],
            "scenario_stockout_date": s_entry["risk"]["projected_stockout_date"],
            "series": series,
        }

    return {
        "snapshot_date": SNAPSHOT_DATE,
        "is_baseline": is_baseline,
        "parameters": {
            "demand_change_pct": demand_change_pct,
            "supplier_delay_days": supplier_delay_days,
            "delay_existing_pos": delay_existing_pos,
            "component_slugs": component_slugs or [],
            "review_period_days": review_period_days,
            "horizon": horizon,
        },
        "delay_policy_summary": _build_delay_policy_summary(
            supplier_delay_days, delay_existing_pos
        ),
        "baseline_summary": baseline_summary,
        "scenario_summary": scenario_summary,
        "deltas": deltas,
        "chart_component": chart_payload,
        "comparisons": comparison_rows,
    }
