import type {
  AlertItem,
  AlertsResponse,
  ComponentComparisonRow,
  ComponentConsumptionHistory,
  ComponentForecast,
  ComponentRiskAlert,
  DataSufficiency,
  ForecastHorizon,
  InventoryComponent,
  InventorySummary,
  ModelComparisonSummary,
  ModelKey,
  OperationalCriticality,
  PurchaseOrder,
  PurchaseOrderDraft,
  PurchaseOrderStatus,
  ReorderPlanItem,
  ReorderPlannerResponse,
  ReorderRecommendation,
  RiskStatus,
  ScenarioPreset,
  ScenarioRequest,
  ScenarioResponse,
} from '../types/inventory'

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? ''

export function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && err.name === 'AbortError')
  )
}

interface RawComponent {
  id: number
  slug: string
  sku: string
  name: string
  category: string
  plant_zone: string
  unit: string
  current_stock: number
  safety_stock: number
  reorder_point: number
  max_capacity: number
  daily_usage: number
  unit_cost_inr: number
  operational_criticality: OperationalCriticality
  supplier_id: number
  supplier_name: string
  supplier_lead_time_days: number
  days_until_stockout: number
  order_deadline_label: string
  order_by_date: string
  recommended_action?: string
  recommended_order_qty: number
  status: RiskStatus
  alert_note: string
  updated_at: string
}

interface RawConsumptionResponse {
  component_id: number
  slug: string
  sku: string
  name: string
  unit: string
  records: Array<{
    id: number
    component_id: number
    record_date: string
    units_consumed: number
    stock_end_of_day: number
    shift_note: string | null
  }>
}

interface RawPurchaseOrder {
  id: number
  po_number: string
  component_id: number
  component_slug: string
  component_sku: string
  component_name: string
  category: string
  supplier_id: number
  supplier_name: string
  quantity_ordered: number
  unit: string
  unit_cost_inr: number
  total_cost_inr: number
  order_date: string
  expected_arrival_date: string
  status: PurchaseOrderStatus
  notes: string | null
}

interface RawSummary {
  snapshot_date: string
  total_components: number
  critical_risks: number
  upcoming_warnings: number
  healthy_stock: number
  incoming_orders_count: number
  incoming_units_total: number
  estimated_reorder_cost_inr: number
  alerts: Array<{
    id: string
    component_id: number
    component_slug: string
    sku: string
    component_name: string
    category: string
    severity: 'critical' | 'warning'
    operational_criticality: OperationalCriticality
    supplier_name: string
    lead_time_days: number
    order_deadline_label: string
    order_by_date: string
    recommended_action?: string
    days_until_stockout: number | null
    projected_stockout_date: string | null
    safety_breach_date: string | null
    latest_safe_order_date: string | null
    days_remaining_to_order: number | null
    standard_delivery_in_time: boolean
    delayed_po_after_shortage: boolean
    current_stock: number
    reorder_point: number
    recommended_order_qty: number
    risk_flags: string[]
    reason: string
  }>
  reorder_recommendations: Array<{
    id: string
    component_id: number
    component_slug: string
    sku: string
    component_name: string
    category: string
    supplier_name: string
    current_stock: number
    reorder_point: number
    lead_time_days: number
    recommended_qty: number
    unit: string
    estimated_cost_inr: number
    order_by_date: string
    order_deadline_label: string
    recommended_action?: string
    priority: RiskStatus
    operational_criticality: OperationalCriticality
  }>
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  })

  if (!response.ok) {
    let detail = `Request failed (${response.status})`
    try {
      const errBody = (await response.json()) as { detail?: string }
      if (typeof errBody.detail === 'string' && errBody.detail.trim()) {
        detail = errBody.detail
      }
    } catch {
      // Ignore non-JSON error bodies
    }
    throw new Error(detail)
  }

  return (await response.json()) as T
}

function mapComponent(raw: RawComponent): InventoryComponent {
  return {
    id: raw.id,
    slug: raw.slug,
    sku: raw.sku,
    name: raw.name,
    category: raw.category,
    plantZone: raw.plant_zone,
    unit: raw.unit,
    currentStock: raw.current_stock,
    safetyStock: raw.safety_stock,
    reorderPoint: raw.reorder_point,
    maxCapacity: raw.max_capacity,
    dailyUsage: raw.daily_usage,
    unitCostInr: raw.unit_cost_inr,
    operationalCriticality: raw.operational_criticality,
    supplierId: raw.supplier_id,
    supplier: raw.supplier_name,
    leadTimeDays: raw.supplier_lead_time_days,
    daysUntilStockout: raw.days_until_stockout,
    orderDeadlineLabel: raw.order_deadline_label,
    orderByDate: raw.order_by_date,
    recommendedAction: raw.recommended_action ?? 'Monitor',
    recommendedOrderQty: raw.recommended_order_qty,
    status: raw.status,
    alertNote: raw.alert_note,
    updatedAt: raw.updated_at,
  }
}

