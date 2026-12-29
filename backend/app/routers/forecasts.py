from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from ..database import get_db
from ..forecasting import build_model_comparison_summary, generate_component_forecast
from ..models import InventoryComponent, PurchaseOrder
from ..schemas import ComponentForecastOut, ModelComparisonSummaryOut
from ..services import find_component_by_identifier

router = APIRouter(prefix="/api/forecasts", tags=["Forecasting"])

ALLOWED_HORIZONS = (7, 14, 30)


def _validate_horizon(horizon: int) -> int:
    if horizon not in ALLOWED_HORIZONS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Invalid horizon. Allowed values are 7, 14, or 30 days.",
        )
    return horizon


@router.get("/comparison", response_model=ModelComparisonSummaryOut)
def get_model_comparison_metrics(
    horizon: int = Query(
        default=14,
        description="Forecast horizon in days (7, 14, or 30)",
    ),
    db: Session = Depends(get_db),
) -> ModelComparisonSummaryOut:
    valid_horizon = _validate_horizon(horizon)
    components = (
        db.query(InventoryComponent)
        .options(
            joinedload(InventoryComponent.consumption_records),
            joinedload(InventoryComponent.purchase_orders).joinedload(PurchaseOrder.supplier),
            joinedload(InventoryComponent.supplier),
        )
        .order_by(InventoryComponent.id.asc())
        .all()
    )
    summary = build_model_comparison_summary(components, horizon=valid_horizon)
    return ModelComparisonSummaryOut(**summary)


@router.get("/{component_id}", response_model=ComponentForecastOut)
def get_component_forecast(
    component_id: str,
    horizon: int = Query(
        default=14,
        description="Forecast horizon in days (7, 14, or 30)",
    ),
    db: Session = Depends(get_db),
) -> ComponentForecastOut:
    valid_horizon = _validate_horizon(horizon)
    component = find_component_by_identifier(db, component_id)
    if component is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Component '{component_id}' not found.",
        )

    result = generate_component_forecast(
        component=component,
        consumption_records=list(component.consumption_records),
        purchase_orders=list(component.purchase_orders),
        horizon=valid_horizon,
    )
    return ComponentForecastOut(**result)
