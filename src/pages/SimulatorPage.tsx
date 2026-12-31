import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  FlaskConical,
  IndianRupee,
  Info,
  Loader2,
  Package,
  Play,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Zap,
} from 'lucide-react'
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
import {
  fetchComponents,
  fetchScenarioPresets,
  isAbortError,
  runScenarioSimulation,
} from '../services/api'
import {
  formatInr,
  formatShortDate,
  type InventoryComponent,
  type ScenarioChartPoint,
  type ScenarioPreset,
  type ScenarioResponse,
} from '../types/inventory'
import { ComponentSelector } from '../components/ComponentSelector'
import { StatusBadge } from '../components/StatusBadge'
import { useTheme } from '../context/ThemeContext'

interface SimTooltipProps {
  active?: boolean
  payload?: Array<{ payload?: ScenarioChartPoint }>
  unit: string
}

function SimChartTooltip({ active, payload, unit }: SimTooltipProps) {
  if (!active || !payload || !payload[0]?.payload) return null
  const pt = payload[0].payload
  const diff = pt.scenarioStock - pt.baselineStock
  return (
    <div className="rounded-lg border border-[#323431] bg-[#141514]/95 p-3 shadow-xl backdrop-blur-sm">
      <p className="mb-2 font-mono text-[11px] uppercase tracking-[0.08em] text-[#9C9E98]">
        {pt.dayOffset === 0 ? 'Today' : `${formatShortDate(pt.date)} (Day ${pt.dayOffset})`}
      </p>
      <div className="space-y-1.5 text-[12.5px]">
        <div className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-2 text-[#D8D8D2]">
            <span className="h-2 w-2 rounded-full bg-[#C8C9C3]" />
            Baseline Stock
          </span>
          <span className="tabular-nums font-mono font-semibold text-[#F2F2ED]">
            {pt.baselineStock} {unit}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-2 text-[#D8D8D2]">
            <span className="h-2 w-2 rounded-full bg-[#EBCB45]" />
            Scenario Stock
          </span>
          <span className="tabular-nums font-mono font-semibold text-[#EBCB45]">
            {pt.scenarioStock} {unit}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5 text-[11.5px]">
          <span className="text-[#8E908B]">Delta</span>
          <span
            className={`tabular-nums font-mono font-semibold ${
              diff < 0 ? 'text-[#FF8A84]' : diff > 0 ? 'text-[#73D29C]' : 'text-[#8E908B]'
            }`}
          >
            {diff > 0 ? `+${diff}` : diff} {unit}
          </span>
        </div>
        {(pt.baselinePoQty > 0 || pt.scenarioPoQty > 0) && (
          <>
            <div className="my-1 h-px bg-[#2A2C2A]" />
            {pt.baselinePoQty > 0 && (
              <div className="flex items-center justify-between gap-5 text-[11px] text-[#73D29C]">
                <span>Baseline PO</span>
                <span className="tabular-nums font-mono">+{pt.baselinePoQty}</span>
              </div>
            )}
            {pt.scenarioPoQty > 0 && (
              <div className="flex items-center justify-between gap-5 text-[11px] text-[#EBCB45]">
                <span>Scenario PO</span>
                <span className="tabular-nums font-mono">+{pt.scenarioPoQty}</span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function DeltaPill({ value, suffix = '', invertGood = false }: { value: number; suffix?: string; invertGood?: boolean }) {
  if (value === 0) {
    return (
      <span className="rounded-md border border-[#2E302E] bg-[#141514] px-2 py-0.5 font-mono text-[10.5px] text-[#8E908B]">
        0{suffix}
      </span>
    )
  }
  const isBad = invertGood ? value > 0 : value < 0
  return (
    <span
      className={`tabular-nums rounded-md border px-2 py-0.5 font-mono text-[10.5px] font-semibold ${
        isBad
          ? 'border-[#E5534B]/40 bg-[#E5534B]/12 text-[#FF8A84]'
          : 'border-[#4CAF7A]/35 bg-[#4CAF7A]/12 text-[#73D29C]'
      }`}
    >
      {value > 0 ? `+${value}` : value}
      {suffix}
    </span>
  )
}

export function SimulatorPage() {
  const { isLight } = useTheme()
  const chartColors = {
    grid: isLight ? '#E6DFD1' : '#262826',
    axisStroke: isLight ? '#DDD6C6' : '#2A2C2A',
    tick: isLight ? '#62605A' : '#8E908B',
    cursor: isLight ? '#B5AC96' : '#3E413C',
    baseline: isLight ? '#181818' : '#C8C9C3',
    scenario: isLight ? '#C28A00' : '#EBCB45',
    scenarioFill: isLight ? '#F4C542' : '#EBCB45',
    safety: isLight ? '#B42318' : '#E5534B',
    dotBg: isLight ? '#FFFCF4' : '#101110',
  }
  const [components, setComponents] = useState<InventoryComponent[]>([])
  const [presets, setPresets] = useState<ScenarioPreset[]>([])

  const [demandPct, setDemandPct] = useState<number>(0)
  const [delayDays, setDelayDays] = useState<number>(0)
  const [delayExistingPos, setDelayExistingPos] = useState<boolean>(true)
  const [scopeMode, setScopeMode] = useState<'all' | 'selected'>('all')
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([])
  const [chartSlug, setChartSlug] = useState<string>('brg-6205')
  const [activePresetId, setActivePresetId] = useState<string | null>(null)

  const [result, setResult] = useState<ScenarioResponse | null>(null)
  const [isBootLoading, setIsBootLoading] = useState(true)
  const [isRunning, setIsRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const requestSeqRef = useRef(0)

  const executeSimulation = useCallback(
    async (params: {
      demandPct: number
      delayDays: number
      delayExistingPos: boolean
      scopeMode: 'all' | 'selected'
      selectedSlugs: string[]
      chartSlug?: string
    }) => {
      // Cancel any superseded in-flight simulation and ignore stale responses
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      const currentSeq = ++requestSeqRef.current

      setIsRunning(true)
      setError(null)
      try {
        const res = await runScenarioSimulation(
          {
            demandChangePct: params.demandPct,
            supplierDelayDays: params.delayDays,
            delayExistingPos: params.delayExistingPos,
            componentSlugs:
              params.scopeMode === 'selected' && params.selectedSlugs.length > 0
                ? params.selectedSlugs
                : undefined,
            chartComponentSlug: params.chartSlug,
          },
          controller.signal,
        )
        if (controller.signal.aborted || currentSeq !== requestSeqRef.current) return
        setResult(res)
        if (res.chartComponent) {
          setChartSlug(res.chartComponent.componentSlug)
        }
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted || currentSeq !== requestSeqRef.current) {
          return
        }
        setError(
          err instanceof Error ? err.message : 'Failed to run scenario simulation.',
        )
      } finally {
        if (!controller.signal.aborted && currentSeq === requestSeqRef.current) {
          setIsRunning(false)
        }
      }
    },
    [],
  )

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const boot = async () => {
      setIsBootLoading(true)
      setError(null)
      try {
        const [compList, presetList, initialRun] = await Promise.all([
          fetchComponents(controller.signal),
          fetchScenarioPresets(),
          runScenarioSimulation(
            {
              demandChangePct: 0,
              supplierDelayDays: 0,
              delayExistingPos: true,
              chartComponentSlug: 'brg-6205',
            },
            controller.signal,
          ),
        ])
        if (controller.signal.aborted) return
        setComponents(compList)
        setPresets(presetList)
        setResult(initialRun)
        if (initialRun.chartComponent) {
          setChartSlug(initialRun.chartComponent.componentSlug)
        }
        setSelectedSlugs(compList.slice(0, 3).map((c) => c.slug))
      } catch (err) {
        if (!isAbortError(err) && !controller.signal.aborted) {
          setError(
            err instanceof Error ? err.message : 'Failed to initialize simulator.',
          )
        }
      } finally {
        if (!controller.signal.aborted) setIsBootLoading(false)
      }
    }
    void boot()
    return () => {
      controller.abort()
    }
  }, [])

  const handleApplyPreset = (preset: ScenarioPreset) => {
    setActivePresetId(preset.id)
    setDemandPct(preset.demandChangePct)
    setDelayDays(preset.supplierDelayDays)
    setDelayExistingPos(preset.delayExistingPos)
    void executeSimulation({
      demandPct: preset.demandChangePct,
      delayDays: preset.supplierDelayDays,
      delayExistingPos: preset.delayExistingPos,
      scopeMode,
      selectedSlugs,
      chartSlug,
    })
  }

  const handleReset = () => {
    setActivePresetId(null)
    setDemandPct(0)
    setDelayDays(0)
    setDelayExistingPos(true)
    setScopeMode('all')
    void executeSimulation({
      demandPct: 0,
      delayDays: 0,
      delayExistingPos: true,
      scopeMode: 'all',
      selectedSlugs,
      chartSlug,
    })
  }

  const handleRunClick = () => {
    setActivePresetId(null)
    void executeSimulation({
      demandPct,
      delayDays,
      delayExistingPos,
      scopeMode,
      selectedSlugs,
      chartSlug,
    })
  }

  const toggleSelectedSlug = (slug: string) => {
    setSelectedSlugs((prev) => {
      if (prev.includes(slug)) {
        return prev.length > 1 ? prev.filter((s) => s !== slug) : prev
      }
      return [...prev, slug]
    })
  }

  const handleSelectChartComponent = (slug: string) => {
    setChartSlug(slug)
    void executeSimulation({
      demandPct,
      delayDays,
      delayExistingPos,
      scopeMode,
      selectedSlugs,
      chartSlug: slug,
    })
  }

  const selectedChartCompObj =
    components.find((c) => c.slug === chartSlug) ?? components[0] ?? null

  const chartData =
    result?.chartComponent?.series.map((pt) => ({
      ...pt,
      label: pt.dayOffset === 0 ? 'Today' : formatShortDate(pt.date),
    })) ?? []

  const chartYMax = chartData.length
    ? Math.ceil(
        Math.max(
          ...chartData.flatMap((d) => [d.baselineStock, d.scenarioStock, d.reorderPoint * 1.1]),
        ) * 1.12,
      )
    : 100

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
              <FlaskConical className="h-3.5 w-3.5" />
              What-if Scenario Simulator
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-[-0.02em] text-[#F2F2ED] sm:text-[34px]">
              Disruption &amp; Sensitivity Lab
            </h1>
            <p className="mt-1.5 max-w-2xl text-[14px] text-[#9C9E98]">
              Stress-test demand shifts and supplier delays across forecasting, risk, and reorder
              engines. Simulations run strictly in memory and never modify SQLite inventory or drafts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#4CAF7A]/35 bg-[#4CAF7A]/10 px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#73D29C]">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Read-Only · No DB Writes</span>
            </div>

            <button
              type="button"
              onClick={handleReset}
              disabled={isBootLoading || isRunning}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#343632] bg-[#1B1C1B] px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#F2F2ED] transition hover:border-[#EBCB45]/60 hover:text-[#EBCB45] disabled:opacity-60"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Scenario</span>
            </button>
          </div>
        </header>

        {/* Error Banner */}
        {error && (
          <div
            role="alert"
            className="mt-5 flex items-center gap-2.5 rounded-lg border border-[#E5534B]/40 bg-[#E5534B]/12 px-4 py-3 text-[13px] text-[#FF8A84]"
          >
            <AlertOctagon className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isBootLoading ? (
          <div className="mt-6 space-y-6" aria-busy="true" aria-label="Loading simulator">
            <div className="h-[220px] animate-pulse rounded-xl border border-[#2A2C2A] bg-[#1B1C1B]" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-[132px] animate-pulse rounded-xl border border-[#2A2C2A] bg-[#1B1C1B]"
                />
              ))}
            </div>
          </div>
        ) : result ? (
          <>
            {/* Preset Scenarios */}
            <section aria-label="Preset disruption scenarios" className="mt-6">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#8E908B]">
                  <Zap className="h-3.5 w-3.5 text-[#EBCB45]" />
                  Presets
                </span>
                {presets.map((preset) => {
                  const isActive = activePresetId === preset.id
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyPreset(preset)}
                      disabled={isRunning}
                      title={preset.description}
                      className={`cursor-pointer rounded-lg border px-3.5 py-2 text-[13px] font-medium transition disabled:opacity-60 ${
                        isActive
                          ? 'border-[#EBCB45] bg-[#EBCB45]/15 text-[#EBCB45]'
                          : 'border-[#2E302E] bg-[#1B1C1B] text-[#D8D8D2] hover:border-[#464944] hover:text-[#F2F2ED]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  )
                })}
              </div>
            </section>

            {/* Controls Card */}
            <section
              aria-label="Scenario parameters"
              className="mt-4 rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A2C2A] pb-4">
                <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#EBCB45]">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Scenario Controls</span>
                </div>

                <button
                  type="button"
                  onClick={handleRunClick}
                  disabled={isRunning}
                  className="btn-accent-glow inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#EBCB45] px-4 py-2 text-[13.5px] font-semibold text-[#101110] transition hover:bg-[#F2D65D] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isRunning ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5 fill-current" />
                  )}
                  <span>{isRunning ? 'Simulating...' : 'Run Simulation'}</span>
                </button>
              </div>

              <div className="mt-5 grid gap-6 lg:grid-cols-3">
                {/* Demand Change Slider */}
                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="demand-slider"
                      className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#9C9E98]"
                    >
                      Demand Change
                    </label>
                    <span
                      className={`tabular-nums rounded-md border px-2 py-0.5 font-mono text-[12px] font-semibold ${
                        demandPct > 0
                          ? 'border-[#E5534B]/40 bg-[#E5534B]/12 text-[#FF8A84]'
                          : demandPct < 0
                            ? 'border-[#4CAF7A]/35 bg-[#4CAF7A]/12 text-[#73D29C]'
                            : 'border-[#2E302E] bg-[#141514] text-[#F2F2ED]'
                      }`}
                    >
                      {demandPct > 0 ? `+${demandPct}%` : `${demandPct}%`}
                    </span>
                  </div>
                  <input
                    id="demand-slider"
                    type="range"
                    min={-50}
                    max={100}
                    step={5}
                    value={demandPct}
                    onChange={(e) => {
                      setActivePresetId(null)
                      setDemandPct(Number(e.target.value))
                    }}
                    className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#2A2C2A] accent-[#EBCB45]"
                  />
                  <div className="mt-1.5 flex justify-between font-mono text-[10.5px] text-[#6E706A]">
                    <span>-50%</span>
                    <span>0% (Baseline)</span>
                    <span>+100%</span>
                  </div>
                </div>

                {/* Supplier Delay Slider */}
                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="delay-slider"
                      className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#9C9E98]"
                    >
                      Supplier Lead-Time Delay
                    </label>
                    <span
                      className={`tabular-nums rounded-md border px-2 py-0.5 font-mono text-[12px] font-semibold ${
                        delayDays > 0
                          ? 'border-[#EBCB45]/45 bg-[#EBCB45]/12 text-[#EBCB45]'
                          : 'border-[#2E302E] bg-[#141514] text-[#F2F2ED]'
                      }`}
                    >
                      +{delayDays} days
                    </span>
                  </div>
                  <input
                    id="delay-slider"
                    type="range"
                    min={0}
                    max={14}
                    step={1}
                    value={delayDays}
                    onChange={(e) => {
                      setActivePresetId(null)
                      setDelayDays(Number(e.target.value))
                    }}
                    className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#2A2C2A] accent-[#EBCB45]"
                  />
                  <div className="mt-1.5 flex justify-between font-mono text-[10.5px] text-[#6E706A]">
                    <span>0d (On time)</span>
                    <span>+7d</span>
                    <span>+14d</span>
                  </div>
                </div>

                {/* Scope & Existing PO Delay Policy */}
                <div className="space-y-3">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#9C9E98]">
                      Component Scope
                    </p>
                    <div className="mt-2 inline-flex rounded-lg border border-[#2E302E] bg-[#141514] p-1">
                      <button
                        type="button"
                        onClick={() => setScopeMode('all')}
                        className={`cursor-pointer rounded-md px-3 py-1 font-mono text-[11px] transition ${
                          scopeMode === 'all'
                            ? 'bg-[#EBCB45] font-semibold text-[#101110]'
                            : 'text-[#9C9E98] hover:text-[#F2F2ED]'
                        }`}
                      >
                        All ({components.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setScopeMode('selected')}
                        className={`cursor-pointer rounded-md px-3 py-1 font-mono text-[11px] transition ${
                          scopeMode === 'selected'
                            ? 'bg-[#EBCB45] font-semibold text-[#101110]'
                            : 'text-[#9C9E98] hover:text-[#F2F2ED]'
                        }`}
                      >
                        Selected ({selectedSlugs.length})
                      </button>
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-start gap-2.5 text-[12.5px] text-[#C8C9C3]">
                    <input
                      type="checkbox"
                      checked={delayExistingPos}
                      onChange={(e) => {
                        setActivePresetId(null)
                        setDelayExistingPos(e.target.checked)
                      }}
                      className="mt-0.5 h-4 w-4 cursor-pointer rounded accent-[#EBCB45]"
                    />
                    <span>Shift existing incoming PO arrival dates by the same delay</span>
                  </label>
                </div>
              </div>

              {/* Selected Component Multi-Select Chips */}
              {scopeMode === 'selected' && (
                <div className="mt-5 border-t border-[#242624] pt-4">
                  <p className="mb-2.5 font-mono text-[10.5px] uppercase tracking-[0.1em] text-[#8E908B]">
                    Select components to include in the disruption (others stay at baseline)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {components.map((c) => {
                      const active = selectedSlugs.includes(c.slug)
                      return (
                        <button
                          key={c.slug}
                          type="button"
                          onClick={() => toggleSelectedSlug(c.slug)}
                          className={`cursor-pointer rounded-md border px-2.5 py-1 font-mono text-[11px] transition ${
                            active
                              ? 'border-[#EBCB45]/60 bg-[#EBCB45]/15 text-[#EBCB45]'
                              : 'border-[#2E302E] bg-[#141514] text-[#8E908B] hover:border-[#464944] hover:text-[#F2F2ED]'
                          }`}
                        >
                          {c.sku}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Explicit Delay Policy Disclosure */}
              <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-[#2E302E] bg-[#141514] px-3.5 py-2.5 text-[12.5px] text-[#9C9E98]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#EBCB45]" />
                <span>{result.delayPolicySummary}</span>
              </div>
            </section>

            {/* Baseline vs Scenario KPI Cards */}
            <section
              aria-label="Baseline versus scenario comparison metrics"
              className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              <div className="rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#9C9E98]">
                    Critical Risks
                  </span>
                  <AlertOctagon className="h-4.5 w-4.5 text-[#FF8A84]" />
                </div>
                <div className="mt-3 flex items-baseline gap-2.5">
                  <span className="tabular-nums font-display text-2xl font-bold text-[#8E908B]">
                    {result.baselineSummary.criticalRisks}
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#6E706A]" />
                  <span className="tabular-nums font-display text-3xl font-bold text-[#FF8A84]">
                    {result.scenarioSummary.criticalRisks}
                  </span>
                  <DeltaPill value={result.deltas.criticalDelta} invertGood />
                </div>
                <p className="mt-2 text-[12px] text-[#8E908B]">
                  Unpreventable: {result.baselineSummary.unpreventableShortages} →{' '}
                  {result.scenarioSummary.unpreventableShortages}
                </p>
              </div>

              <div className="rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#9C9E98]">
                    Warning Risks
                  </span>
                  <AlertTriangle className="h-4.5 w-4.5 text-[#EBCB45]" />
                </div>
                <div className="mt-3 flex items-baseline gap-2.5">
                  <span className="tabular-nums font-display text-2xl font-bold text-[#8E908B]">
                    {result.baselineSummary.warningRisks}
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#6E706A]" />
                  <span className="tabular-nums font-display text-3xl font-bold text-[#EBCB45]">
                    {result.scenarioSummary.warningRisks}
                  </span>
                  <DeltaPill value={result.deltas.warningDelta} invertGood />
                </div>
                <p className="mt-2 text-[12px] text-[#8E908B]">
                  Healthy: {result.baselineSummary.healthyCount} →{' '}
                  {result.scenarioSummary.healthyCount}
                </p>
              </div>

              <div className="rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#9C9E98]">
                    Recommended Qty
                  </span>
                  <Package className="h-4.5 w-4.5 text-[#EBCB45]" />
                </div>
                <div className="mt-3 flex flex-wrap items-baseline gap-2">
                  <span className="tabular-nums font-display text-xl font-bold text-[#8E908B]">
                    {result.baselineSummary.totalRecommendedQty.toLocaleString()}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#6E706A]" />
                  <span className="tabular-nums font-display text-2xl font-bold text-[#F2F2ED]">
                    {result.scenarioSummary.totalRecommendedQty.toLocaleString()}
                  </span>
                  <DeltaPill value={result.deltas.qtyDelta} invertGood />
                </div>
                <p className="mt-2 text-[12px] text-[#8E908B]">
                  Across all SKUs (MOQ &amp; pack rounded)
                </p>
              </div>

              <div className="rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#9C9E98]">
                    Est. Reorder Cost
                  </span>
                  <IndianRupee className="h-4.5 w-4.5 text-[#EBCB45]" />
                </div>
                <div className="mt-3 flex flex-col gap-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="tabular-nums font-display text-lg font-bold text-[#8E908B]">
                      {formatInr(result.baselineSummary.totalEstimatedCostInr)}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#6E706A]" />
                    <span className="tabular-nums font-display text-2xl font-bold text-[#EBCB45]">
                      {formatInr(result.scenarioSummary.totalEstimatedCostInr)}
                    </span>
                  </div>
                  <p
                    className={`tabular-nums font-mono text-[11.5px] font-medium ${
                      result.deltas.costDeltaInr > 0
                        ? 'text-[#FF8A84]'
                        : result.deltas.costDeltaInr < 0
                          ? 'text-[#73D29C]'
                          : 'text-[#8E908B]'
                    }`}
                  >
                    Delta: {result.deltas.costDeltaInr > 0 ? '+' : ''}
                    {formatInr(result.deltas.costDeltaInr)}
                  </p>
                </div>
              </div>
            </section>

            {/* Interactive Stock Projection Chart: Baseline vs Scenario */}
            {result.chartComponent && selectedChartCompObj && (
              <section
                aria-label="Baseline versus scenario stock projection chart"
                className="relative mt-6 rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-5 sm:p-6"
              >
                {isRunning && (
                  <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-[#141514]/65 backdrop-blur-[1px]">
                    <span className="inline-flex items-center gap-2 rounded-lg border border-[#2E302E] bg-[#1B1C1B] px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.08em] text-[#9C9E98]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#EBCB45]" />
                      Updating scenario
                    </span>
                  </div>
                )}

                <div className="flex flex-col gap-4 border-b border-[#2A2C2A] pb-5 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#EBCB45]">
                      Stock Balance Comparison (30 Days)
                    </span>
                    <h2 className="mt-1.5 font-display text-xl font-bold text-[#F2F2ED]">
                      {result.chartComponent.componentName}
                    </h2>
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[12px]">
                      <span className="text-[#9C9E98]">
                        Baseline stockout:{' '}
                        <span className="text-[#F2F2ED]">
                          {result.chartComponent.baselineStockoutDate
                            ? `${formatShortDate(result.chartComponent.baselineStockoutDate)} (Day ${result.chartComponent.baselineStockoutDay})`
                            : '> 30d'}
                        </span>
                      </span>
                      <span className="text-[#9C9E98]">
                        Scenario stockout:{' '}
                        <span
                          className={
                            result.chartComponent.scenarioStockoutDate
                              ? 'font-semibold text-[#FF8A84]'
                              : 'font-semibold text-[#73D29C]'
                          }
                        >
                          {result.chartComponent.scenarioStockoutDate
                            ? `${formatShortDate(result.chartComponent.scenarioStockoutDate)} (Day ${result.chartComponent.scenarioStockoutDay})`
                            : '> 30d'}
                        </span>
                      </span>
                    </div>
                  </div>

                  <ComponentSelector
                    components={components}
                    selectedComponent={selectedChartCompObj}
                    onSelect={handleSelectChartComponent}
                    ariaLabel="Select component for scenario projection chart"
                  />
                </div>

                <div className="mt-5 h-[310px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={chartData}
                      margin={{ top: 14, right: 28, left: -12, bottom: 4 }}
                    >
                      <defs>
                        <linearGradient id="scenarioAreaFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={chartColors.scenarioFill} stopOpacity={isLight ? 0.28 : 0.2} />
                          <stop offset="95%" stopColor={chartColors.scenarioFill} stopOpacity={0.02} />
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
                        minTickGap={28}
                      />
                      <YAxis
                        stroke={chartColors.tick}
                        domain={[0, chartYMax]}
                        tick={{ fill: chartColors.tick, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip
                        content={<SimChartTooltip unit={result.chartComponent.unit} />}
                        cursor={{ stroke: chartColors.cursor, strokeDasharray: '3 3' }}
                      />
                      <ReferenceLine
                        y={result.chartComponent.safetyStock}
                        stroke={chartColors.safety}
                        strokeOpacity={0.75}
                        strokeDasharray="3 4"
                      />
                      <ReferenceLine
                        y={result.chartComponent.reorderPoint}
                        stroke={chartColors.scenario}
                        strokeOpacity={isLight ? 0.68 : 0.45}
                        strokeDasharray="5 5"
                      />
                      <Line
                        type="monotone"
                        dataKey="baselineStock"
                        stroke={chartColors.baseline}
                        strokeWidth={2}
                        strokeDasharray="5 4"
                        dot={false}
                        activeDot={{ r: 4, fill: chartColors.baseline, stroke: chartColors.dotBg, strokeWidth: 2 }}
                      />
                      <Area
                        type="monotone"
                        dataKey="scenarioStock"
                        stroke={chartColors.scenario}
                        strokeWidth={2.5}
                        fill="url(#scenarioAreaFill)"
                        dot={false}
                        activeDot={{ r: 4.5, fill: chartColors.scenario, stroke: chartColors.dotBg, strokeWidth: 2 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#2A2C2A] pt-4 text-[12px] text-[#9C9E98]">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-0 w-4 border-t-2 border-dashed border-[#C8C9C3]" />
                    Baseline Balance
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="h-0.5 w-4 rounded-full bg-[#EBCB45]" />
                    Scenario Balance
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="h-0 w-4 border-t border-dashed border-[#EBCB45]/60" />
                    Reorder Point ({result.chartComponent.reorderPoint})
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <span className="h-0 w-4 border-t border-dashed border-[#E5534B]/80" />
                    Safety Stock ({result.chartComponent.safetyStock})
                  </span>
                </div>
              </section>
            )}

            {/* Baseline vs Scenario Comparison Table */}
            <section
              aria-label="Baseline versus scenario component comparison"
              className="mt-6 overflow-hidden rounded-xl border border-[#2A2C2A] bg-[#1B1C1B]"
            >
              <div className="border-b border-[#2A2C2A] p-5 sm:p-6">
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#EBCB45]">
                  Component Impact Matrix
                </span>
                <h2 className="mt-1.5 font-display text-xl font-bold text-[#F2F2ED]">
                  Baseline vs. Scenario Comparison
                </h2>
                <p className="mt-1 text-[13px] text-[#8E908B]">
                  Click any component row to compare its 30-day stock balance curves above.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#2A2C2A] bg-[#161716] font-mono text-[11px] uppercase tracking-[0.08em] text-[#8E908B]">
                      <th className="px-5 py-3.5 font-medium">Component</th>
                      <th className="px-4 py-3.5 font-medium">Risk (Base → Scen)</th>
                      <th className="px-4 py-3.5 font-medium">Stockout Date</th>
                      <th className="px-4 py-3.5 font-medium">Order Deadline</th>
                      <th className="px-4 py-3.5 font-medium text-right">Rec. Qty</th>
                      <th className="px-5 py-3.5 font-medium text-right">Est. Cost (INR)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#242624]">
                    {result.comparisons.map((row) => {
                      const isActive = row.componentSlug === chartSlug
                      return (
                        <tr
                          key={row.componentSlug}
                          onClick={() => handleSelectChartComponent(row.componentSlug)}
                          className={`group cursor-pointer transition-colors ${
                            isActive ? 'bg-[#222420]' : 'hover:bg-[#1F211F]'
                          }`}
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-[13.5px] font-semibold text-[#F2F2ED] transition-colors group-hover:text-[#EBCB45]">
                                {row.componentName}
                              </p>
                              {row.impactChanged && (
                                <span className="rounded bg-[#EBCB45]/15 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#EBCB45]">
                                  Impacted
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 font-mono text-[11px] text-[#8E908B]">
                              {row.sku} · Lead {row.baselineLeadTimeDays}d →{' '}
                              {row.scenarioLeadTimeDays}d
                            </p>
                          </td>

                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-1.5">
                              <StatusBadge status={row.baselineSeverity} />
                              <ArrowRight className="h-3 w-3 text-[#6E706A]" />
                              <StatusBadge status={row.scenarioSeverity} />
                            </div>
                          </td>

                          <td className="px-4 py-3.5 font-mono text-[12px]">
                            <span className="text-[#8E908B]">
                              {row.baselineStockoutDate
                                ? formatShortDate(row.baselineStockoutDate)
                                : '>30d'}
                            </span>
                            <span className="mx-1.5 text-[#6E706A]">→</span>
                            <span
                              className={
                                row.scenarioStockoutDate
                                  ? 'font-semibold text-[#FF8A84]'
                                  : 'text-[#73D29C]'
                              }
                            >
                              {row.scenarioStockoutDate
                                ? formatShortDate(row.scenarioStockoutDate)
                                : '>30d'}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 font-mono text-[12px]">
                            <span className="text-[#8E908B]">{row.baselineOrderByDate}</span>
                            <span className="mx-1.5 text-[#6E706A]">→</span>
                            <span
                              className={
                                row.scenarioSeverity === 'critical'
                                  ? 'font-semibold text-[#FF8A84]'
                                  : row.scenarioSeverity === 'warning'
                                    ? 'text-[#EBCB45]'
                                    : 'text-[#73D29C]'
                              }
                            >
                              {row.scenarioOrderByDate}
                            </span>
                          </td>

                          <td className="tabular-nums px-4 py-3.5 text-right font-mono text-[12.5px]">
                            <span className="text-[#8E908B]">{row.baselineRecommendedQty}</span>
                            <span className="mx-1.5 text-[#6E706A]">→</span>
                            <span className="font-semibold text-[#F2F2ED]">
                              {row.scenarioRecommendedQty}
                            </span>
                            {row.qtyDelta !== 0 && (
                              <span
                                className={`ml-1.5 text-[11px] ${
                                  row.qtyDelta > 0 ? 'text-[#FF8A84]' : 'text-[#73D29C]'
                                }`}
                              >
                                ({row.qtyDelta > 0 ? `+${row.qtyDelta}` : row.qtyDelta})
                              </span>
                            )}
                          </td>

                          <td className="tabular-nums px-5 py-3.5 text-right font-mono text-[12.5px]">
                            <span className="text-[#8E908B]">
                              {formatInr(row.baselineEstimatedCostInr)}
                            </span>
                            <span className="mx-1.5 text-[#6E706A]">→</span>
                            <span className="font-semibold text-[#EBCB45]">
                              {formatInr(row.scenarioEstimatedCostInr)}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : null}
      </div>
    </div>
  )
}
