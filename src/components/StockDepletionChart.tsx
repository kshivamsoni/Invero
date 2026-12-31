import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ArrowRight, Clock, Loader2, Package, TrendingDown, Truck } from 'lucide-react'
import {
  buildForecastDepletionChartData,
  formatShortDate,
  type ComponentForecast,
  type ConsumptionRecord,
  type DepletionPoint,
  type InventoryComponent,
} from '../types/inventory'
import { ComponentSelector } from './ComponentSelector'
import { StatusBadge } from './StatusBadge'
import { useTheme } from '../context/ThemeContext'

interface StockDepletionChartProps {
  components: InventoryComponent[]
  selectedComponent: InventoryComponent
  consumptionRecords: ConsumptionRecord[]
  forecast: ComponentForecast | null
  snapshotDate: string
  safetyBreachDate?: string | null
  isLoadingHistory: boolean
  historyError: string | null
  onSelectComponent: (componentSlug: string) => void
  onOpenForecastPage?: (componentSlug: string) => void
}

interface CustomTooltipProps {
  active?: boolean
  payload?: Array<{
    dataKey?: string
    value?: number | null
    payload?: DepletionPoint
  }>
  label?: string
  unit: string
  reorderPoint: number
  safetyStock: number
}

function ChartTooltip({
  active,
  payload,
  label,
  unit,
  reorderPoint,
  safetyStock,
}: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null

  const actualEntry = payload.find((p) => p.dataKey === 'actualStock' && p.value != null)
  const projectedEntry = payload.find((p) => p.dataKey === 'projectedStock' && p.value != null)
  const point = payload[0]?.payload

  return (
    <div className="rounded-lg border border-[#323431] bg-[#141514]/95 p-3 shadow-xl backdrop-blur-sm">
      <p className="mb-2 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#9C9E98]">
        {label}
      </p>
      <div className="space-y-1.5 text-[12.5px]">
        {actualEntry && (
          <div className="flex items-center justify-between gap-5">
            <span className="flex items-center gap-2 text-[#D8D8D2]">
              <span className="h-2 w-2 rounded-full bg-[#F2F2ED]" />
              Actual Stock
            </span>
            <span className="tabular-nums font-mono font-semibold text-[#F2F2ED]">
              {actualEntry.value} {unit}
            </span>
          </div>
        )}
        {projectedEntry && (
          <div className="flex items-center justify-between gap-5">
            <span className="flex items-center gap-2 text-[#D8D8D2]">
              <span className="h-2 w-2 rounded-full bg-[#EBCB45]" />
              {actualEntry ? 'Forecast Start' : 'Projected Balance'}
            </span>
            <span className="tabular-nums font-mono font-semibold text-[#EBCB45]">
              {projectedEntry.value} {unit}
            </span>
          </div>
        )}
        {point && point.predictedDemand !== null && (
          <div className="flex items-center justify-between gap-5 text-[11.5px] text-[#9C9E98]">
            <span>Predicted Demand</span>
            <span className="tabular-nums font-mono">
              -{point.predictedDemand.toFixed(1)} {unit}
            </span>
          </div>
        )}
        {point && point.incomingPoQty > 0 && (
          <div className="flex items-center justify-between gap-5 rounded bg-[#4CAF7A]/12 px-1.5 py-1 text-[11.5px] text-[#73D29C]">
            <span>PO ({point.poNumbers.join(', ')})</span>
            <span className="tabular-nums font-mono font-semibold">
              +{point.incomingPoQty} {unit}
            </span>
          </div>
        )}
        <div className="my-1.5 h-px bg-[#2A2C2A]" />
        <div className="flex items-center justify-between gap-5 text-[11.5px] text-[#8E908B]">
          <span>Reorder Point</span>
          <span className="tabular-nums font-mono">
            {reorderPoint} {unit}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5 text-[11.5px] text-[#8E908B]">
          <span>Safety Stock</span>
          <span className="tabular-nums font-mono">
            {safetyStock} {unit}
          </span>
        </div>
      </div>
    </div>
  )
}

export function StockDepletionChart({
  components,
  selectedComponent,
  consumptionRecords,
  forecast,
  snapshotDate,
  safetyBreachDate,
  isLoadingHistory,
  historyError,
  onSelectComponent,
  onOpenForecastPage,
}: StockDepletionChartProps) {
  const { isLight } = useTheme()
  const chartColors = {
    grid: isLight ? '#E6DFD1' : '#262826',
    axisStroke: isLight ? '#DDD6C6' : '#2A2C2A',
    tick: isLight ? '#62605A' : '#8E908B',
    cursor: isLight ? '#B5AC96' : '#3E413C',
    todayLine: isLight ? '#9A9486' : '#464944',
    actual: isLight ? '#181818' : '#F2F2ED',
    projected: isLight ? '#C28A00' : '#EBCB45',
    projectedFill: isLight ? '#F4C542' : '#EBCB45',
    po: isLight ? '#166534' : '#4CAF7A',
    poLabel: isLight ? '#166534' : '#73D29C',
    safety: isLight ? '#B42318' : '#E5534B',
    dotBg: isLight ? '#FFFCF4' : '#101110',
  }
  const data = buildForecastDepletionChartData(
    selectedComponent,
    forecast,
    consumptionRecords,
    snapshotDate,
    14,
  )

  const stockValues = data.flatMap((d) => [d.actualStock ?? 0, d.projectedStock ?? 0])
  const yMax = Math.ceil(
    Math.max(
      ...stockValues,
      selectedComponent.reorderPoint * 1.15,
      selectedComponent.safetyStock * 1.4,
    ) * 1.1,
  )

  const poArrivalPoints = data.filter((pt) => pt.incomingPoQty > 0)
  const projectedStockoutLabel = forecast
    ? forecast.projectedStockoutDay !== null
      ? `${forecast.projectedStockoutDay}`
      : '>14'
    : `${selectedComponent.daysUntilStockout}`
  const projectedStockoutUnit =
    forecast && forecast.projectedStockoutDay === null ? 'days safe' : 'days'

  const modelBadgeLabel = forecast
    ? forecast.selectedModelKey === 'random_forest'
      ? 'Random Forest'
      : 'Seasonal Naive'
    : null

  return (
    <section
      aria-label="Stock depletion forecast chart"
      className="flex flex-col rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-5 sm:p-6"
    >
      {/* Header + Selector */}
      <div className="flex flex-col gap-4 border-b border-[#2A2C2A] pb-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#EBCB45]">
              Depletion Trajectory
            </span>
            <StatusBadge status={selectedComponent.status} />
            {modelBadgeLabel && (
              <span className="rounded-md border border-[#2E302E] bg-[#141514] px-2 py-0.5 font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#C8C9C3]">
                Model: {modelBadgeLabel}
              </span>
            )}
          </div>
          <h2 className="mt-2 truncate font-display text-xl font-bold tracking-[-0.015em] text-[#F2F2ED]">
            {selectedComponent.name}
          </h2>
          <p className="mt-1 font-mono text-[12px] text-[#8E908B]">
            {selectedComponent.sku} · {selectedComponent.category} · {selectedComponent.plantZone} ·{' '}
            <span className="uppercase text-[#C8C9C3]">
              {selectedComponent.operationalCriticality} criticality
            </span>
          </p>
        </div>

        <ComponentSelector
          components={components}
          selectedComponent={selectedComponent}
          onSelect={onSelectComponent}
          ariaLabel="Select component to inspect depletion chart"
        />
      </div>

      {/* Inline component metrics */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-[#2A2C2A] bg-[#141514] px-3.5 py-3">
          <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#8E908B]">
            <Package className="h-3.5 w-3.5 text-[#EBCB45]" />
            <span>On Hand</span>
          </div>
          <p className="tabular-nums mt-1 font-display text-lg font-bold text-[#F2F2ED]">
            {selectedComponent.currentStock}{' '}
            <span className="font-sans text-xs font-normal text-[#8E908B]">
              {selectedComponent.unit}
            </span>
          </p>
        </div>

        <div className="rounded-lg border border-[#2A2C2A] bg-[#141514] px-3.5 py-3">
          <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#8E908B]">
            <TrendingDown className="h-3.5 w-3.5 text-[#9C9E98]" />
            <span>Pred. Usage</span>
          </div>
          <p className="tabular-nums mt-1 font-display text-lg font-bold text-[#F2F2ED]">
            {forecast ? forecast.averageDailyDemand.toFixed(1) : selectedComponent.dailyUsage}{' '}
            <span className="font-sans text-xs font-normal text-[#8E908B]">/ day</span>
          </p>
        </div>

        <div className="rounded-lg border border-[#2A2C2A] bg-[#141514] px-3.5 py-3">
          <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#8E908B]">
            <Truck className="h-3.5 w-3.5 text-[#9C9E98]" />
            <span>Lead Time</span>
          </div>
          <p className="tabular-nums mt-1 font-display text-lg font-bold text-[#F2F2ED]">
            {selectedComponent.leadTimeDays}{' '}
            <span className="font-sans text-xs font-normal text-[#8E908B]">days</span>
          </p>
        </div>

        <div className="rounded-lg border border-[#2A2C2A] bg-[#141514] px-3.5 py-3">
          <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#8E908B]">
            <Clock
              className={`h-3.5 w-3.5 ${
                forecast && forecast.projectedStockoutDay === null && !safetyBreachDate
                  ? 'text-[#73D29C]'
                  : forecast && forecast.projectedStockoutDay !== null
                    ? 'text-[#FF8A84]'
                    : 'text-[#EBCB45]'
              }`}
            />
            <span>
              {forecast && forecast.projectedStockoutDay !== null
                ? 'Stockout (PO)'
                : safetyBreachDate
                  ? 'Safety Breach'
                  : 'Stockout (PO)'}
            </span>
          </div>
          <p className="tabular-nums mt-1 font-display text-lg font-bold text-[#F2F2ED]">
            {forecast && forecast.projectedStockoutDay !== null ? (
              <>
                {projectedStockoutLabel}{' '}
                <span className="font-sans text-xs font-normal text-[#8E908B]">days</span>
              </>
            ) : safetyBreachDate ? (
              <>
                {formatShortDate(safetyBreachDate)}{' '}
                <span className="font-sans text-xs font-normal text-[#8E908B]">
                  (&gt;14d stock)
                </span>
              </>
            ) : (
              <>
                {projectedStockoutLabel}{' '}
                <span className="font-sans text-xs font-normal text-[#8E908B]">
                  {projectedStockoutUnit}
                </span>
              </>
            )}
          </p>
        </div>
      </div>

      {/* Chart */}
      <div className="relative mt-5 h-[290px] w-full sm:h-[320px]">
        {isLoadingHistory && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-lg bg-[#141514]/70 backdrop-blur-[1px]">
            <span className="inline-flex items-center gap-2 rounded-lg border border-[#2E302E] bg-[#1B1C1B] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#9C9E98]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#EBCB45]" />
              Updating forecast
            </span>
          </div>
        )}
        {historyError && (
          <p className="mb-2 rounded-md border border-[#E5534B]/30 bg-[#E5534B]/10 px-3 py-1.5 text-[12px] text-[#FF8A84]">
            Could not load forecast projection: {historyError}
          </p>
        )}
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 14, right: 28, left: -12, bottom: 4 }}>
            <defs>
              <linearGradient id="actualFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={chartColors.actual} stopOpacity={isLight ? 0.1 : 0.14} />
                <stop offset="95%" stopColor={chartColors.actual} stopOpacity={0.01} />
              </linearGradient>
              <linearGradient id="projectedFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={chartColors.projectedFill} stopOpacity={isLight ? 0.28 : 0.22} />
                <stop offset="95%" stopColor={chartColors.projectedFill} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="label"
              stroke={chartColors.tick}
              padding={{ left: 6, right: 14 }}
              tick={{ fill: chartColors.tick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
              tickLine={false}
              axisLine={{ stroke: chartColors.axisStroke }}
              interval="preserveStartEnd"
              minTickGap={28}
            />
            <YAxis
              stroke={chartColors.tick}
              domain={[0, yMax]}
              tick={{ fill: chartColors.tick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              content={
                <ChartTooltip
                  unit={selectedComponent.unit}
                  reorderPoint={selectedComponent.reorderPoint}
                  safetyStock={selectedComponent.safetyStock}
                />
              }
              cursor={{ stroke: chartColors.cursor, strokeDasharray: '3 3' }}
            />
            <ReferenceLine
              x="Today"
              stroke={chartColors.todayLine}
              strokeDasharray="4 4"
              label={{
                value: 'TODAY',
                position: 'insideTopRight',
                fill: chartColors.tick,
                fontSize: 10,
                fontFamily: 'JetBrains Mono, monospace',
              }}
            />
            {poArrivalPoints.map((poPt) => (
              <ReferenceLine
                key={poPt.label}
                x={poPt.label}
                stroke={chartColors.po}
                strokeOpacity={0.75}
                strokeDasharray="3 3"
                label={{
                  value: `+${poPt.incomingPoQty} PO`,
                  position: 'insideTopLeft',
                  fill: chartColors.poLabel,
                  fontSize: 10,
                  fontFamily: 'JetBrains Mono, monospace',
                }}
              />
            ))}
            <ReferenceLine
              y={selectedComponent.reorderPoint}
              stroke={chartColors.projected}
              strokeOpacity={isLight ? 0.72 : 0.55}
              strokeDasharray="5 5"
            />
            <ReferenceLine
              y={selectedComponent.safetyStock}
              stroke={chartColors.safety}
              strokeOpacity={0.75}
              strokeDasharray="3 4"
            />
            <Area
              type="monotone"
              dataKey="actualStock"
              stroke={chartColors.actual}
              strokeWidth={2}
              fill="url(#actualFill)"
              connectNulls={false}
              dot={{ r: 2.5, fill: chartColors.actual, strokeWidth: 0 }}
              activeDot={{ r: 4.5, fill: chartColors.actual, stroke: chartColors.dotBg, strokeWidth: 2 }}
            />
            <Area
              type="monotone"
              dataKey="projectedStock"
              stroke={chartColors.projected}
              strokeWidth={2.25}
              strokeDasharray="6 4"
              fill="url(#projectedFill)"
              connectNulls={false}
              dot={(props) => {
                const pt = props.payload as DepletionPoint | undefined
                if (pt && pt.incomingPoQty > 0 && props.cx != null && props.cy != null) {
                  return (
                    <circle
                      key={`po-dot-${props.index}`}
                      cx={props.cx}
                      cy={props.cy}
                      r={4.5}
                      fill={chartColors.po}
                      stroke={chartColors.dotBg}
                      strokeWidth={2}
                    />
                  )
                }
                return <g key={`empty-${props.index}`} />
              }}
              activeDot={{ r: 4.5, fill: chartColors.projected, stroke: chartColors.dotBg, strokeWidth: 2 }}
            />
            <Line
              type="monotone"
              dataKey="reorderPoint"
              stroke="transparent"
              dot={false}
              activeDot={false}
              legendType="none"
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Legend & Context Footer */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#2A2C2A] pt-4 text-[12px]">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[#9C9E98]">
          <span className="inline-flex items-center gap-2">
            <span className="h-0.5 w-4 rounded-full bg-[#F2F2ED]" />
            Historical
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="h-0 w-4 border-t-2 border-dashed border-[#EBCB45]" />
            Forecast Balance
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#4CAF7A]" />
            PO Arrival
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="h-0 w-4 border-t border-dashed border-[#EBCB45]/75" />
            ROP ({selectedComponent.reorderPoint})
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="h-0 w-4 border-t border-dashed border-[#E5534B]/80" />
            Safety ({selectedComponent.safetyStock})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {forecast && forecast.incomingOrdersInHorizon.length > 0 && (
            <span className="font-mono text-[11px] text-[#73D29C]">
              Next PO: +{forecast.incomingOrdersInHorizon[0].quantityOrdered}{' '}
              ({formatShortDate(forecast.incomingOrdersInHorizon[0].expectedArrivalDate)})
            </span>
          )}
          {onOpenForecastPage && (
            <button
              type="button"
              onClick={() => onOpenForecastPage(selectedComponent.slug)}
              className="inline-flex cursor-pointer items-center gap-1 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#EBCB45] transition hover:text-[#F2D65D]"
            >
              <span>Full Forecast</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
