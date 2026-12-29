from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

RiskStatus = Literal["critical", "warning", "healthy"]
OperationalCriticality = Literal["high", "medium", "low"]
PurchaseOrderStatus = Literal["in_transit", "ordered", "scheduled", "received"]


class SupplierOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    lead_time_days: int
    location: str
    contact_email: str
    notes: str


class ComponentCreate(BaseModel):
    sku: str = Field(..., min_length=2, max_length=64)
    name: str = Field(..., min_length=2, max_length=160)
    category: str = Field(..., min_length=2, max_length=64)
    plant_zone: str = Field(default="Plant A · General", max_length=120)
    unit: str = Field(default="pcs", min_length=1, max_length=24)
    current_stock: int = Field(..., ge=0)
    safety_stock: int = Field(..., ge=0)
    reorder_point: int = Field(..., ge=0)
    max_capacity: int = Field(..., gt=0)
    daily_usage: float = Field(..., gt=0)
    unit_cost_inr: float = Field(..., ge=0)
    operational_criticality: OperationalCriticality = "medium"
    supplier_id: int = Field(..., gt=0)
    supplier_lead_time_days: int | None = Field(default=None, ge=1, le=180)
    min_order_qty: int = Field(default=10, ge=1)
    pack_size: int = Field(default=1, ge=1)
    alert_note: str = Field(default="", max_length=255)
    slug: str | None = Field(default=None, max_length=64)


class StockUpdate(BaseModel):
    current_stock: int | None = Field(default=None, ge=0)
    delta: int | None = Field(default=None)
    note: str | None = Field(default=None, max_length=160)


class ComponentOut(BaseModel):
    id: int
    slug: str
    sku: str
    name: str
    category: str
    plant_zone: str
    unit: str
    current_stock: int
    safety_stock: int
    reorder_point: int
    max_capacity: int
    daily_usage: float
    unit_cost_inr: float
    operational_criticality: OperationalCriticality
    supplier_id: int
    supplier_name: str
    supplier_lead_time_days: int
    min_order_qty: int = 10
    pack_size: int = 1
    days_until_stockout: int
    order_deadline_label: str
    order_by_date: str
    recommended_action: str = "Monitor"
    recommended_order_qty: int
    status: RiskStatus
    alert_note: str
    updated_at: datetime


class ComponentDetailOut(ComponentOut):
    supplier: SupplierOut
    incoming_quantity: int
    recent_consumption_avg: float


class ConsumptionRecordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    component_id: int
    record_date: date
    units_consumed: int
    stock_end_of_day: int
    shift_note: str | None


class ComponentConsumptionOut(BaseModel):
    component_id: int
    slug: str
    sku: str
    name: str
    unit: str
    records: list[ConsumptionRecordOut]


class PurchaseOrderOut(BaseModel):
    id: int
    po_number: str
    component_id: int
    component_slug: str
    component_sku: str
    component_name: str
    category: str
    supplier_id: int
    supplier_name: str
    quantity_ordered: int
    unit: str
    unit_cost_inr: float
    total_cost_inr: float
    order_date: date
    expected_arrival_date: date
    status: PurchaseOrderStatus
    notes: str | None


class AlertOut(BaseModel):
    id: str
    component_id: int
    component_slug: str
    sku: str
    component_name: str
    category: str
    severity: Literal["critical", "warning"]
    operational_criticality: OperationalCriticality
    supplier_name: str
    lead_time_days: int
    order_deadline_label: str
    order_by_date: str
    recommended_action: str = "Order now"
    days_until_stockout: int | None
    projected_stockout_date: date | None
    safety_breach_date: date | None
    latest_safe_order_date: date | None
    days_remaining_to_order: int | None
    standard_delivery_in_time: bool
    delayed_po_after_shortage: bool
    current_stock: int
    reorder_point: int
    recommended_order_qty: int
    risk_flags: list[str]
    reason: str


class ReorderRecommendationOut(BaseModel):
    id: str
    component_id: int
    component_slug: str
    sku: str
    component_name: str
    category: str
    supplier_name: str
    current_stock: int
    reorder_point: int
    lead_time_days: int
    recommended_qty: int
    unit: str
    estimated_cost_inr: float
    order_by_date: str
    order_deadline_label: str
    recommended_action: str = "Order now"
    priority: RiskStatus
    operational_criticality: OperationalCriticality


