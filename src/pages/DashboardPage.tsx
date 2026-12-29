import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertOctagon,
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Database,
  RefreshCw,
} from 'lucide-react'
import {
  fetchComponentForecast,
  fetchComponents,
  fetchInventorySummary,
  fetchPurchaseOrders,
  isAbortError,
} from '../services/api'
import type {
  ComponentForecast,
  InventoryComponent,
  InventorySummary,
  PurchaseOrder,
  RiskStatus,
} from '../types/inventory'
import { KpiCard } from '../components/KpiCard'
import { StockDepletionChart } from '../components/StockDepletionChart'
import { PriorityAlertsPanel } from '../components/PriorityAlertsPanel'
import { ReorderTable } from '../components/ReorderTable'
import { IncomingOrdersPanel } from '../components/IncomingOrdersPanel'

interface DashboardPageProps {
  initialComponentSlug?: string
  onSummaryChange?: (criticalCount: number) => void
  onOpenForecast?: (componentSlug: string) => void
  onOpenAlerts?: () => void
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading inventory dashboard">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="h-[138px] animate-pulse rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-5"
          >
            <div className="h-3 w-28 rounded bg-[#2A2C2A]" />
            <div className="mt-4 h-9 w-16 rounded bg-[#2A2C2A]" />
            <div className="mt-5 h-3 w-40 rounded bg-[#242624]" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="h-[520px] animate-pulse rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] xl:col-span-8" />
        <div className="h-[520px] animate-pulse rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] xl:col-span-4" />
      </div>

      <div className="h-[280px] animate-pulse rounded-xl border border-[#2A2C2A] bg-[#1B1C1B]" />
    </div>
  )
}

