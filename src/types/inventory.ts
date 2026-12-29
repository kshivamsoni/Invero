export type RiskStatus = 'critical' | 'warning' | 'healthy'
export type OperationalCriticality = 'high' | 'medium' | 'low'
export type PurchaseOrderStatus = 'in_transit' | 'ordered' | 'scheduled' | 'received'

export type PageId =
  | 'home'
  | 'dashboard'
  | 'inventory'
  | 'forecast'
  | 'alerts'
  | 'reorders'
  | 'simulator'

export interface Supplier {
  id: number
  code: string
  name: string
  leadTimeDays: number
  location: string
  contactEmail: string
  notes: string
}

export interface InventoryComponent {
  id: number
  slug: string
  sku: string
  name: string
  category: string
  plantZone: string
  unit: string
  currentStock: number
  safetyStock: number
  reorderPoint: number
  maxCapacity: number
  dailyUsage: number
  unitCostInr: number
  operationalCriticality: OperationalCriticality
  supplierId: number
  supplier: string
  leadTimeDays: number
  daysUntilStockout: number
  orderDeadlineLabel: string
  orderByDate: string
  recommendedAction: string
  recommendedOrderQty: number
  status: RiskStatus
  alertNote: string
  updatedAt: string
}

export interface ConsumptionRecord {
  id: number
  componentId: number
  recordDate: string
  unitsConsumed: number
  stockEndOfDay: number
  shiftNote: string | null
}

export interface ComponentConsumptionHistory {
  componentId: number
  slug: string
  sku: string
  name: string
  unit: string
  records: ConsumptionRecord[]
}

export interface PurchaseOrder {
  id: number
  poNumber: string
  componentId: number
  componentSlug: string
  componentSku: string
  componentName: string
  category: string
  supplierId: number
  supplierName: string
  quantityOrdered: number
  unit: string
  unitCostInr: number
  totalCostInr: number
  orderDate: string
  expectedArrivalDate: string
  status: PurchaseOrderStatus
  notes: string | null
}

export interface AlertItem {
  id: string
  componentId: number
  componentSlug: string
  sku: string
  componentName: string
  category: string
  severity: 'critical' | 'warning'
  operationalCriticality: OperationalCriticality
  supplier: string
  leadTimeDays: number
  orderDeadlineLabel: string
  orderByDate: string
  recommendedAction: string
  daysUntilStockout: number | null
  projectedStockoutDate: string | null
  safetyBreachDate: string | null
  latestSafeOrderDate: string | null
  daysRemainingToOrder: number | null
  standardDeliveryInTime: boolean
  delayedPoAfterShortage: boolean
  currentStock: number
  reorderPoint: number
  recommendedOrderQty: number
  riskFlags: string[]
  reason: string
}

export interface ReorderRecommendation {
  id: string
  componentId: number
  componentSlug: string
  sku: string
  componentName: string
  category: string
  supplier: string
  currentStock: number
  reorderPoint: number
  leadTimeDays: number
  recommendedQty: number
  unit: string
  estimatedCostInr: number
  orderByDate: string
  orderDeadlineLabel: string
  recommendedAction: string
  priority: RiskStatus
  operationalCriticality: OperationalCriticality
}

export interface InventorySummary {
  snapshotDate: string
  totalComponents: number
  criticalRisks: number
  upcomingWarnings: number
  healthyStock: number
  incomingOrdersCount: number
  incomingUnitsTotal: number
  estimatedReorderCostInr: number
  alerts: AlertItem[]
  reorderRecommendations: ReorderRecommendation[]
}

export interface DepletionPoint {
  label: string
  actualStock: number | null
  projectedStock: number | null
  unitsConsumed: number | null
  predictedDemand: number | null
  incomingPoQty: number
  poNumbers: string[]
  safetyStock: number
  reorderPoint: number
}

// ---- Stage 3: Demand Forecasting & Stock Projection ----

export type ForecastHorizon = 7 | 14 | 30
export type DataSufficiency = 'sufficient' | 'limited' | 'insufficient'
export type ModelKey = 'seasonal_naive' | 'random_forest'

export interface ForecastHistoricalPoint {
  date: string
  unitsConsumed: number
  stockEndOfDay: number
}

export interface ForecastPoint {
  date: string
  dayOffset: number
  dayOfWeek: string
  predictedDemand: number
  seasonalNaiveDemand: number
  randomForestDemand: number | null
}

export interface HoldoutPoint {
  date: string
  actualDemand: number
  seasonalNaivePred: number
  randomForestPred: number | null
}