function mapPurchaseOrder(raw: RawPurchaseOrder): PurchaseOrder {
  return {
    id: raw.id,
    poNumber: raw.po_number,
    componentId: raw.component_id,
    componentSlug: raw.component_slug,
    componentSku: raw.component_sku,
    componentName: raw.component_name,
    category: raw.category,
    supplierId: raw.supplier_id,
    supplierName: raw.supplier_name,
    quantityOrdered: raw.quantity_ordered,
    unit: raw.unit,
    unitCostInr: raw.unit_cost_inr,
    totalCostInr: raw.total_cost_inr,
    orderDate: raw.order_date,
    expectedArrivalDate: raw.expected_arrival_date,
    status: raw.status,
    notes: raw.notes,
  }
}

function mapSummary(raw: RawSummary): InventorySummary {
  const alerts: AlertItem[] = raw.alerts.map((a) => ({
    id: a.id,
    componentId: a.component_id,
    componentSlug: a.component_slug,
    sku: a.sku,
    componentName: a.component_name,
    category: a.category,
    severity: a.severity,
    operationalCriticality: a.operational_criticality,
    supplier: a.supplier_name,
    leadTimeDays: a.lead_time_days,
    orderDeadlineLabel: a.order_deadline_label,
    orderByDate: a.order_by_date,
    recommendedAction: a.recommended_action ?? 'Order now',
    daysUntilStockout: a.days_until_stockout,
    projectedStockoutDate: a.projected_stockout_date,
    safetyBreachDate: a.safety_breach_date,
    latestSafeOrderDate: a.latest_safe_order_date,
    daysRemainingToOrder: a.days_remaining_to_order,
    standardDeliveryInTime: a.standard_delivery_in_time,
    delayedPoAfterShortage: a.delayed_po_after_shortage,
    currentStock: a.current_stock,
    reorderPoint: a.reorder_point,
    recommendedOrderQty: a.recommended_order_qty,
    riskFlags: a.risk_flags,
    reason: a.reason,
  }))

  const reorderRecommendations: ReorderRecommendation[] = raw.reorder_recommendations.map(
    (r) => ({
      id: r.id,
      componentId: r.component_id,
      componentSlug: r.component_slug,
      sku: r.sku,
      componentName: r.component_name,
      category: r.category,
      supplier: r.supplier_name,
      currentStock: r.current_stock,
      reorderPoint: r.reorder_point,
      leadTimeDays: r.lead_time_days,
      recommendedQty: r.recommended_qty,
      unit: r.unit,
      estimatedCostInr: r.estimated_cost_inr,
      orderByDate: r.order_by_date,
      orderDeadlineLabel: r.order_deadline_label,
      recommendedAction: r.recommended_action ?? 'Order now',
      priority: r.priority,
      operationalCriticality: r.operational_criticality,
    }),
  )

  return {
    snapshotDate: raw.snapshot_date,
    totalComponents: raw.total_components,
    criticalRisks: raw.critical_risks,
    upcomingWarnings: raw.upcoming_warnings,
    healthyStock: raw.healthy_stock,
    incomingOrdersCount: raw.incoming_orders_count,
    incomingUnitsTotal: raw.incoming_units_total,
    estimatedReorderCostInr: raw.estimated_reorder_cost_inr,
    alerts,
    reorderRecommendations,
  }
}

export async function fetchInventorySummary(
  signal?: AbortSignal,
): Promise<InventorySummary> {
  const raw = await requestJson<RawSummary>('/api/summary', { signal })
  return mapSummary(raw)
}

export async function fetchComponents(
  signal?: AbortSignal,
): Promise<InventoryComponent[]> {
  const raw = await requestJson<RawComponent[]>('/api/components', { signal })
  return raw.map(mapComponent)
}

export async function fetchPurchaseOrders(
  signal?: AbortSignal,
): Promise<PurchaseOrder[]> {
  const raw = await requestJson<RawPurchaseOrder[]>('/api/purchase-orders', { signal })
  return raw.map(mapPurchaseOrder)
}

export async function fetchComponentConsumption(
  componentSlug: string,
  days = 14,
  signal?: AbortSignal,
): Promise<ComponentConsumptionHistory> {
  const raw = await requestJson<RawConsumptionResponse>(
    `/api/components/${encodeURIComponent(componentSlug)}/consumption?days=${days}`,
    { signal },
  )
  return {
    componentId: raw.component_id,
    slug: raw.slug,
    sku: raw.sku,
    name: raw.name,
    unit: raw.unit,
    records: raw.records.map((r) => ({
      id: r.id,
      componentId: r.component_id,
      recordDate: r.record_date,
      unitsConsumed: r.units_consumed,
      stockEndOfDay: r.stock_end_of_day,
      shiftNote: r.shift_note,
    })),
  }
}