class InventorySummaryOut(BaseModel):
    snapshot_date: date
    total_components: int
    critical_risks: int
    upcoming_warnings: int
    healthy_stock: int
    incoming_orders_count: int
    incoming_units_total: int
    estimated_reorder_cost_inr: float
    alerts: list[AlertOut]
    reorder_recommendations: list[ReorderRecommendationOut]


# ---- Stage 3: Demand Forecasting & Stock Projection ----

class ForecastHistoricalPoint(BaseModel):
    date: date
    units_consumed: int
    stock_end_of_day: int


class ForecastPoint(BaseModel):
    date: date
    day_offset: int
    day_of_week: str
    predicted_demand: float
    seasonal_naive_demand: float
    random_forest_demand: float | None


class HoldoutPoint(BaseModel):
    date: date
    actual_demand: float
    seasonal_naive_pred: float
    random_forest_pred: float | None


class ModelMetricOut(BaseModel):
    key: Literal["seasonal_naive", "random_forest"]
    model_name: str
    mae: float | None
    rmse: float | None
    is_selected: bool
    status: Literal["evaluated", "fallback", "unavailable"]
    note: str


class StockProjectionPoint(BaseModel):
    date: date
    day_offset: int
    predicted_demand: float
    incoming_po_qty: int
    po_numbers: list[str]
    projected_stock: int
    safety_stock: int
    reorder_point: int
    is_stockout: bool


class IncomingHorizonOrder(BaseModel):
    po_number: str
    quantity_ordered: int
    expected_arrival_date: date
    status: PurchaseOrderStatus
    supplier_name: str


class ComponentForecastOut(BaseModel):
    component_id: int
    slug: str
    sku: str
    name: str
    category: str
    unit: str
    current_stock: int
    safety_stock: int
    reorder_point: int
    supplier_lead_time_days: int
    operational_criticality: OperationalCriticality
    snapshot_date: date
    horizon: Literal[7, 14, 30]
    selected_model: str
    selected_model_key: Literal["seasonal_naive", "random_forest"]
    selection_reason: str
    data_sufficiency: Literal["sufficient", "limited", "insufficient"]
    sufficiency_note: str
    history_days: int
    train_days: int
    holdout_days: int
    features_used: list[str]
    total_predicted_demand: float
    average_daily_demand: float
    historical: list[ForecastHistoricalPoint]
    holdout_comparison: list[HoldoutPoint]
    forecast: list[ForecastPoint]
    model_metrics: list[ModelMetricOut]
    stock_projection: list[StockProjectionPoint]
    projected_stockout_day: int | None
    projected_stockout_date: date | None
    incoming_orders_in_horizon: list[IncomingHorizonOrder]


class ComponentComparisonRow(BaseModel):
    component_id: int
    slug: str
    sku: str
    name: str
    category: str
    history_days: int
    data_sufficiency: Literal["sufficient", "limited", "insufficient"]
    selected_model: str
    selected_model_key: Literal["seasonal_naive", "random_forest"]
    seasonal_naive_mae: float | None
    seasonal_naive_rmse: float | None
    random_forest_mae: float | None
    random_forest_rmse: float | None
    total_predicted_demand: float
    average_daily_demand: float
    projected_stockout_day: int | None


class ModelComparisonSummaryOut(BaseModel):
    horizon: Literal[7, 14, 30]
    total_components: int
    random_forest_selected_count: int
    seasonal_naive_selected_count: int
    insufficient_data_count: int
    avg_seasonal_naive_mae: float | None
    avg_seasonal_naive_rmse: float | None
    avg_random_forest_mae: float | None
    avg_random_forest_rmse: float | None
    components: list[ComponentComparisonRow]


# ---- Stage 4: Lead-Time-Aware Early Warning System ----

class RiskIncomingOrderOut(BaseModel):
    po_number: str
    quantity_ordered: int
    expected_arrival_date: date
    status: PurchaseOrderStatus
    arrives_after_stockout: bool


class DailyRiskBalancePoint(BaseModel):
    date: date
    day_offset: int
    predicted_demand: float
    incoming_po_qty: int
    po_numbers: list[str]
    projected_stock: int
    safety_stock: int
    reorder_point: int
    is_stockout: bool
    is_safety_breach: bool