export function DashboardPage({
  initialComponentSlug,
  onSummaryChange,
  onOpenForecast,
  onOpenAlerts,
}: DashboardPageProps) {
  const [summary, setSummary] = useState<InventorySummary | null>(null)
  const [components, setComponents] = useState<InventoryComponent[]>([])
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([])
  const [selectedSlug, setSelectedSlug] = useState<string>(initialComponentSlug ?? '')

  const [forecast, setForecast] = useState<ComponentForecast | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isLoadingHistory, setIsLoadingHistory] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)

  const chartWrapperRef = useRef<HTMLDivElement>(null)

  const loadDashboard = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const [summaryData, componentList, poList] = await Promise.all([
        fetchInventorySummary(),
        fetchComponents(),
        fetchPurchaseOrders(),
      ])
      setSummary(summaryData)
      setComponents(componentList)
      setPurchaseOrders(poList)
      onSummaryChange?.(summaryData.criticalRisks)

      setSelectedSlug((prev) => {
        if (initialComponentSlug && componentList.some((c) => c.slug === initialComponentSlug)) {
          return initialComponentSlug
        }
        if (prev && componentList.some((c) => c.slug === prev)) return prev
        return summaryData.alerts[0]?.componentSlug ?? componentList[0]?.slug ?? ''
      })
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to reach the Inventoro API backend.'
      setError(message)
    } finally {
      setIsLoading(false)
    }
  }, [initialComponentSlug, onSummaryChange])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  useEffect(() => {
    if (!selectedSlug) return
    const controller = new AbortController()

    const loadForecast = async () => {
      setIsLoadingHistory(true)
      setHistoryError(null)
      try {
        // Single request returns both historical series and PO-adjusted projection
        const forecastData = await fetchComponentForecast(
          selectedSlug,
          14,
          controller.signal,
        )
        if (!controller.signal.aborted) {
          setForecast(forecastData)
        }
      } catch (err) {
        if (!isAbortError(err) && !controller.signal.aborted) {
          setHistoryError(
            err instanceof Error ? err.message : 'Failed to fetch forecast projection.',
          )
          setForecast(null)
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingHistory(false)
        }
      }
    }

    void loadForecast()
    return () => {
      controller.abort()
    }
  }, [selectedSlug])

  const selectedComponent =
    components.find((c) => c.slug === selectedSlug) ?? components[0] ?? null

  const handleSelectComponent = (componentSlug: string, scrollToChart = false) => {
    setSelectedSlug(componentSlug)
    if (scrollToChart) {
      chartWrapperRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      })
    }
  }

  const handleKpiJump = (status: RiskStatus | 'all') => {
    const match =
      status === 'all'
        ? components[0]
        : components.find((c) => c.status === status)
    if (match) {
      handleSelectComponent(match.slug, true)
    }
  }

  const snapshotLabel = summary
    ? new Date(`${summary.snapshotDate}T00:00:00`).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Connecting...'

  return (
    <div className="relative min-h-[calc(100vh-8rem)] bg-[#101110]">
      {/* Subtle background grid across top of dashboard */}
      <div
        className="industrial-grid-dense pointer-events-none absolute inset-x-0 top-0 h-[340px] opacity-80"
        style={{
          maskImage: 'linear-gradient(to bottom, black 0%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 0%, transparent 100%)',
        }}
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        {/* Page Header */}
        <header className="flex flex-col gap-4 border-b border-[#2A2C2A] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-[#EBCB45]">
              Operations Overview
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-[-0.02em] text-[#F2F2ED] sm:text-[34px]">
              Inventory Intelligence Dashboard
            </h1>
            <p className="mt-1.5 text-[14px] text-[#9C9E98]">
              Monitoring bearings, bolts, seals, drive belts, and filters across plant zones.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
            <div className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[#2E302E] bg-[#1B1C1B] px-3.5 py-2 text-[12px] text-[#9C9E98]">
              <Database className="h-3.5 w-3.5 shrink-0 text-[#EBCB45]" />
              <span className="font-mono text-[11px] uppercase tracking-[0.06em]">
                Snapshot: {snapshotLabel} · SQLite API
              </span>
            </div>

            <button
              type="button"
              onClick={() => void loadDashboard()}
              disabled={isLoading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#2E302E] bg-[#1B1C1B] px-3 py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#C8C9C3] transition hover:border-[#464944] hover:text-[#F2F2ED] disabled:cursor-not-allowed disabled:opacity-60"
              aria-label="Refresh inventory data from API"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin text-[#EBCB45]' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        <div className="mt-6">
          {isLoading ? (
            <DashboardSkeleton />
          ) : error ? (
            <section
              role="alert"
              className="rounded-xl border border-[#E5534B]/40 bg-[#1B1C1B] p-6 sm:p-8"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E5534B]/35 bg-[#E5534B]/12 text-[#FF8A84]">
                    <AlertOctagon className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#F2F2ED]">
                      Could not load inventory data from the backend
                    </h2>
                    <p className="mt-1 text-[13.5px] leading-relaxed text-[#9C9E98]">
                      {error}. Ensure the FastAPI server is running on{' '}
                      <code className="rounded bg-[#141514] px-1.5 py-0.5 font-mono text-[12px] text-[#EBCB45]">
                        http://127.0.0.1:8000
                      </code>{' '}
                      and try again.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void loadDashboard()}
                  className="btn-accent-glow inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-[#EBCB45] px-4 py-2 text-[13.5px] font-semibold text-[#101110] transition hover:bg-[#F2D65D]"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>Retry</span>
                </button>
              </div>
            </section>
          ) : summary && selectedComponent ? (
            <>
              {/* KPI Summary Grid */}
              <section
                aria-label="Inventory health summary"
                className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
              >
                <KpiCard
                  label="Total Components"
                  value={summary.totalComponents}
                  helper="Active SKUs tracked in SQLite"
                  icon={Boxes}
                  tone="neutral"
                  onClick={() => handleKpiJump('all')}
                />
                <KpiCard
                  label="Critical Risks"
                  value={summary.criticalRisks}
                  helper="Overdue, safety breach, or stockout"
                  icon={AlertOctagon}
                  tone="critical"
                  active={selectedComponent.status === 'critical'}
                  onClick={() => handleKpiJump('critical')}
                />
                <KpiCard
                  label="Upcoming Warnings"
                  value={summary.upcomingWarnings}
                  helper="Approaching order deadline or ROP"
                  icon={AlertTriangle}
                  tone="warning"
                  active={selectedComponent.status === 'warning'}
                  onClick={() => handleKpiJump('warning')}
                />
                <KpiCard
                  label="Healthy Stock"
                  value={summary.healthyStock}
                  helper="Covered beyond planning window"
                  icon={CheckCircle2}
                  tone="healthy"
                  active={selectedComponent.status === 'healthy'}
                  onClick={() => handleKpiJump('healthy')}
                />
              </section>

              {/* Main Chart + Priority Alerts */}
              <div
                ref={chartWrapperRef}
                className="mt-6 grid scroll-mt-20 grid-cols-1 gap-6 xl:grid-cols-12"
              >
                <div className="xl:col-span-8">
                  <StockDepletionChart
                    components={components}
                    selectedComponent={selectedComponent}
                    consumptionRecords={[]}
                    forecast={forecast}
                    snapshotDate={summary.snapshotDate}
                    safetyBreachDate={
                      summary.alerts.find((a) => a.componentSlug === selectedComponent.slug)
                        ?.safetyBreachDate ?? null
                    }
                    isLoadingHistory={isLoadingHistory}
                    historyError={historyError}
                    onSelectComponent={(slug) => handleSelectComponent(slug, false)}
                    onOpenForecastPage={onOpenForecast}
                  />
                </div>

                <div className="xl:col-span-4">
                  <PriorityAlertsPanel
                    alerts={summary.alerts}
                    selectedComponentId={selectedComponent.slug}
                    onSelectComponent={(slug) => handleSelectComponent(slug, true)}
                    onOpenAlertsPage={onOpenAlerts}
                  />
                </div>
              </div>

              {/* Recommended Reorder Table */}
              <div className="mt-6">
                <ReorderTable
                  recommendations={summary.reorderRecommendations}
                  selectedComponentId={selectedComponent.slug}
                  onSelectComponent={(slug) => handleSelectComponent(slug, true)}
                />
              </div>

              {/* Incoming Purchase Orders */}
              <div className="mt-6">
                <IncomingOrdersPanel
                  orders={purchaseOrders}
                  selectedComponentSlug={selectedComponent.slug}
                  onSelectComponent={(slug) => handleSelectComponent(slug, true)}
                />
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-8 text-center text-[14px] text-[#9C9E98]">
              No inventory components found in the database yet.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