interface RawComponentForecast {
  component_id: number
  slug: string
  sku: string
  name: string
  category: string
  unit: string
  current_stock: number
  safety_stock: number
  reorder_point: number
  supplier_lead_time_days: number
  operational_criticality: OperationalCriticality
  snapshot_date: string
  horizon: ForecastHorizon
  selected_model: string
  selected_model_key: ModelKey
  selection_reason: string
  data_sufficiency: DataSufficiency
  sufficiency_note: string
  history_days: number
  train_days: number
  holdout_days: number
  features_used: string[]
  total_predicted_demand: number
  average_daily_demand: number
  historical: Array<{ date: string; units_consumed: number; stock_end_of_day: number }>
  holdout_comparison: Array<{
    date: string
    actual_demand: number
    seasonal_naive_pred: number
    random_forest_pred: number | null
  }>
  forecast: Array<{
    date: string
    day_offset: number
    day_of_week: string
    predicted_demand: number
    seasonal_naive_demand: number
    random_forest_demand: number | null
  }>
  model_metrics: Array<{
    key: ModelKey
    model_name: string
    mae: number | null
    rmse: number | null
    is_selected: boolean
    status: 'evaluated' | 'fallback' | 'unavailable'
    note: string
  }>
  stock_projection: Array<{
    date: string
    day_offset: number
    predicted_demand: number
    incoming_po_qty: number
    po_numbers: string[]
    projected_stock: number
    safety_stock: number
    reorder_point: number
    is_stockout: boolean
  }>
  projected_stockout_day: number | null
  projected_stockout_date: string | null
  incoming_orders_in_horizon: Array<{
    po_number: string
    quantity_ordered: number
    expected_arrival_date: string
    status: PurchaseOrderStatus
    supplier_name: string
  }>
}

interface RawModelComparisonSummary {
  horizon: ForecastHorizon
  total_components: number
  random_forest_selected_count: number
  seasonal_naive_selected_count: number
  insufficient_data_count: number
  avg_seasonal_naive_mae: number | null
  avg_seasonal_naive_rmse: number | null
  avg_random_forest_mae: number | null
  avg_random_forest_rmse: number | null
  components: Array<{
    component_id: number
    slug: string
    sku: string
    name: string
    category: string
    history_days: number
    data_sufficiency: DataSufficiency
    selected_model: string
    selected_model_key: ModelKey
    seasonal_naive_mae: number | null
    seasonal_naive_rmse: number | null
    random_forest_mae: number | null
    random_forest_rmse: number | null
    total_predicted_demand: number
    average_daily_demand: number
    projected_stockout_day: number | null
  }>
}

export async function fetchComponentForecast(
  componentIdentifier: string,
  horizon: ForecastHorizon = 14,
  signal?: AbortSignal,
): Promise<ComponentForecast> {
  const raw = await requestJson<RawComponentForecast>(
    `/api/forecasts/${encodeURIComponent(componentIdentifier)}?horizon=${horizon}`,
    { signal },
  )
  return {
    componentId: raw.component_id,
    slug: raw.slug,
    sku: raw.sku,
    name: raw.name,
    category: raw.category,
    unit: raw.unit,
    currentStock: raw.current_stock,
    safetyStock: raw.safety_stock,
    reorderPoint: raw.reorder_point,
    supplierLeadTimeDays: raw.supplier_lead_time_days,
    operationalCriticality: raw.operational_criticality,
    snapshotDate: raw.snapshot_date,
    horizon: raw.horizon,
    selectedModel: raw.selected_model,
    selectedModelKey: raw.selected_model_key,
    selectionReason: raw.selection_reason,
    dataSufficiency: raw.data_sufficiency,
    sufficiencyNote: raw.sufficiency_note,
    historyDays: raw.history_days,
    trainDays: raw.train_days,
    holdoutDays: raw.holdout_days,
    featuresUsed: raw.features_used,
    totalPredictedDemand: raw.total_predicted_demand,
    averageDailyDemand: raw.average_daily_demand,
    historical: raw.historical.map((h) => ({
      date: h.date,
      unitsConsumed: h.units_consumed,
      stockEndOfDay: h.stock_end_of_day,
    })),
    holdoutComparison: raw.holdout_comparison.map((h) => ({
      date: h.date,
      actualDemand: h.actual_demand,
      seasonalNaivePred: h.seasonal_naive_pred,
      randomForestPred: h.random_forest_pred,
    })),
    forecast: raw.forecast.map((f) => ({
      date: f.date,
      dayOffset: f.day_offset,
      dayOfWeek: f.day_of_week,
      predictedDemand: f.predicted_demand,
      seasonalNaiveDemand: f.seasonal_naive_demand,
      randomForestDemand: f.random_forest_demand,
    })),
    modelMetrics: raw.model_metrics.map((m) => ({
      key: m.key,
      modelName: m.model_name,
      mae: m.mae,
      rmse: m.rmse,
      isSelected: m.is_selected,
      status: m.status,
      note: m.note,
    })),
    stockProjection: raw.stock_projection.map((s) => ({
      date: s.date,
      dayOffset: s.day_offset,
      predictedDemand: s.predicted_demand,
      incomingPoQty: s.incoming_po_qty,
      poNumbers: s.po_numbers,
      projectedStock: s.projected_stock,
      safetyStock: s.safety_stock,
      reorderPoint: s.reorder_point,
      isStockout: s.is_stockout,
    })),
    projectedStockoutDay: raw.projected_stockout_day,
    projectedStockoutDate: raw.projected_stockout_date,
    incomingOrdersInHorizon: raw.incoming_orders_in_horizon.map((o) => ({
      poNumber: o.po_number,
      quantityOrdered: o.quantity_ordered,
      expectedArrivalDate: o.expected_arrival_date,
      status: o.status,
      supplierName: o.supplier_name,
    })),
  }
}

