import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  BarChart3,
  BrainCircuit,
  CalendarClock,
  CheckCircle2,
  Database,
  Info,
  Loader2,
  RefreshCw,
  TrendingUp,
} from 'lucide-react'
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  fetchComponentForecast,
  fetchComponents,
  fetchModelComparison,
  isAbortError,
} from '../services/api'
import {
  formatShortDate,
  type ComponentForecast,
  type ForecastHorizon,
  type InventoryComponent,
  type ModelComparisonSummary,
} from '../types/inventory'
import { ComponentSelector } from '../components/ComponentSelector'
import { KpiCard } from '../components/KpiCard'
import { StatusBadge } from '../components/StatusBadge'
import { useTheme } from '../context/ThemeContext'

interface ForecastPageProps {
  initialComponentSlug?: string
  onSelectComponentSlug?: (slug: string) => void
}

const HORIZONS: ForecastHorizon[] = [7, 14, 30]

interface HistTooltipProps {
  active?: boolean
  payload?: Array<{
    payload?: { date: string; unitsConsumed: number; stockEndOfDay: number }
  }>
  unit: string
}

function HistoricalTooltip({ active, payload, unit }: HistTooltipProps) {
  if (!active || !payload || !payload[0]?.payload) return null
  const pt = payload[0].payload
  return (
    <div className="rounded-lg border border-[#323431] bg-[#141514]/95 p-3 shadow-xl backdrop-blur-sm">
      <p className="mb-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#9C9E98]">
        {formatShortDate(pt.date)}
      </p>
      <div className="space-y-1 text-[12.5px]">
        <div className="flex items-center justify-between gap-5">
          <span className="text-[#C8C9C3]">Daily Consumption</span>
          <span className="tabular-nums font-mono font-semibold text-[#F2F2ED]">
            {pt.unitsConsumed} {unit}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5 text-[11.5px] text-[#8E908B]">
          <span>End-of-Day Stock</span>
          <span className="tabular-nums font-mono">
            {pt.stockEndOfDay} {unit}
          </span>
        </div>
      </div>
    </div>
  )
}

interface PredTooltipProps {
  active?: boolean
  payload?: Array<{
    payload?: {
      date: string
      dayOfWeek: string
      predictedDemand: number
      seasonalNaiveDemand: number
      randomForestDemand: number | null
    }
  }>
  unit: string
  selectedKey: string
}

function PredictedTooltip({ active, payload, unit, selectedKey }: PredTooltipProps) {
  if (!active || !payload || !payload[0]?.payload) return null
  const pt = payload[0].payload
  return (
    <div className="rounded-lg border border-[#323431] bg-[#141514]/95 p-3 shadow-xl backdrop-blur-sm">
      <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.08em] text-[#9C9E98]">
        {formatShortDate(pt.date)} · {pt.dayOfWeek}
      </p>
      <div className="space-y-1.5 text-[12.5px]">
        <div className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-2 text-[#F2F2ED]">
            <span className="h-2 w-2 rounded-full bg-[#EBCB45]" />
            Selected ({selectedKey === 'random_forest' ? 'RF' : 'Naive'})
          </span>
          <span className="tabular-nums font-mono font-semibold text-[#EBCB45]">
            {pt.predictedDemand} {unit}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5 text-[11.5px] text-[#9C9E98]">
          <span>Seasonal Naive</span>
          <span className="tabular-nums font-mono">
            {pt.seasonalNaiveDemand} {unit}
          </span>
        </div>
        {pt.randomForestDemand !== null && (
          <div className="flex items-center justify-between gap-5 text-[11.5px] text-[#9C9E98]">
            <span>Random Forest</span>
            <span className="tabular-nums font-mono">
              {pt.randomForestDemand} {unit}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

export function ForecastPage({
  initialComponentSlug,
  onSelectComponentSlug,
}: ForecastPageProps) {
  const { isLight } = useTheme()
  const chartColors = {
    grid: isLight ? '#E6DFD1' : '#262826',
    axisStroke: isLight ? '#DDD6C6' : '#2A2C2A',
    tick: isLight ? '#62605A' : '#8E908B',
    bar: isLight ? '#4D4B45' : '#6E726B',
    barCursor: isLight ? 'rgba(24,24,24,0.05)' : 'rgba(242,242,237,0.04)',
    cursorLine: isLight ? '#B5AC96' : '#3E413C',
    accent: isLight ? '#C28A00' : '#EBCB45',
    accentFill: isLight ? '#F4C542' : '#EBCB45',
    dotBg: isLight ? '#FFFCF4' : '#101110',
  }
  const [components, setComponents] = useState<InventoryComponent[]>([])
  const [selectedSlug, setSelectedSlug] = useState<string>(initialComponentSlug ?? '')
  const [horizon, setHorizon] = useState<ForecastHorizon>(14)

  const [forecast, setForecast] = useState<ComponentForecast | null>(null)
  const [comparison, setComparison] = useState<ModelComparisonSummary | null>(null)

  const [isBootLoading, setIsBootLoading] = useState(true)
  const [isForecastLoading, setIsForecastLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const comparisonAbortRef = useRef<AbortController | null>(null)

  const loadInitial = useCallback(async () => {
    setIsBootLoading(true)
    setError(null)
    try {
      const [compList, compSummary] = await Promise.all([
        fetchComponents(),
        fetchModelComparison(horizon),
      ])
      setComponents(compList)
      setComparison(compSummary)

      const nextSlug =
        initialComponentSlug && compList.some((c) => c.slug === initialComponentSlug)
          ? initialComponentSlug
          : compList[0]?.slug ?? ''
      setSelectedSlug((prev) =>
        prev && compList.some((c) => c.slug === prev) ? prev : nextSlug,
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load forecasting data from the backend.',
      )
    } finally {
      setIsBootLoading(false)
    }
  }, [horizon, initialComponentSlug])

  useEffect(() => {
    void loadInitial()
    // Load once on mount; horizon changes are handled by dedicated effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!selectedSlug) return
    const controller = new AbortController()

    const loadForecast = async () => {
      setIsForecastLoading(true)
      setError(null)
      try {
        const data = await fetchComponentForecast(selectedSlug, horizon, controller.signal)
        if (!controller.signal.aborted) {
          setForecast(data)
        }
      } catch (err) {
        if (!isAbortError(err) && !controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : 'Failed to generate demand forecast.',
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsForecastLoading(false)
        }
      }
    }

    void loadForecast()
    return () => {
      controller.abort()
    }
  }, [selectedSlug, horizon])

  const handleHorizonChange = async (nextHorizon: ForecastHorizon) => {
    if (nextHorizon === horizon) return
    setHorizon(nextHorizon)
    comparisonAbortRef.current?.abort()
    const controller = new AbortController()
    comparisonAbortRef.current = controller
    try {
      const compSummary = await fetchModelComparison(nextHorizon, controller.signal)
      if (!controller.signal.aborted) {
        setComparison(compSummary)
      }
    } catch (err) {
      if (!isAbortError(err)) {
        // Keep previous summary quietly if comparison call fails
      }
    }
  }

  const handleSelectComponent = (slug: string) => {
    setSelectedSlug(slug)
    onSelectComponentSlug?.(slug)
  }

  const selectedComponent =
    components.find((c) => c.slug === selectedSlug) ?? components[0] ?? null

  const shortModelName = (key?: string) =>
    key === 'random_forest' ? 'Random Forest' : 'Seasonal Naive'

  const stockoutValue = forecast
    ? forecast.projectedStockoutDay !== null
      ? `Day ${forecast.projectedStockoutDay}`
      : `> ${horizon}d`
    : '—'

  const stockoutHelper = forecast
    ? forecast.projectedStockoutDate
      ? `Projected on ${formatShortDate(forecast.projectedStockoutDate)} (PO-adjusted)`
      : `No stockout within ${horizon}-day horizon`
    : 'Evaluating PO-adjusted balance'

  const historicalChartData =
    forecast?.historical.map((h) => ({
      ...h,
      label: formatShortDate(h.date),
    })) ?? []

  const predictedChartData =
    forecast?.forecast.map((f) => ({
      ...f,
      label: formatShortDate(f.date),
      alternateDemand:
        forecast.selectedModelKey === 'random_forest'
          ? f.seasonalNaiveDemand
          : f.randomForestDemand,
    })) ?? []

  return (
    <div className="relative min-h-[calc(100vh-8rem)] bg-[#101110]">
      <div
        className="industrial-grid-dense pointer-events-none absolute inset-x-0 top-0 h-[340px] opacity-80"
        style={{
          maskImage: 'linear-gradient(to bottom, black 0%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 0%, transparent 100%)',
        }}
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        {/* Header */}
        <header className="flex flex-col gap-4 border-b border-[#2A2C2A] pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-[#EBCB45]">
              <BrainCircuit className="h-3.5 w-3.5" />
              AI Demand Forecasting
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-[-0.02em] text-[#F2F2ED] sm:text-[34px]">
              Forecast & Model Evaluation
            </h1>
            <p className="mt-1.5 max-w-2xl text-[14px] text-[#9C9E98]">
              Chronological holdout evaluation comparing a Seasonal Naive baseline against a
              leak-free Random Forest Regressor using SQLite daily consumption history.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#2E302E] bg-[#1B1C1B] px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#9C9E98]">
              <Database className="h-3.5 w-3.5 text-[#EBCB45]" />
              <span>Scikit-learn · Pandas</span>
            </div>

            <button
              type="button"
              onClick={() => void loadInitial()}
              disabled={isBootLoading || isForecastLoading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#2E302E] bg-[#1B1C1B] px-3 py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#C8C9C3] transition hover:border-[#464944] hover:text-[#F2F2ED] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  isBootLoading || isForecastLoading ? 'animate-spin text-[#EBCB45]' : ''
                }`}
              />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        {/* Controls Bar */}
        {!isBootLoading && selectedComponent && (
          <section
            aria-label="Forecast controls"
            className="mt-6 flex flex-col gap-4 rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#8E908B]">
                Component
              </span>
              <ComponentSelector
                components={components}
                selectedComponent={selectedComponent}
                onSelect={handleSelectComponent}
                className="w-full sm:w-80 lg:w-96"
                ariaLabel="Select component to forecast"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#8E908B]">
                Horizon
              </span>
              <div
                role="group"
                aria-label="Select forecast horizon"
                className="inline-flex rounded-lg border border-[#2E302E] bg-[#141514] p-1"
              >
                {HORIZONS.map((h) => {
                  const active = horizon === h
                  return (
                    <button
                      key={h}
                      type="button"
                      onClick={() => void handleHorizonChange(h)}
                      aria-pressed={active}
                      className={`cursor-pointer rounded-md px-3.5 py-1.5 font-mono text-[12px] font-medium transition ${
                        active
                          ? 'bg-[#EBCB45] text-[#101110]'
                          : 'text-[#9C9E98] hover:text-[#F2F2ED]'
                      }`}
                    >
                      {h} Days
                    </button>
                  )
                })}
              </div>
            </div>
          </section>
        )}

        {/* Loading / Error / Content */}
        <div className="mt-6">
          {isBootLoading ? (
            <div className="space-y-6" aria-busy="true" aria-label="Loading forecast workspace">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-[132px] animate-pulse rounded-xl border border-[#2A2C2A] bg-[#1B1C1B]"
                  />
                ))}
              </div>
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                <div className="h-[360px] animate-pulse rounded-xl border border-[#2A2C2A] bg-[#1B1C1B]" />
                <div className="h-[360px] animate-pulse rounded-xl border border-[#2A2C2A] bg-[#1B1C1B]" />
              </div>
            </div>
          ) : error && !forecast ? (
            <section
              role="alert"
              className="rounded-xl border border-[#E5534B]/40 bg-[#1B1C1B] p-6 sm:p-8"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3">
                  <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-[#FF8A84]" />
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#F2F2ED]">
                      Could not load forecast data
                    </h2>
                    <p className="mt-1 text-[13.5px] text-[#9C9E98]">{error}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void loadInitial()}
                  className="btn-accent-glow inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-[#EBCB45] px-4 py-2 text-[13.5px] font-semibold text-[#101110]"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>Retry</span>
                </button>
              </div>
            </section>
          ) : forecast ? (
            <>
              {/* KPI Summary Cards */}
              <section
                aria-label="Forecast summary metrics"
                className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
              >
                <KpiCard
                  label={`Total Predicted (${horizon}d)`}
                  value={`${Math.round(forecast.totalPredictedDemand).toLocaleString()} ${forecast.unit}`}
                  helper={`Cumulative demand over ${horizon} days`}
                  icon={TrendingUp}
                  tone="warning"
                />
                <KpiCard
                  label="Avg Daily Demand"
                  value={`${forecast.averageDailyDemand.toFixed(1)} ${forecast.unit}`}
                  helper="Projected daily consumption mean"
                  icon={Activity}
                  tone="neutral"
                />
                <KpiCard
                  label="Selected Model"
                  value={shortModelName(forecast.selectedModelKey)}
                  helper={
                    forecast.dataSufficiency === 'sufficient'
                      ? `Won ${forecast.holdoutDays}d holdout evaluation`
                      : `Fallback (${forecast.dataSufficiency} history)`
                  }
                  icon={BrainCircuit}
                  tone="neutral"
                />
                <KpiCard
                  label="Projected Stockout"
                  value={stockoutValue}
                  helper={stockoutHelper}
                  icon={CalendarClock}
                  tone={forecast.projectedStockoutDay !== null ? 'critical' : 'healthy'}
                />
              </section>

              {/* Data Sufficiency / Evaluation Note */}
              <div
                className={`mt-5 flex items-start gap-3 rounded-xl border px-4 py-3 text-[13px] ${
                  forecast.dataSufficiency === 'sufficient'
                    ? 'border-[#2E302E] bg-[#161716] text-[#9C9E98]'
                    : 'border-[#EBCB45]/40 bg-[#EBCB45]/8 text-[#EBCB45]'
                }`}
              >
                {forecast.dataSufficiency === 'sufficient' ? (
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#EBCB45]" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#EBCB45]" />
                )}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em]">
                    {forecast.historyDays}d history · {forecast.trainDays}d train ·{' '}
                    {forecast.holdoutDays}d holdout
                  </span>
                  <span className="text-[#C8C9C3]">{forecast.sufficiencyNote}</span>
                </div>
              </div>

              {/* Dual Charts: Historical Consumption & Predicted Demand */}
              <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
                {/* Historical Consumption Chart */}
                <section className="relative rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-5 sm:p-6">
                  {isForecastLoading && (
                    <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-[#141514]/65 backdrop-blur-[1px]">
                      <span className="inline-flex items-center gap-2 rounded-lg border border-[#2E302E] bg-[#1B1C1B] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#9C9E98]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#EBCB45]" />
                        Updating
                      </span>
                    </div>
                  )}

                  <div className="flex items-start justify-between gap-3 border-b border-[#2A2C2A] pb-4">
                    <div>
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#9C9E98]">
                        <BarChart3 className="h-3.5 w-3.5" />
                        Historical Consumption
                      </span>
                      <h2 className="mt-1.5 font-display text-lg font-bold text-[#F2F2ED]">
                        Daily Usage ({forecast.historyDays} Days)
                      </h2>
                    </div>
                    <span className="rounded-md border border-[#2E302E] bg-[#141514] px-2.5 py-1 font-mono text-[11px] text-[#9C9E98]">
                      {forecast.sku}
                    </span>
                  </div>

                  <div className="mt-5 h-[280px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={historicalChartData}
                        margin={{ top: 10, right: 16, left: -12, bottom: 4 }}
                      >
                        <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
                        <XAxis
                          dataKey="label"
                          stroke={chartColors.tick}
                          tick={{ fill: chartColors.tick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                          tickLine={false}
                          axisLine={{ stroke: chartColors.axisStroke }}
                          minTickGap={26}
                        />
                        <YAxis
                          stroke={chartColors.tick}
                          tick={{ fill: chartColors.tick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                          tickLine={false}
                          axisLine={false}
                        />
                        <Tooltip
                          content={<HistoricalTooltip unit={forecast.unit} />}
                          cursor={{ fill: chartColors.barCursor }}
                        />
                        <Bar
                          dataKey="unitsConsumed"
                          fill={chartColors.bar}
                          radius={[3, 3, 0, 0]}
                          maxBarSize={24}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <p className="mt-3 text-[12px] text-[#8E908B]">
                    Recorded daily consumption sourced from the SQLite{' '}
                    <code className="rounded bg-[#141514] px-1.5 py-0.5 font-mono text-[11px] text-[#C8C9C3]">
                      consumption_history
                    </code>{' '}
                    table.
                  </p>
                </section>

                {/* Predicted Demand Chart */}
                <section className="relative rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-5 sm:p-6">
                  {isForecastLoading && (
                    <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-[#141514]/65 backdrop-blur-[1px]">
                      <span className="inline-flex items-center gap-2 rounded-lg border border-[#2E302E] bg-[#1B1C1B] px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#9C9E98]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#EBCB45]" />
                        Forecasting
                      </span>
                    </div>
                  )}

                  <div className="flex items-start justify-between gap-3 border-b border-[#2A2C2A] pb-4">
                    <div>
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#EBCB45]">
                        <TrendingUp className="h-3.5 w-3.5" />
                        Predicted Demand
                      </span>
                      <h2 className="mt-1.5 font-display text-lg font-bold text-[#F2F2ED]">
                        Next {horizon} Days Forecast
                      </h2>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#EBCB45]/35 bg-[#EBCB45]/10 px-2.5 py-1 font-mono text-[11px] font-medium text-[#EBCB45]">
                      <CheckCircle2 className="h-3 w-3" />
                      {shortModelName(forecast.selectedModelKey)}
                    </span>
                  </div>

                  <div className="mt-5 h-[280px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={predictedChartData}
                        margin={{ top: 10, right: 24, left: -12, bottom: 4 }}
                      >
                        <defs>
                          <linearGradient id="demandPredFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={chartColors.accentFill} stopOpacity={isLight ? 0.28 : 0.22} />
                            <stop offset="95%" stopColor={chartColors.accentFill} stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke={chartColors.grid} strokeDasharray="3 3" vertical={false} />
                        <XAxis
                          dataKey="label"
                          stroke={chartColors.tick}
                          padding={{ left: 6, right: 12 }}
                          tick={{ fill: chartColors.tick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                          tickLine={false}
                          axisLine={{ stroke: chartColors.axisStroke }}
                          minTickGap={26}
                        />
                        <YAxis
                          stroke={chartColors.tick}
                          tick={{ fill: chartColors.tick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                          tickLine={false}
                          axisLine={false}
                        />
                        <Tooltip
                          content={
                            <PredictedTooltip
                              unit={forecast.unit}
                              selectedKey={forecast.selectedModelKey}
                            />
                          }
                          cursor={{ stroke: chartColors.cursorLine, strokeDasharray: '3 3' }}
                        />
                        <Area
                          type="monotone"
                          dataKey="predictedDemand"
                          stroke={chartColors.accent}
                          strokeWidth={2.25}
                          fill="url(#demandPredFill)"
                          dot={horizon <= 14 ? { r: 2.5, fill: chartColors.accent, strokeWidth: 0 } : false}
                          activeDot={{ r: 4.5, fill: chartColors.accent, stroke: chartColors.dotBg, strokeWidth: 2 }}
                        />
                        {forecast.dataSufficiency === 'sufficient' && (
                          <Line
                            type="monotone"
                            dataKey="alternateDemand"
                            stroke={chartColors.tick}
                            strokeWidth={1.5}
                            strokeDasharray="4 4"
                            dot={false}
                            activeDot={{ r: 3.5, fill: chartColors.tick }}
                          />
                        )}
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] text-[#9C9E98]">
                    <span className="inline-flex items-center gap-2">
                      <span className="h-0.5 w-4 rounded-full bg-[#EBCB45]" />
                      Selected ({shortModelName(forecast.selectedModelKey)})
                    </span>
                    {forecast.dataSufficiency === 'sufficient' && (
                      <span className="inline-flex items-center gap-2">
                        <span className="h-0 w-4 border-t border-dashed border-[#8E908B]" />
                        Comparison (
                        {forecast.selectedModelKey === 'random_forest'
                          ? 'Seasonal Naive'
                          : 'Random Forest'}
                        )
                      </span>
                    )}
                  </div>
                </section>
              </div>

              {/* Model Evaluation & Holdout Comparison */}
              <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-12">
                <section className="rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-5 sm:p-6 xl:col-span-7">
                  <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#EBCB45]">
                    Model Selection & Metrics
                  </span>
                  <h2 className="mt-1.5 font-display text-xl font-bold text-[#F2F2ED]">
                    Chronological Holdout Evaluation
                  </h2>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#9C9E98]">
                    {forecast.selectionReason}
                  </p>

                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    {forecast.modelMetrics.map((m) => (
                      <div
                        key={m.key}
                        className={`rounded-xl border p-4 ${
                          m.isSelected
                            ? 'border-[#EBCB45]/55 bg-[#20221E]'
                            : 'border-[#2A2C2A] bg-[#141514]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-display text-[16px] font-bold text-[#F2F2ED]">
                            {m.modelName}
                          </h3>
                          {m.isSelected ? (
                            <StatusBadge status="warning" label="Selected" />
                          ) : (
                            <span className="rounded-md border border-[#2E302E] bg-[#1B1C1B] px-2 py-0.5 font-mono text-[10.5px] uppercase text-[#8E908B]">
                              {m.status}
                            </span>
                          )}
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-3">
                          <div className="rounded-lg border border-[#2A2C2A] bg-[#101110]/70 px-3 py-2">
                            <p className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#8E908B]">
                              MAE
                            </p>
                            <p className="tabular-nums mt-1 font-display text-lg font-bold text-[#F2F2ED]">
                              {m.mae !== null ? m.mae.toFixed(2) : 'N/A'}
                            </p>
                          </div>
                          <div className="rounded-lg border border-[#2A2C2A] bg-[#101110]/70 px-3 py-2">
                            <p className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#8E908B]">
                              RMSE
                            </p>
                            <p className="tabular-nums mt-1 font-display text-lg font-bold text-[#F2F2ED]">
                              {m.rmse !== null ? m.rmse.toFixed(2) : 'N/A'}
                            </p>
                          </div>
                        </div>

                        <p className="mt-3 text-[12px] leading-relaxed text-[#8E908B]">
                          {m.note}
                        </p>
                      </div>
                    ))}
                  </div>

                  {/* Engineered Features */}
                  <div className="mt-5 border-t border-[#2A2C2A] pt-4">
                    <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#8E908B]">
                      Strictly Causal Features (Zero Future Leakage)
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {forecast.featuresUsed.map((feature) => (
                        <span
                          key={feature}
                          className="rounded-md border border-[#2E302E] bg-[#141514] px-2.5 py-1 font-mono text-[11px] text-[#C8C9C3]"
                        >
                          {feature}
                        </span>
                      ))}
                    </div>
                  </div>
                </section>

                {/* Holdout Actuals vs Predictions Table */}
                <section className="overflow-hidden rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] xl:col-span-5">
                  <div className="border-b border-[#2A2C2A] p-5 sm:p-6">
                    <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#9C9E98]">
                      Leak-Free Backtest
                    </span>
                    <h2 className="mt-1.5 font-display text-lg font-bold text-[#F2F2ED]">
                      Holdout Window Predictions
                    </h2>
                  </div>

                  {forecast.holdoutComparison.length === 0 ? (
                    <p className="p-6 text-[13.5px] text-[#8E908B]">
                      Not enough historical days to form a chronological holdout window.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="border-b border-[#2A2C2A] bg-[#161716] font-mono text-[11px] uppercase tracking-[0.08em] text-[#8E908B]">
                            <th className="px-5 py-3 font-medium">Date</th>
                            <th className="px-3 py-3 font-medium text-right">Actual</th>
                            <th className="px-3 py-3 font-medium text-right">Naive</th>
                            <th className="px-5 py-3 font-medium text-right">RF</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#242624] font-mono text-[12.5px]">
                          {forecast.holdoutComparison.map((row) => (
                            <tr key={row.date} className="hover:bg-[#1F211F]">
                              <td className="px-5 py-3 text-[#C8C9C3]">
                                {formatShortDate(row.date)}
                              </td>
                              <td className="tabular-nums px-3 py-3 text-right font-semibold text-[#F2F2ED]">
                                {row.actualDemand.toFixed(1)}
                              </td>
                              <td className="tabular-nums px-3 py-3 text-right text-[#9C9E98]">
                                {row.seasonalNaivePred.toFixed(1)}
                              </td>
                              <td className="tabular-nums px-5 py-3 text-right text-[#EBCB45]">
                                {row.randomForestPred !== null
                                  ? row.randomForestPred.toFixed(1)
                                  : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>

              {/* Fleet-Wide Model Comparison Table */}
              {comparison && (
                <section className="mt-6 overflow-hidden rounded-xl border border-[#2A2C2A] bg-[#1B1C1B]">
                  <div className="flex flex-col gap-4 border-b border-[#2A2C2A] p-5 lg:flex-row lg:items-center lg:justify-between sm:p-6">
                    <div>
                      <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#EBCB45]">
                        Fleet Comparison · {comparison.horizon}-Day Horizon
                      </span>
                      <h2 className="mt-1.5 font-display text-xl font-bold text-[#F2F2ED]">
                        Model Comparison Across All Components
                      </h2>
                    </div>

                    <div className="flex flex-wrap gap-3">
                      <div className="rounded-lg border border-[#2E302E] bg-[#141514] px-3.5 py-2 font-mono text-[11.5px]">
                        <span className="text-[#8E908B]">Avg Naive RMSE: </span>
                        <span className="tabular-nums font-semibold text-[#F2F2ED]">
                          {comparison.avgSeasonalNaiveRmse?.toFixed(2) ?? '—'}
                        </span>
                      </div>
                      <div className="rounded-lg border border-[#2E302E] bg-[#141514] px-3.5 py-2 font-mono text-[11.5px]">
                        <span className="text-[#8E908B]">Avg RF RMSE: </span>
                        <span className="tabular-nums font-semibold text-[#EBCB45]">
                          {comparison.avgRandomForestRmse?.toFixed(2) ?? '—'}
                        </span>
                      </div>
                      <div className="rounded-lg border border-[#2E302E] bg-[#141514] px-3.5 py-2 font-mono text-[11.5px]">
                        <span className="text-[#8E908B]">RF / Naive Wins: </span>
                        <span className="tabular-nums font-semibold text-[#F2F2ED]">
                          {comparison.randomForestSelectedCount} /{' '}
                          {comparison.seasonalNaiveSelectedCount}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[820px] border-collapse text-left">
                      <thead>
                        <tr className="border-b border-[#2A2C2A] bg-[#161716] font-mono text-[11px] uppercase tracking-[0.08em] text-[#8E908B]">
                          <th className="px-5 py-3.5 font-medium">Component</th>
                          <th className="px-4 py-3.5 font-medium text-right">Naive MAE / RMSE</th>
                          <th className="px-4 py-3.5 font-medium text-right">RF MAE / RMSE</th>
                          <th className="px-4 py-3.5 font-medium">Selected</th>
                          <th className="px-4 py-3.5 font-medium text-right">
                            Pred. ({comparison.horizon}d)
                          </th>
                          <th className="px-5 py-3.5 font-medium text-right">Stockout</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#242624]">
                        {comparison.components.map((row) => {
                          const isActive = row.slug === selectedSlug
                          return (
                            <tr
                              key={row.slug}
                              onClick={() => {
                                handleSelectComponent(row.slug)
                                window.scrollTo({ top: 0, behavior: 'smooth' })
                              }}
                              className={`group cursor-pointer transition-colors ${
                                isActive ? 'bg-[#222420]' : 'hover:bg-[#1F211F]'
                              }`}
                            >
                              <td className="px-5 py-3.5">
                                <p className="text-[13.5px] font-semibold text-[#F2F2ED] transition-colors group-hover:text-[#EBCB45]">
                                  {row.name}
                                </p>
                                <p className="mt-0.5 font-mono text-[11px] text-[#8E908B]">
                                  {row.sku} · {row.category} · {row.historyDays}d
                                </p>
                              </td>
                              <td className="tabular-nums px-4 py-3.5 text-right font-mono text-[12.5px] text-[#C8C9C3]">
                                {row.seasonalNaiveMae !== null && row.seasonalNaiveRmse !== null
                                  ? `${row.seasonalNaiveMae.toFixed(2)} / ${row.seasonalNaiveRmse.toFixed(2)}`
                                  : '—'}
                              </td>
                              <td className="tabular-nums px-4 py-3.5 text-right font-mono text-[12.5px] text-[#C8C9C3]">
                                {row.randomForestMae !== null && row.randomForestRmse !== null
                                  ? `${row.randomForestMae.toFixed(2)} / ${row.randomForestRmse.toFixed(2)}`
                                  : '—'}
                              </td>
                              <td className="px-4 py-3.5">
                                <StatusBadge
                                  status={row.selectedModelKey === 'random_forest' ? 'warning' : 'healthy'}
                                  label={shortModelName(row.selectedModelKey)}
                                />
                              </td>
                              <td className="tabular-nums px-4 py-3.5 text-right font-mono text-[12.5px] font-semibold text-[#F2F2ED]">
                                {Math.round(row.totalPredictedDemand).toLocaleString()}
                              </td>
                              <td className="tabular-nums px-5 py-3.5 text-right font-mono text-[12.5px]">
                                {row.projectedStockoutDay !== null ? (
                                  <span className="text-[#FF8A84]">
                                    Day {row.projectedStockoutDay}
                                  </span>
                                ) : (
                                  <span className="text-[#73D29C]">&gt; {comparison.horizon}d</span>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