export interface ModelMetric {
  key: ModelKey
  modelName: string
  mae: number | null
  rmse: number | null
  isSelected: boolean
  status: 'evaluated' | 'fallback' | 'unavailable'
  note: string
}

export interface StockProjectionPoint {
  date: string
  dayOffset: number
  predictedDemand: number
  incomingPoQty: number
  poNumbers: string[]
  projectedStock: number
  safetyStock: number
  reorderPoint: number
  isStockout: boolean
}

export interface IncomingHorizonOrder {
  poNumber: string
  quantityOrdered: number
  expectedArrivalDate: string
  status: PurchaseOrderStatus
  supplierName: string
}

export interface ComponentForecast {
  componentId: number
  slug: string
  sku: string
  name: string
  category: string
  unit: string
  currentStock: number
  safetyStock: number
  reorderPoint: number
  supplierLeadTimeDays: number
  operationalCriticality: OperationalCriticality
  snapshotDate: string
  horizon: ForecastHorizon
  selectedModel: string
  selectedModelKey: ModelKey
  selectionReason: string
  dataSufficiency: DataSufficiency
  sufficiencyNote: string
  historyDays: number
  trainDays: number
  holdoutDays: number
  featuresUsed: string[]
  totalPredictedDemand: number
  averageDailyDemand: number
  historical: ForecastHistoricalPoint[]
  holdoutComparison: HoldoutPoint[]
  forecast: ForecastPoint[]
  modelMetrics: ModelMetric[]
  stockProjection: StockProjectionPoint[]
  projectedStockoutDay: number | null
  projectedStockoutDate: string | null
  incomingOrdersInHorizon: IncomingHorizonOrder[]
}

export interface ComponentComparisonRow {
  componentId: number
  slug: string
  sku: string
  name: string
  category: string
  historyDays: number
  dataSufficiency: DataSufficiency
  selectedModel: string
  selectedModelKey: ModelKey
  seasonalNaiveMae: number | null
  seasonalNaiveRmse: number | null
  randomForestMae: number | null
  randomForestRmse: number | null
  totalPredictedDemand: number
  averageDailyDemand: number
  projectedStockoutDay: number | null
}

export interface ModelComparisonSummary {
  horizon: ForecastHorizon
  totalComponents: number
  randomForestSelectedCount: number
  seasonalNaiveSelectedCount: number
  insufficientDataCount: number
  avgSeasonalNaiveMae: number | null
  avgSeasonalNaiveRmse: number | null
  avgRandomForestMae: number | null
  avgRandomForestRmse: number | null
  components: ComponentComparisonRow[]
}

// ---- Stage 4: Lead-Time-Aware Early Warning System ----

export interface RiskIncomingOrder {
  poNumber: string
  quantityOrdered: number
  expectedArrivalDate: string
  status: PurchaseOrderStatus
  arrivesAfterStockout: boolean
}

export interface ComponentRiskAlert {
  id: string
  componentId: number
  componentSlug: string
  sku: string
  componentName: string
  category: string
  plantZone: string
  unit: string
  supplierName: string
  leadTimeDays: number
  operationalCriticality: OperationalCriticality
  currentStock: number
  safetyStock: number
  reorderPoint: number
  maxCapacity: number
  unitCostInr: number
  averageDailyDemand: number
  selectedModel: string
  dataSufficiency: DataSufficiency
  severity: RiskStatus
  projectedStockoutDay: number | null
  projectedStockoutDate: string | null
  safetyBreachDay: number | null
  safetyBreachDate: string | null
  latestSafeOrderDate: string | null
  daysRemainingToOrder: number | null
  standardDeliveryInTime: boolean
  delayedPoAfterShortage: boolean
  orderDeadlineLabel: string
  orderByDate: string
  recommendedAction: string
  recommendedOrderQty: number
  riskFlags: string[]
  explanation: string
  incomingOrders: RiskIncomingOrder[]
  snapshotDate: string
  horizon: number
}

export interface RiskThresholdRule {
  level: RiskStatus
  title: string
  condition: string
}

export interface RiskThresholds {
  horizonDays: number
  criticalOrderDaysThreshold: number
  warningBufferByCriticality: Record<string, number>
  rules: RiskThresholdRule[]
}

export interface AlertsResponse {
  snapshotDate: string
  horizon: number
  totalComponents: number
  criticalCount: number
  warningCount: number
  healthyCount: number
  unpreventableShortagesCount: number
  delayedPoRiskCount: number
  overdueOrdersCount: number
  thresholds: RiskThresholds
  alerts: ComponentRiskAlert[]
}

// ---- Stage 5: Intelligent Reorder Planner & Draft Orders ----