export async function fetchModelComparison(
  horizon: ForecastHorizon = 14,
  signal?: AbortSignal,
): Promise<ModelComparisonSummary> {
  const raw = await requestJson<RawModelComparisonSummary>(
    `/api/forecasts/comparison?horizon=${horizon}`,
    { signal },
  )
  const components: ComponentComparisonRow[] = raw.components.map((c) => ({
    componentId: c.component_id,
    slug: c.slug,
    sku: c.sku,
    name: c.name,
    category: c.category,
    historyDays: c.history_days,
    dataSufficiency: c.data_sufficiency,
    selectedModel: c.selected_model,
    selectedModelKey: c.selected_model_key,
    seasonalNaiveMae: c.seasonal_naive_mae,
    seasonalNaiveRmse: c.seasonal_naive_rmse,
    randomForestMae: c.random_forest_mae,
    randomForestRmse: c.random_forest_rmse,
    totalPredictedDemand: c.total_predicted_demand,
    averageDailyDemand: c.average_daily_demand,
    projectedStockoutDay: c.projected_stockout_day,
  }))

  return {
    horizon: raw.horizon,
    totalComponents: raw.total_components,
    randomForestSelectedCount: raw.random_forest_selected_count,
    seasonalNaiveSelectedCount: raw.seasonal_naive_selected_count,
    insufficientDataCount: raw.insufficient_data_count,
    avgSeasonalNaiveMae: raw.avg_seasonal_naive_mae,
    avgSeasonalNaiveRmse: raw.avg_seasonal_naive_rmse,
    avgRandomForestMae: raw.avg_random_forest_mae,
    avgRandomForestRmse: raw.avg_random_forest_rmse,
    components,
  }
}

interface RawAlertsResponse {
  snapshot_date: string
  horizon: number
  total_components: number
  critical_count: number
  warning_count: number
  healthy_count: number
  unpreventable_shortages_count: number
  delayed_po_risk_count: number
  overdue_orders_count: number
  thresholds: {
    horizon_days: number
    critical_order_days_threshold: number
    warning_buffer_by_criticality: Record<string, number>
    rules: Array<{
      level: RiskStatus
      title: string
      condition: string
    }>
  }
  alerts: Array<{
    id: string
    component_id: number
    component_slug: string
    sku: string
    component_name: string
    category: string
    plant_zone: string
    unit: string
    supplier_name: string
    lead_time_days: number
    operational_criticality: OperationalCriticality
    current_stock: number
    safety_stock: number
    reorder_point: number
    max_capacity: number
    unit_cost_inr: number
    average_daily_demand: number
    selected_model: string
    data_sufficiency: DataSufficiency
    severity: RiskStatus
    projected_stockout_day: number | null
    projected_stockout_date: string | null
    safety_breach_day: number | null
    safety_breach_date: string | null
    latest_safe_order_date: string | null
    days_remaining_to_order: number | null
    standard_delivery_in_time: boolean
    delayed_po_after_shortage: boolean
    order_deadline_label: string
    order_by_date: string
    recommended_action?: string
    recommended_order_qty: number
    risk_flags: string[]
    explanation: string
    incoming_orders: Array<{
      po_number: string
      quantity_ordered: number
      expected_arrival_date: string
      status: PurchaseOrderStatus
      arrives_after_stockout: boolean
    }>
    snapshot_date: string
    horizon: number
  }>
}

export interface AlertsQuery {
  horizon?: number
  severity?: RiskStatus
  search?: string
  unpreventableOnly?: boolean
}