class ComponentRiskOut(BaseModel):
    id: str
    component_id: int
    component_slug: str
    sku: str
    component_name: str
    category: str
    plant_zone: str
    unit: str
    supplier_name: str
    lead_time_days: int
    operational_criticality: OperationalCriticality
    current_stock: int
    safety_stock: int
    reorder_point: int
    max_capacity: int
    unit_cost_inr: float
    average_daily_demand: float
    selected_model: str
    data_sufficiency: Literal["sufficient", "limited", "insufficient"]
    severity: RiskStatus
    projected_stockout_day: int | None
    projected_stockout_date: date | None
    safety_breach_day: int | None
    safety_breach_date: date | None
    latest_safe_order_date: date | None
    days_remaining_to_order: int | None
    standard_delivery_in_time: bool
    delayed_po_after_shortage: bool
    order_deadline_label: str
    order_by_date: str
    recommended_action: str = "Monitor"
    recommended_order_qty: int
    risk_flags: list[str]
    explanation: str
    incoming_orders: list[RiskIncomingOrderOut]
    snapshot_date: date
    horizon: int


class ComponentRiskDetailOut(ComponentRiskOut):
    daily_simulation: list[DailyRiskBalancePoint]


class RiskThresholdRule(BaseModel):
    level: RiskStatus
    title: str
    condition: str


class RiskThresholdsOut(BaseModel):
    horizon_days: int
    critical_order_days_threshold: int
    warning_buffer_by_criticality: dict[str, int]
    rules: list[RiskThresholdRule]


class AlertsResponseOut(BaseModel):
    snapshot_date: date
    horizon: int
    total_components: int
    critical_count: int
    warning_count: int
    healthy_count: int
    unpreventable_shortages_count: int
    delayed_po_risk_count: int
    overdue_orders_count: int
    thresholds: RiskThresholdsOut
    alerts: list[ComponentRiskOut]


# ---- Stage 5: Intelligent Reorder Planner & Draft Purchase Orders ----

class ReorderIncomingOrderOut(BaseModel):
    po_number: str
    quantity_ordered: int
    expected_arrival_date: date
    status: PurchaseOrderStatus
    counted_in_coverage: bool
    arrives_after_stockout: bool


class ReorderPlanItemOut(BaseModel):
    component_id: int
    component_slug: str
    sku: str
    component_name: str
    category: str
    plant_zone: str
    unit: str
    supplier_id: int
    supplier_name: str
    lead_time_days: int
    review_period_days: int
    coverage_days: int
    operational_criticality: OperationalCriticality
    risk_level: RiskStatus
    risk_flags: list[str]
    current_stock: int
    safety_stock: int
    reorder_point: int
    unit_cost_inr: float
    demand_lead_time: float
    demand_review_period: float
    total_coverage_demand: float
    target_stock_level: float
    incoming_covered_qty: int
    excluded_late_incoming_qty: int
    raw_shortfall: float
    min_order_qty: int
    pack_size: int
    recommended_qty: int
    estimated_cost_inr: float
    projected_stock_after: int
    latest_safe_order_date: date | None
    order_by_date: str
    order_deadline_label: str
    recommended_action: str = "Monitor"
    days_remaining_to_order: int | None
    projected_stockout_date: date | None
    safety_breach_date: date | None
    standard_delivery_in_time: bool
    covered_by_incoming: bool
    needs_order: bool
    incoming_orders: list[ReorderIncomingOrderOut]
    explanation: str
    existing_draft_id: int | None
    existing_draft_qty: int | None
    snapshot_date: date


class ReorderPlannerResponseOut(BaseModel):
    snapshot_date: date
    review_period_days: int
    total_recommended_items: int
    total_estimated_cost_inr: float
    covered_by_incoming_count: int
    draft_count: int
    recommendations: list[ReorderPlanItemOut]
    covered_by_incoming: list[ReorderPlanItemOut]


class PurchaseOrderDraftCreate(BaseModel):
    component_id: int = Field(..., gt=0)
    draft_qty: int = Field(..., gt=0)
    review_period_days: int = Field(default=14, ge=1, le=60)
    notes: str | None = Field(default=None, max_length=255)