export interface ReorderIncomingOrder {
  poNumber: string
  quantityOrdered: number
  expectedArrivalDate: string
  status: PurchaseOrderStatus
  countedInCoverage: boolean
  arrivesAfterStockout: boolean
}

export interface ReorderPlanItem {
  componentId: number
  componentSlug: string
  sku: string
  componentName: string
  category: string
  plantZone: string
  unit: string
  supplierId: number
  supplierName: string
  leadTimeDays: number
  reviewPeriodDays: number
  coverageDays: number
  operationalCriticality: OperationalCriticality
  riskLevel: RiskStatus
  riskFlags: string[]
  currentStock: number
  safetyStock: number
  reorderPoint: number
  unitCostInr: number
  demandLeadTime: number
  demandReviewPeriod: number
  totalCoverageDemand: number
  targetStockLevel: number
  incomingCoveredQty: number
  excludedLateIncomingQty: number
  rawShortfall: number
  minOrderQty: number
  packSize: number
  recommendedQty: number
  estimatedCostInr: number
  projectedStockAfter: number
  latestSafeOrderDate: string | null
  orderByDate: string
  orderDeadlineLabel: string
  recommendedAction: string
  daysRemainingToOrder: number | null
  projectedStockoutDate: string | null
  safetyBreachDate: string | null
  standardDeliveryInTime: boolean
  coveredByIncoming: boolean
  needsOrder: boolean
  incomingOrders: ReorderIncomingOrder[]
  explanation: string
  existingDraftId: number | null
  existingDraftQty: number | null
  snapshotDate: string
}

export interface ReorderPlannerResponse {
  snapshotDate: string
  reviewPeriodDays: number
  totalRecommendedItems: number
  totalEstimatedCostInr: number
  coveredByIncomingCount: number
  draftCount: number
  recommendations: ReorderPlanItem[]
  coveredByIncoming: ReorderPlanItem[]
}

export interface PurchaseOrderDraft {
  id: number
  draftNumber: string
  componentId: number
  componentSlug: string
  componentSku: string
  componentName: string
  category: string
  unit: string
  supplierId: number
  supplierName: string
  recommendedQty: number
  draftQty: number
  unitCostInr: number
  estimatedCostInr: number
  latestSafeOrderDate: string | null
  orderDeadlineLabel: string
  riskLevel: RiskStatus
  projectedStockAfter: number
  calculationNote: string
  status: 'draft'
  notes: string | null
  createdAt: string
  updatedAt: string
}

// ---- Stage 6: What-if Scenario Simulator ----

export interface ScenarioPreset {
  id: string
  label: string
  description: string
  demandChangePct: number
  supplierDelayDays: number
  delayExistingPos: boolean
}

export interface ScenarioRequest {
  demandChangePct: number
  supplierDelayDays: number
  delayExistingPos: boolean
  componentSlugs?: string[]
  reviewPeriodDays?: number
  horizon?: number
  chartComponentSlug?: string
}

export interface ScenarioFleetSummary {
  totalComponents: number
  criticalRisks: number
  warningRisks: number
  healthyCount: number
  unpreventableShortages: number
  delayedPoRisks: number
  totalRecommendedQty: number
  totalEstimatedCostInr: number
}

export interface ScenarioDeltas {
  criticalDelta: number
  warningDelta: number
  healthyDelta: number
  unpreventableDelta: number
  qtyDelta: number
  costDeltaInr: number
}

export interface ScenarioChartPoint {
  date: string
  dayOffset: number
  baselineStock: number
  scenarioStock: number
  baselinePoQty: number
  scenarioPoQty: number
  safetyStock: number
  reorderPoint: number
}

export interface ScenarioChart {
  componentSlug: string
  sku: string
  componentName: string
  unit: string
  currentStock: number
  safetyStock: number
  reorderPoint: number
  baselineStockoutDay: number | null
  baselineStockoutDate: string | null
  scenarioStockoutDay: number | null
  scenarioStockoutDate: string | null
  series: ScenarioChartPoint[]
}

export interface ScenarioComparisonRow {
  componentId: number
  componentSlug: string
  sku: string
  componentName: string
  category: string
  unit: string
  supplierName: string
  operationalCriticality: OperationalCriticality
  scenarioApplied: boolean
  impactChanged: boolean
  baselineSeverity: RiskStatus
  scenarioSeverity: RiskStatus
  baselineStockoutDay: number | null
  baselineStockoutDate: string | null
  scenarioStockoutDay: number | null
  scenarioStockoutDate: string | null
  baselineOrderDeadline: string
  baselineOrderByDate: string
  baselineRecommendedAction: string
  scenarioOrderDeadline: string
  scenarioOrderByDate: string
  scenarioRecommendedAction: string
  baselineLeadTimeDays: number
  scenarioLeadTimeDays: number
  baselineRecommendedQty: number
  scenarioRecommendedQty: number
  qtyDelta: number
  baselineEstimatedCostInr: number
  scenarioEstimatedCostInr: number
  costDeltaInr: number
  baselineStandardInTime: boolean
  scenarioStandardInTime: boolean
  scenarioDelayedPo: boolean
}