export async function fetchAlerts(
  query: AlertsQuery = {},
  signal?: AbortSignal,
): Promise<AlertsResponse> {
  const params = new URLSearchParams()
  if (query.horizon) params.set('horizon', String(query.horizon))
  if (query.severity) params.set('severity', query.severity)
  if (query.search?.trim()) params.set('search', query.search.trim())
  if (query.unpreventableOnly) params.set('unpreventable_only', 'true')

  const qs = params.toString()
  const raw = await requestJson<RawAlertsResponse>(
    `/api/alerts${qs ? `?${qs}` : ''}`,
    { signal },
  )

  const alerts: ComponentRiskAlert[] = raw.alerts.map((a) => ({
    id: a.id,
    componentId: a.component_id,
    componentSlug: a.component_slug,
    sku: a.sku,
    componentName: a.component_name,
    category: a.category,
    plantZone: a.plant_zone,
    unit: a.unit,
    supplierName: a.supplier_name,
    leadTimeDays: a.lead_time_days,
    operationalCriticality: a.operational_criticality,
    currentStock: a.current_stock,
    safetyStock: a.safety_stock,
    reorderPoint: a.reorder_point,
    maxCapacity: a.max_capacity,
    unitCostInr: a.unit_cost_inr,
    averageDailyDemand: a.average_daily_demand,
    selectedModel: a.selected_model,
    dataSufficiency: a.data_sufficiency,
    severity: a.severity,
    projectedStockoutDay: a.projected_stockout_day,
    projectedStockoutDate: a.projected_stockout_date,
    safetyBreachDay: a.safety_breach_day,
    safetyBreachDate: a.safety_breach_date,
    latestSafeOrderDate: a.latest_safe_order_date,
    daysRemainingToOrder: a.days_remaining_to_order,
    standardDeliveryInTime: a.standard_delivery_in_time,
    delayedPoAfterShortage: a.delayed_po_after_shortage,
    orderDeadlineLabel: a.order_deadline_label,
    orderByDate: a.order_by_date,
    recommendedAction: a.recommended_action ?? 'Monitor',
    recommendedOrderQty: a.recommended_order_qty,
    riskFlags: a.risk_flags,
    explanation: a.explanation,
    incomingOrders: a.incoming_orders.map((po) => ({
      poNumber: po.po_number,
      quantityOrdered: po.quantity_ordered,
      expectedArrivalDate: po.expected_arrival_date,
      status: po.status,
      arrivesAfterStockout: po.arrives_after_stockout,
    })),
    snapshotDate: a.snapshot_date,
    horizon: a.horizon,
  }))

  return {
    snapshotDate: raw.snapshot_date,
    horizon: raw.horizon,
    totalComponents: raw.total_components,
    criticalCount: raw.critical_count,
    warningCount: raw.warning_count,
    healthyCount: raw.healthy_count,
    unpreventableShortagesCount: raw.unpreventable_shortages_count,
    delayedPoRiskCount: raw.delayed_po_risk_count,
    overdueOrdersCount: raw.overdue_orders_count,
    thresholds: {
      horizonDays: raw.thresholds.horizon_days,
      criticalOrderDaysThreshold: raw.thresholds.critical_order_days_threshold,
      warningBufferByCriticality: raw.thresholds.warning_buffer_by_criticality,
      rules: raw.thresholds.rules,
    },
    alerts,
  }
}

// ---- Stage 5: Reorder Planner & Draft Orders ----

interface RawReorderPlanItem {
  component_id: number
  component_slug: string
  sku: string
  component_name: string
  category: string
  plant_zone: string
  unit: string
  supplier_id: number
  supplier_name: string
  lead_time_days: number
  review_period_days: number
  coverage_days: number
  operational_criticality: OperationalCriticality
  risk_level: RiskStatus
  risk_flags: string[]
  current_stock: number
  safety_stock: number
  reorder_point: number
  unit_cost_inr: number
  demand_lead_time: number
  demand_review_period: number
  total_coverage_demand: number
  target_stock_level: number
  incoming_covered_qty: number
  excluded_late_incoming_qty: number
  raw_shortfall: number
  min_order_qty: number
  pack_size: number
  recommended_qty: number
  estimated_cost_inr: number
  projected_stock_after: number
  latest_safe_order_date: string | null
  order_by_date: string
  order_deadline_label: string
  recommended_action?: string
  days_remaining_to_order: number | null
  projected_stockout_date: string | null
  safety_breach_date: string | null
  standard_delivery_in_time: boolean
  covered_by_incoming: boolean
  needs_order: boolean
  incoming_orders: Array<{
    po_number: string
    quantity_ordered: number
    expected_arrival_date: string
    status: PurchaseOrderStatus
    counted_in_coverage: boolean
    arrives_after_stockout: boolean
  }>
  explanation: string
  existing_draft_id: number | null
  existing_draft_qty: number | null
  snapshot_date: string
}

interface RawReorderPlannerResponse {
  snapshot_date: string
  review_period_days: number
  total_recommended_items: number
  total_estimated_cost_inr: number
  covered_by_incoming_count: number
  draft_count: number
  recommendations: RawReorderPlanItem[]
  covered_by_incoming: RawReorderPlanItem[]
}

interface RawDraft {
  id: number
  draft_number: string
  component_id: number
  component_slug: string
  component_sku: string
  component_name: string
  category: string
  unit: string
  supplier_id: number
  supplier_name: string
  recommended_qty: number
  draft_qty: number
  unit_cost_inr: number
  estimated_cost_inr: number
  latest_safe_order_date: string | null
  order_deadline_label: string
  risk_level: RiskStatus
  projected_stock_after: number
  calculation_note: string
  status: 'draft'
  notes: string | null
  created_at: string
  updated_at: string
}