class PurchaseOrderDraftUpdate(BaseModel):
    draft_qty: int | None = Field(default=None, gt=0)
    notes: str | None = Field(default=None, max_length=255)


class PurchaseOrderDraftOut(BaseModel):
    id: int
    draft_number: str
    component_id: int
    component_slug: str
    component_sku: str
    component_name: str
    category: str
    unit: str
    supplier_id: int
    supplier_name: str
    recommended_qty: int
    draft_qty: int
    unit_cost_inr: float
    estimated_cost_inr: float
    latest_safe_order_date: date | None
    order_deadline_label: str
    risk_level: RiskStatus
    projected_stock_after: int
    calculation_note: str
    status: Literal["draft"]
    notes: str | None
    created_at: datetime
    updated_at: datetime


# ---- Stage 6: What-if Scenario Simulator ----

class ScenarioPresetOut(BaseModel):
    id: str
    label: str
    description: str
    demand_change_pct: float
    supplier_delay_days: int
    delay_existing_pos: bool


class ScenarioRequest(BaseModel):
    demand_change_pct: float = Field(default=0.0, ge=-50.0, le=100.0)
    supplier_delay_days: int = Field(default=0, ge=0, le=14)
    delay_existing_pos: bool = True
    component_slugs: list[str] | None = None
    review_period_days: int = Field(default=14, ge=1, le=60)
    horizon: int = Field(default=30, ge=7, le=30)
    chart_component_slug: str | None = None


class ScenarioParametersOut(BaseModel):
    demand_change_pct: float
    supplier_delay_days: int
    delay_existing_pos: bool
    component_slugs: list[str]
    review_period_days: int
    horizon: int


class ScenarioFleetSummaryOut(BaseModel):
    total_components: int
    critical_risks: int
    warning_risks: int
    healthy_count: int
    unpreventable_shortages: int
    delayed_po_risks: int
    total_recommended_qty: int
    total_estimated_cost_inr: float


class ScenarioDeltasOut(BaseModel):
    critical_delta: int
    warning_delta: int
    healthy_delta: int
    unpreventable_delta: int
    qty_delta: int
    cost_delta_inr: float


class ScenarioChartPointOut(BaseModel):
    date: date
    day_offset: int
    baseline_stock: int
    scenario_stock: int
    baseline_po_qty: int
    scenario_po_qty: int
    safety_stock: int
    reorder_point: int


class ScenarioChartOut(BaseModel):
    component_slug: str
    sku: str
    component_name: str
    unit: str
    current_stock: int
    safety_stock: int
    reorder_point: int
    baseline_stockout_day: int | None
    baseline_stockout_date: date | None
    scenario_stockout_day: int | None
    scenario_stockout_date: date | None
    series: list[ScenarioChartPointOut]


class ScenarioComparisonRowOut(BaseModel):
    component_id: int
    component_slug: str
    sku: str
    component_name: str
    category: str
    unit: str
    supplier_name: str
    operational_criticality: OperationalCriticality
    scenario_applied: bool
    impact_changed: bool
    baseline_severity: RiskStatus
    scenario_severity: RiskStatus
    baseline_stockout_day: int | None
    baseline_stockout_date: date | None
    scenario_stockout_day: int | None
    scenario_stockout_date: date | None
    baseline_order_deadline: str
    baseline_order_by_date: str
    baseline_recommended_action: str = "Monitor"
    scenario_order_deadline: str
    scenario_order_by_date: str
    scenario_recommended_action: str = "Monitor"
    baseline_lead_time_days: int
    scenario_lead_time_days: int
    baseline_recommended_qty: int
    scenario_recommended_qty: int
    qty_delta: int
    baseline_estimated_cost_inr: float
    scenario_estimated_cost_inr: float
    cost_delta_inr: float
    baseline_standard_in_time: bool
    scenario_standard_in_time: bool
    scenario_delayed_po: bool


class ScenarioResponseOut(BaseModel):
    snapshot_date: date
    is_baseline: bool
    parameters: ScenarioParametersOut
    delay_policy_summary: str
    baseline_summary: ScenarioFleetSummaryOut
    scenario_summary: ScenarioFleetSummaryOut
    deltas: ScenarioDeltasOut
    chart_component: ScenarioChartOut | None
    comparisons: list[ScenarioComparisonRowOut]

