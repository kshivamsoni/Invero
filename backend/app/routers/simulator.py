from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..models import InventoryComponent, PurchaseOrder
from ..schemas import ScenarioPresetOut, ScenarioRequest, ScenarioResponseOut
from ..simulator import SCENARIO_PRESETS, run_what_if_scenario

router = APIRouter(prefix="/api/simulator", tags=["Scenario Simulator"])


@router.get("/presets", response_model=list[ScenarioPresetOut])
def get_scenario_presets() -> list[ScenarioPresetOut]:
    return [ScenarioPresetOut(**preset) for preset in SCENARIO_PRESETS]


@router.post("/run", response_model=ScenarioResponseOut)
def run_scenario(
    payload: ScenarioRequest,
    db: Session = Depends(get_db),
) -> ScenarioResponseOut:
    """
    Run a strictly read-only What-if scenario simulation.
    Never modifies inventory, purchase orders, or saved drafts in SQLite.
    """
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
    result = run_what_if_scenario(
        components=components,
        demand_change_pct=payload.demand_change_pct,
        supplier_delay_days=payload.supplier_delay_days,
        delay_existing_pos=payload.delay_existing_pos,
        component_slugs=payload.component_slugs,
        review_period_days=payload.review_period_days,
        horizon=payload.horizon,
        chart_component_slug=payload.chart_component_slug,
    )
    return ScenarioResponseOut(**result)