function mapReorderPlanItem(raw: RawReorderPlanItem): ReorderPlanItem {
  return {
    componentId: raw.component_id,
    componentSlug: raw.component_slug,
    sku: raw.sku,
    componentName: raw.component_name,
    category: raw.category,
    plantZone: raw.plant_zone,
    unit: raw.unit,
    supplierId: raw.supplier_id,
    supplierName: raw.supplier_name,
    leadTimeDays: raw.lead_time_days,
    reviewPeriodDays: raw.review_period_days,
    coverageDays: raw.coverage_days,
    operationalCriticality: raw.operational_criticality,
    riskLevel: raw.risk_level,
    riskFlags: raw.risk_flags,
    currentStock: raw.current_stock,
    safetyStock: raw.safety_stock,
    reorderPoint: raw.reorder_point,
    unitCostInr: raw.unit_cost_inr,
    demandLeadTime: raw.demand_lead_time,
    demandReviewPeriod: raw.demand_review_period,
    totalCoverageDemand: raw.total_coverage_demand,
    targetStockLevel: raw.target_stock_level,
    incomingCoveredQty: raw.incoming_covered_qty,
    excludedLateIncomingQty: raw.excluded_late_incoming_qty,
    rawShortfall: raw.raw_shortfall,
    minOrderQty: raw.min_order_qty,
    packSize: raw.pack_size,
    recommendedQty: raw.recommended_qty,
    estimatedCostInr: raw.estimated_cost_inr,
    projectedStockAfter: raw.projected_stock_after,
    latestSafeOrderDate: raw.latest_safe_order_date,
    orderByDate: raw.order_by_date,
    orderDeadlineLabel: raw.order_deadline_label,
    recommendedAction: raw.recommended_action ?? 'Monitor',
    daysRemainingToOrder: raw.days_remaining_to_order,
    projectedStockoutDate: raw.projected_stockout_date,
    safetyBreachDate: raw.safety_breach_date,
    standardDeliveryInTime: raw.standard_delivery_in_time,
    coveredByIncoming: raw.covered_by_incoming,
    needsOrder: raw.needs_order,
    incomingOrders: raw.incoming_orders.map((po) => ({
      poNumber: po.po_number,
      quantityOrdered: po.quantity_ordered,
      expectedArrivalDate: po.expected_arrival_date,
      status: po.status,
      countedInCoverage: po.counted_in_coverage,
      arrivesAfterStockout: po.arrives_after_stockout,
    })),
    explanation: raw.explanation,
    existingDraftId: raw.existing_draft_id,
    existingDraftQty: raw.existing_draft_qty,
    snapshotDate: raw.snapshot_date,
  }
}

function mapDraft(raw: RawDraft): PurchaseOrderDraft {
  return {
    id: raw.id,
    draftNumber: raw.draft_number,
    componentId: raw.component_id,
    componentSlug: raw.component_slug,
    componentSku: raw.component_sku,
    componentName: raw.component_name,
    category: raw.category,
    unit: raw.unit,
    supplierId: raw.supplier_id,
    supplierName: raw.supplier_name,
    recommendedQty: raw.recommended_qty,
    draftQty: raw.draft_qty,
    unitCostInr: raw.unit_cost_inr,
    estimatedCostInr: raw.estimated_cost_inr,
    latestSafeOrderDate: raw.latest_safe_order_date,
    orderDeadlineLabel: raw.order_deadline_label,
    riskLevel: raw.risk_level,
    projectedStockAfter: raw.projected_stock_after,
    calculationNote: raw.calculation_note,
    status: raw.status,
    notes: raw.notes,
    createdAt: raw.created_at,
    updatedAt: raw.updated_at,
  }
}

export async function fetchReorderPlan(
  reviewPeriodDays = 14,
): Promise<ReorderPlannerResponse> {
  const raw = await requestJson<RawReorderPlannerResponse>(
    `/api/reorders?review_period_days=${reviewPeriodDays}`,
  )
  return {
    snapshotDate: raw.snapshot_date,
    reviewPeriodDays: raw.review_period_days,
    totalRecommendedItems: raw.total_recommended_items,
    totalEstimatedCostInr: raw.total_estimated_cost_inr,
    coveredByIncomingCount: raw.covered_by_incoming_count,
    draftCount: raw.draft_count,
    recommendations: raw.recommendations.map(mapReorderPlanItem),
    coveredByIncoming: raw.covered_by_incoming.map(mapReorderPlanItem),
  }
}

export async function fetchDrafts(): Promise<PurchaseOrderDraft[]> {
  const raw = await requestJson<RawDraft[]>('/api/reorders/drafts')
  return raw.map(mapDraft)
}

export async function createPurchaseDraft(input: {
  componentId: number
  draftQty: number
  reviewPeriodDays?: number
  notes?: string
}): Promise<PurchaseOrderDraft> {
  const raw = await requestJson<RawDraft>('/api/reorders/drafts', {
    method: 'POST',
    body: JSON.stringify({
      component_id: input.componentId,
      draft_qty: input.draftQty,
      review_period_days: input.reviewPeriodDays ?? 14,
      notes: input.notes,
    }),
  })
  return mapDraft(raw)
}