export interface ScenarioResponse {
  snapshotDate: string
  isBaseline: boolean
  parameters: {
    demandChangePct: number
    supplierDelayDays: number
    delayExistingPos: boolean
    componentSlugs: string[]
    reviewPeriodDays: number
    horizon: number
  }
  delayPolicySummary: string
  baselineSummary: ScenarioFleetSummary
  scenarioSummary: ScenarioFleetSummary
  deltas: ScenarioDeltas
  chartComponent: ScenarioChart | null
  comparisons: ScenarioComparisonRow[]
}

export function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount)
}

export function formatShortDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  if (!year || !month || !day) return isoDate
  const date = new Date(year, month - 1, day)
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/**
 * Build Dashboard chart points by combining recent actual EOD stock from SQLite
 * with the Stage 3 forecast-driven, PO-adjusted daily balance projection.
 */
export function buildForecastDepletionChartData(
  component: InventoryComponent,
  forecast: ComponentForecast | null,
  fallbackRecords: ConsumptionRecord[],
  snapshotDateIso: string,
  projectionDays = 14,
): DepletionPoint[] {
  const points: DepletionPoint[] = []

  if (forecast && forecast.historical.length > 0) {
    const recentHist = forecast.historical.slice(-7)
    recentHist.forEach((rec, idx) => {
      const isLast = idx === recentHist.length - 1
      points.push({
        label: isLast ? 'Today' : formatShortDate(rec.date),
        actualStock: rec.stockEndOfDay,
        projectedStock: isLast ? component.currentStock : null,
        unitsConsumed: rec.unitsConsumed,
        predictedDemand: null,
        incomingPoQty: 0,
        poNumbers: [],
        safetyStock: component.safetyStock,
        reorderPoint: component.reorderPoint,
      })
    })

    forecast.stockProjection.forEach((pt) => {
      points.push({
        label: formatShortDate(pt.date),
        actualStock: null,
        projectedStock: pt.projectedStock,
        unitsConsumed: null,
        predictedDemand: pt.predictedDemand,
        incomingPoQty: pt.incomingPoQty,
        poNumbers: pt.poNumbers,
        safetyStock: pt.safetyStock,
        reorderPoint: pt.reorderPoint,
      })
    })
    return points
  }

  // Fallback while forecast is loading
  const recentRecords = fallbackRecords.slice(-7)
  if (recentRecords.length > 0) {
    recentRecords.forEach((rec, idx) => {
      const isLast = idx === recentRecords.length - 1
      points.push({
        label: isLast ? 'Today' : formatShortDate(rec.recordDate),
        actualStock: rec.stockEndOfDay,
        projectedStock: isLast ? component.currentStock : null,
        unitsConsumed: rec.unitsConsumed,
        predictedDemand: null,
        incomingPoQty: 0,
        poNumbers: [],
        safetyStock: component.safetyStock,
        reorderPoint: component.reorderPoint,
      })
    })
  } else {
    points.push({
      label: 'Today',
      actualStock: component.currentStock,
      projectedStock: component.currentStock,
      unitsConsumed: null,
      predictedDemand: null,
      incomingPoQty: 0,
      poNumbers: [],
      safetyStock: component.safetyStock,
      reorderPoint: component.reorderPoint,
    })
  }

  const [y, m, d] = snapshotDateIso.split('-').map(Number)
  const baseDate = y && m && d ? new Date(y, m - 1, d) : new Date(2026, 11, 28)

  let projected = component.currentStock
  for (let day = 1; day <= projectionDays; day++) {
    const nextDate = new Date(baseDate)
    nextDate.setDate(baseDate.getDate() + day)
    projected = Math.max(0, projected - component.dailyUsage)
    points.push({
      label: nextDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      actualStock: null,
      projectedStock: Math.round(projected),
      unitsConsumed: null,
      predictedDemand: component.dailyUsage,
      incomingPoQty: 0,
      poNumbers: [],
      safetyStock: component.safetyStock,
      reorderPoint: component.reorderPoint,
    })
  }

  return points
}