export async function updatePurchaseDraft(
  draftId: number,
  input: { draftQty?: number; notes?: string },
): Promise<PurchaseOrderDraft> {
  const raw = await requestJson<RawDraft>(`/api/reorders/drafts/${draftId}`, {
    method: 'PATCH',
    body: JSON.stringify({
      draft_qty: input.draftQty,
      notes: input.notes,
    }),
  })
  return mapDraft(raw)
}

export async function deletePurchaseDraft(draftId: number): Promise<void> {
  const response = await fetch(`${API_BASE}/api/reorders/drafts/${draftId}`, {
    method: 'DELETE',
  })
  if (!response.ok) {
    throw new Error(`Failed to delete draft (${response.status})`)
  }
}

export function getDraftsCsvExportUrl(): string {
  return `${API_BASE}/api/reorders/drafts/export.csv`
}

// ---- Stage 6: What-if Scenario Simulator ----

interface RawScenarioPreset {
  id: string
  label: string
  description: string
  demand_change_pct: number
  supplier_delay_days: number
  delay_existing_pos: boolean
}

interface RawScenarioResponse {
  snapshot_date: string
  is_baseline: boolean
  parameters: {
    demand_change_pct: number
    supplier_delay_days: number
    delay_existing_pos: boolean
    component_slugs: string[]
    review_period_days: number
    horizon: number
  }
  delay_policy_summary: string
  baseline_summary: {
    total_components: number
    critical_risks: number
    warning_risks: number
    healthy_count: number
    unpreventable_shortages: number
    delayed_po_risks: number
    total_recommended_qty: number
    total_estimated_cost_inr: number
  }
  scenario_summary: {
    total_components: number
    critical_risks: number
    warning_risks: number
    healthy_count: number
    unpreventable_shortages: number
    delayed_po_risks: number
    total_recommended_qty: number
    total_estimated_cost_inr: number
  }
  deltas: {
    critical_delta: number
    warning_delta: number
    healthy_delta: number
    unpreventable_delta: number
    qty_delta: number
    cost_delta_inr: number
  }
  chart_component: {
    component_slug: string
    sku: string
    component_name: string
    unit: string
    current_stock: number
    safety_stock: number
    reorder_point: number
    baseline_stockout_day: number | null
    baseline_stockout_date: string | null
    scenario_stockout_day: number | null
    scenario_stockout_date: string | null
    series: Array<{
      date: string
      day_offset: number
      baseline_stock: number
      scenario_stock: number
      baseline_po_qty: number
      scenario_po_qty: number
      safety_stock: number
      reorder_point: number
    }>
  } | null
  comparisons: Array<{
    component_id: number
    component_slug: string
    sku: string
    component_name: string
    category: string
    unit: string
    supplier_name: string
    operational_criticality: OperationalCriticality
    scenario_applied: boolean
    impact_changed: boolean
    baseline_severity: RiskStatus
    scenario_severity: RiskStatus
    baseline_stockout_day: number | null
    baseline_stockout_date: string | null
    scenario_stockout_day: number | null
    scenario_stockout_date: string | null
    baseline_order_deadline: string
    baseline_order_by_date: string
    baseline_recommended_action?: string
    scenario_order_deadline: string
    scenario_order_by_date: string
    scenario_recommended_action?: string
    baseline_lead_time_days: number
    scenario_lead_time_days: number
    baseline_recommended_qty: number
    scenario_recommended_qty: number
    qty_delta: number
    baseline_estimated_cost_inr: number
    scenario_estimated_cost_inr: number
    cost_delta_inr: number
    baseline_standard_in_time: boolean
    scenario_standard_in_time: boolean
    scenario_delayed_po: boolean
  }>
}

export async function fetchScenarioPresets(): Promise<ScenarioPreset[]> {
  const raw = await requestJson<RawScenarioPreset[]>('/api/simulator/presets')
  return raw.map((p) => ({
    id: p.id,
    label: p.label,
    description: p.description,
    demandChangePct: p.demand_change_pct,
    supplierDelayDays: p.supplier_delay_days,
    delayExistingPos: p.delay_existing_pos,
  }))
}

export async function runScenarioSimulation(
  req: ScenarioRequest,
  signal?: AbortSignal,
): Promise<ScenarioResponse> {
  const raw = await requestJson<RawScenarioResponse>('/api/simulator/run', {
    method: 'POST',
    signal,
    body: JSON.stringify({
      demand_change_pct: req.demandChangePct,
      supplier_delay_days: req.supplierDelayDays,
      delay_existing_pos: req.delayExistingPos,
      component_slugs: req.componentSlugs,
      review_period_days: req.reviewPeriodDays ?? 14,
      horizon: req.horizon ?? 30,
      chart_component_slug: req.chartComponentSlug,
    }),
  })

  return {
    snapshotDate: raw.snapshot_date,
    isBaseline: raw.is_baseline,
    parameters: {
      demandChangePct: raw.parameters.demand_change_pct,
      supplierDelayDays: raw.parameters.supplier_delay_days,
      delayExistingPos: raw.parameters.delay_existing_pos,
      componentSlugs: raw.parameters.component_slugs,
      reviewPeriodDays: raw.parameters.review_period_days,
      horizon: raw.parameters.horizon,
    },
    delayPolicySummary: raw.delay_policy_summary,
    baselineSummary: {
      totalComponents: raw.baseline_summary.total_components,
      criticalRisks: raw.baseline_summary.critical_risks,
      warningRisks: raw.baseline_summary.warning_risks,
      healthyCount: raw.baseline_summary.healthy_count,
      unpreventableShortages: raw.baseline_summary.unpreventable_shortages,
      delayedPoRisks: raw.baseline_summary.delayed_po_risks,
      totalRecommendedQty: raw.baseline_summary.total_recommended_qty,
      totalEstimatedCostInr: raw.baseline_summary.total_estimated_cost_inr,
    },
    scenarioSummary: {
      totalComponents: raw.scenario_summary.total_components,
      criticalRisks: raw.scenario_summary.critical_risks,
      warningRisks: raw.scenario_summary.warning_risks,
      healthyCount: raw.scenario_summary.healthy_count,
      unpreventableShortages: raw.scenario_summary.unpreventable_shortages,
      delayedPoRisks: raw.scenario_summary.delayed_po_risks,
      totalRecommendedQty: raw.scenario_summary.total_recommended_qty,
      totalEstimatedCostInr: raw.scenario_summary.total_estimated_cost_inr,
    },
    deltas: {
      criticalDelta: raw.deltas.critical_delta,
      warningDelta: raw.deltas.warning_delta,
      healthyDelta: raw.deltas.healthy_delta,
      unpreventableDelta: raw.deltas.unpreventable_delta,
      qtyDelta: raw.deltas.qty_delta,
      costDeltaInr: raw.deltas.cost_delta_inr,
    },
    chartComponent: raw.chart_component
      ? {
          componentSlug: raw.chart_component.component_slug,
          sku: raw.chart_component.sku,
          componentName: raw.chart_component.component_name,
          unit: raw.chart_component.unit,
          currentStock: raw.chart_component.current_stock,
          safetyStock: raw.chart_component.safety_stock,
          reorderPoint: raw.chart_component.reorder_point,
          baselineStockoutDay: raw.chart_component.baseline_stockout_day,
          baselineStockoutDate: raw.chart_component.baseline_stockout_date,
          scenarioStockoutDay: raw.chart_component.scenario_stockout_day,
          scenarioStockoutDate: raw.chart_component.scenario_stockout_date,
          series: raw.chart_component.series.map((s) => ({
            date: s.date,
            dayOffset: s.day_offset,
            baselineStock: s.baseline_stock,
            scenarioStock: s.scenario_stock,
            baselinePoQty: s.baseline_po_qty,
            scenarioPoQty: s.scenario_po_qty,
            safetyStock: s.safety_stock,
            reorderPoint: s.reorder_point,
          })),
        }
      : null,
    comparisons: raw.comparisons.map((r) => ({
      componentId: r.component_id,
      componentSlug: r.component_slug,
      sku: r.sku,
      componentName: r.component_name,
      category: r.category,
      unit: r.unit,
      supplierName: r.supplier_name,
      operationalCriticality: r.operational_criticality,
      scenarioApplied: r.scenario_applied,
      impactChanged: r.impact_changed,
      baselineSeverity: r.baseline_severity,
      scenarioSeverity: r.scenario_severity,
      baselineStockoutDay: r.baseline_stockout_day,
      baselineStockoutDate: r.baseline_stockout_date,
      scenarioStockoutDay: r.scenario_stockout_day,
      scenarioStockoutDate: r.scenario_stockout_date,
      baselineOrderDeadline: r.baseline_order_deadline,
      baselineOrderByDate: r.baseline_order_by_date,
      baselineRecommendedAction: r.baseline_recommended_action ?? 'Monitor',
      scenarioOrderDeadline: r.scenario_order_deadline,
      scenarioOrderByDate: r.scenario_order_by_date,
      scenarioRecommendedAction: r.scenario_recommended_action ?? 'Monitor',
      baselineLeadTimeDays: r.baseline_lead_time_days,
      scenarioLeadTimeDays: r.scenario_lead_time_days,
      baselineRecommendedQty: r.baseline_recommended_qty,
      scenarioRecommendedQty: r.scenario_recommended_qty,
      qtyDelta: r.qty_delta,
      baselineEstimatedCostInr: r.baseline_estimated_cost_inr,
      scenarioEstimatedCostInr: r.scenario_estimated_cost_inr,
      costDeltaInr: r.cost_delta_inr,
      baselineStandardInTime: r.baseline_standard_in_time,
      scenarioStandardInTime: r.scenario_standard_in_time,
      scenarioDelayedPo: r.scenario_delayed_po,
    })),
  }
}
