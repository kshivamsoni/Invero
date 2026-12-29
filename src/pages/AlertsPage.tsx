import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Clock,
  Info,
  RefreshCw,
  Search,
  ShieldAlert,
  Truck,
} from 'lucide-react'
import { fetchAlerts } from '../services/api'
import {
  formatShortDate,
  type AlertsResponse,
  type RiskStatus,
} from '../types/inventory'
import { KpiCard } from '../components/KpiCard'
import { StatusBadge } from '../components/StatusBadge'

interface AlertsPageProps {
  onViewProjection: (componentSlug: string) => void
  onCriticalCountChange?: (criticalCount: number) => void
}

type SeverityFilter = 'all' | RiskStatus

export function AlertsPage({
  onViewProjection,
  onCriticalCountChange,
}: AlertsPageProps) {
  const [data, setData] = useState<AlertsResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [unpreventableOnly, setUnpreventableOnly] = useState(false)

  const loadAlerts = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const response = await fetchAlerts({ horizon: 30 })
      setData(response)
      onCriticalCountChange?.(response.criticalCount)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load risk alerts from the backend.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [onCriticalCountChange])

  useEffect(() => {
    void loadAlerts()
  }, [loadAlerts])

  const filteredAlerts = useMemo(() => {
    if (!data) return []
    const term = searchQuery.trim().toLowerCase()
    return data.alerts.filter((alert) => {
      if (severityFilter !== 'all' && alert.severity !== severityFilter) return false
      if (unpreventableOnly && alert.standardDeliveryInTime) return false
      if (!term) return true
      return (
        alert.componentName.toLowerCase().includes(term) ||
        alert.sku.toLowerCase().includes(term) ||
        alert.supplierName.toLowerCase().includes(term) ||
        alert.category.toLowerCase().includes(term)
      )
    })
  }, [data, severityFilter, searchQuery, unpreventableOnly])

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
              <BellRing className="h-3.5 w-3.5" />
              Lead-Time Early Warnings
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-[-0.02em] text-[#F2F2ED] sm:text-[34px]">
              Risk & Alerts Center
            </h1>
            <p className="mt-1.5 max-w-2xl text-[14px] text-[#9C9E98]">
              30-day daily balance simulation accounting for forecast demand, incoming PO arrival
              dates, safety stock, supplier lead time, and operational criticality.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#2E302E] bg-[#1B1C1B] px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#9C9E98]">
              <ShieldAlert className="h-3.5 w-3.5 text-[#EBCB45]" />
              <span>
                {data ? `${data.horizon}d Risk Engine` : 'Connecting...'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void loadAlerts()}
              disabled={isLoading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#2E302E] bg-[#1B1C1B] px-3 py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#C8C9C3] transition hover:border-[#464944] hover:text-[#F2F2ED] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin text-[#EBCB45]' : ''}`}
              />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        <div className="mt-6">
          {isLoading ? (
            <div className="space-y-6" aria-busy="true" aria-label="Loading risk alerts">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-[132px] animate-pulse rounded-xl border border-[#2A2C2A] bg-[#1B1C1B]"
                  />
                ))}
              </div>
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-[168px] animate-pulse rounded-xl border border-[#2A2C2A] bg-[#1B1C1B]"
                  />
                ))}
              </div>
            </div>
          ) : error ? (
            <section
              role="alert"
              className="rounded-xl border border-[#E5534B]/40 bg-[#1B1C1B] p-6 sm:p-8"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3">
                  <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-[#FF8A84]" />
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#F2F2ED]">
                      Could not load early warning alerts
                    </h2>
                    <p className="mt-1 text-[13.5px] text-[#9C9E98]">{error}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void loadAlerts()}
                  className="btn-accent-glow inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-[#EBCB45] px-4 py-2 text-[13.5px] font-semibold text-[#101110]"
                >
                  <RefreshCw className="h-4 w-4" />
                  <span>Retry</span>
                </button>
              </div>
            </section>
          ) : data ? (
            <>
              {/* Risk Summary KPI Cards */}
              <section
                aria-label="Risk summary"
                className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
              >
                <KpiCard
                  label="Critical Risks"
                  value={data.criticalCount}
                  helper="Immediate replenishment required"
                  icon={AlertOctagon}
                  tone="critical"
                  active={severityFilter === 'critical'}
                  onClick={() =>
                    setSeverityFilter((prev) => (prev === 'critical' ? 'all' : 'critical'))
                  }
                />
                <KpiCard
                  label="Warning Alerts"
                  value={data.warningCount}
                  helper="Approaching latest safe order date"
                  icon={AlertTriangle}
                  tone="warning"
                  active={severityFilter === 'warning'}
                  onClick={() =>
                    setSeverityFilter((prev) => (prev === 'warning' ? 'all' : 'warning'))
                  }
                />
                <KpiCard
                  label="Unpreventable"
                  value={data.unpreventableShortagesCount}
                  helper="Stockout precedes standard lead time"
                  icon={ShieldAlert}
                  tone="critical"
                  active={unpreventableOnly}
                  onClick={() => setUnpreventableOnly((prev) => !prev)}
                />
                <KpiCard
                  label="Healthy Coverage"
                  value={data.healthyCount}
                  helper="Covered past warning buffers"
                  icon={CheckCircle2}
                  tone="healthy"
                  active={severityFilter === 'healthy'}
                  onClick={() =>
                    setSeverityFilter((prev) => (prev === 'healthy' ? 'all' : 'healthy'))
                  }
                />
              </section>

              {/* Search & Severity Filter Bar */}
              <section
                aria-label="Filter alerts"
                className="mt-6 flex flex-col gap-3 rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="relative flex-1 lg:max-w-md">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E706A]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search component, SKU, category, or supplier..."
                    aria-label="Search alerts"
                    className="w-full rounded-lg border border-[#323431] bg-[#141514] py-2 pl-9 pr-3 text-[13.5px] text-[#F2F2ED] placeholder-[#6E706A] transition focus:border-[#EBCB45]/70 focus:outline-none focus:ring-2 focus:ring-[#EBCB45]/20"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: 'all', label: `All (${data.totalComponents})` },
                      { id: 'critical', label: `Critical (${data.criticalCount})` },
                      { id: 'warning', label: `Warning (${data.warningCount})` },
                      { id: 'healthy', label: `Healthy (${data.healthyCount})` },
                    ] as const
                  ).map((tab) => {
                    const active = severityFilter === tab.id
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSeverityFilter(tab.id)}
                        className={`cursor-pointer rounded-lg px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.06em] transition ${
                          active
                            ? 'bg-[#EBCB45] font-semibold text-[#101110]'
                            : 'border border-[#2E302E] bg-[#141514] text-[#9C9E98] hover:border-[#464944] hover:text-[#F2F2ED]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    )
                  })}

                  <button
                    type="button"
                    onClick={() => setUnpreventableOnly((prev) => !prev)}
                    aria-pressed={unpreventableOnly}
                    className={`cursor-pointer rounded-lg border px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.06em] transition ${
                      unpreventableOnly
                        ? 'border-[#E5534B]/60 bg-[#E5534B]/18 text-[#FF8A84]'
                        : 'border-[#2E302E] bg-[#141514] text-[#9C9E98] hover:border-[#464944] hover:text-[#F2F2ED]'
                    }`}
                  >
                    Unpreventable Only
                  </button>
                </div>
              </section>

              {/* Prioritized Alert List */}
              <div
                aria-live="polite"
                className="mt-5 flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.1em] text-[#8E908B]"
              >
                <span>
                  Showing {filteredAlerts.length} of {data.totalComponents} components
                </span>
                {(severityFilter !== 'all' || searchQuery || unpreventableOnly) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSeverityFilter('all')
                      setSearchQuery('')
                      setUnpreventableOnly(false)
                    }}
                    className="cursor-pointer text-[#EBCB45] transition hover:text-[#F2D65D]"
                  >
                    Reset filters
                  </button>
                )}
              </div>
              <section aria-label="Prioritized alert list" className="mt-3 space-y-4">
                {filteredAlerts.length === 0 ? (
                  <div className="rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-8 text-center">
                    <p className="font-display text-lg font-bold text-[#F2F2ED]">
                      No matching alerts
                    </p>
                    <p className="mt-1 text-[13.5px] text-[#8E908B]">
                      Adjust your search query or severity filters to view more components.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSeverityFilter('all')
                        setSearchQuery('')
                        setUnpreventableOnly(false)
                      }}
                      className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#343632] bg-[#141514] px-4 py-2 text-[13px] font-medium text-[#EBCB45] transition hover:border-[#EBCB45]/60 hover:bg-[#222420]"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  filteredAlerts.map((alert) => {
                    const daysOrderText =
                      alert.daysRemainingToOrder === null
                        ? `> ${alert.horizon}d`
                        : alert.daysRemainingToOrder < 0
                          ? `Overdue ${Math.abs(alert.daysRemainingToOrder)}d`
                          : alert.daysRemainingToOrder === 0
                            ? 'Today'
                            : `${alert.daysRemainingToOrder}d`

                    return (
                      <article
                        key={alert.id}
                        className={`rounded-xl border bg-[#1B1C1B] p-5 transition-colors hover:border-[#3B3E39] sm:p-6 ${
                          !alert.standardDeliveryInTime
                            ? 'border-[#E5534B]/45'
                            : alert.severity === 'critical'
                              ? 'border-[#E5534B]/30'
                              : alert.severity === 'warning'
                                ? 'border-[#EBCB45]/25'
                                : 'border-[#2A2C2A]'
                        }`}
                      >
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <StatusBadge status={alert.severity} />
                              <span className="rounded-md border border-[#2E302E] bg-[#141514] px-2 py-0.5 font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#9C9E98]">
                                {alert.operationalCriticality} criticality
                              </span>
                              {!alert.standardDeliveryInTime && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-[#E5534B]/45 bg-[#E5534B]/14 px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[#FF8A84]">
                                  <ShieldAlert className="h-3 w-3" />
                                  Cannot Prevent w/ Std. Lead Time
                                </span>
                              )}
                              {alert.delayedPoAfterShortage && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-[#EBCB45]/45 bg-[#EBCB45]/12 px-2 py-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[#EBCB45]">
                                  <Truck className="h-3 w-3" />
                                  Delayed PO After Shortage
                                </span>
                              )}
                            </div>

                            <h2 className="mt-2.5 font-display text-lg font-bold text-[#F2F2ED] sm:text-xl">
                              {alert.componentName}
                            </h2>
                            <p className="mt-0.5 font-mono text-[11.5px] text-[#8E908B]">
                              {alert.sku} · {alert.category} · {alert.supplierName} ·{' '}
                              {alert.plantZone}
                            </p>

                            <p className="mt-3 max-w-4xl text-[13.5px] leading-relaxed text-[#C8C9C3]">
                              {alert.explanation}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => onViewProjection(alert.componentSlug)}
                            className={`inline-flex shrink-0 cursor-pointer items-center gap-2 self-start rounded-lg px-4 py-2 text-[13px] font-semibold transition ${
                              alert.severity === 'critical'
                                ? 'btn-accent-glow bg-[#EBCB45] text-[#101110] hover:bg-[#F2D65D]'
                                : 'border border-[#343632] bg-[#141514] text-[#F2F2ED] hover:border-[#EBCB45]/60 hover:text-[#EBCB45]'
                            }`}
                          >
                            <span>View Projection</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {/* Metric Strip */}
                        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#242624] pt-4 sm:grid-cols-3 lg:grid-cols-5">
                          <div className="rounded-lg border border-[#242624] bg-[#141514] px-3 py-2.5">
                            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#8E908B]">
                              Projected Stockout
                            </p>
                            <p
                              className={`tabular-nums mt-1 font-mono text-[13px] font-semibold ${
                                alert.projectedStockoutDate ? 'text-[#FF8A84]' : 'text-[#73D29C]'
                              }`}
                            >
                              {alert.projectedStockoutDate
                                ? `${formatShortDate(alert.projectedStockoutDate)} (Day ${alert.projectedStockoutDay})`
                                : `> ${alert.horizon}d`}
                            </p>
                          </div>

                          <div className="rounded-lg border border-[#242624] bg-[#141514] px-3 py-2.5">
                            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#8E908B]">
                              Safety Breach
                            </p>
                            <p className="tabular-nums mt-1 font-mono text-[13px] font-semibold text-[#F2F2ED]">
                              {alert.safetyBreachDate
                                ? alert.safetyBreachDay === 0
                                  ? 'Now (Day 0)'
                                  : formatShortDate(alert.safetyBreachDate)
                                : `> ${alert.horizon}d`}
                            </p>
                          </div>

                          <div className="rounded-lg border border-[#242624] bg-[#141514] px-3 py-2.5">
                            <p className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[#8E908B]">
                              <Truck className="h-3 w-3" />
                              Lead Time
                            </p>
                            <p className="tabular-nums mt-1 font-mono text-[13px] font-semibold text-[#F2F2ED]">
                              {alert.leadTimeDays} days
                            </p>
                          </div>

                          <div className="rounded-lg border border-[#242624] bg-[#141514] px-3 py-2.5">
                            <p className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[#8E908B]">
                              <CalendarClock className="h-3 w-3" />
                              Order Deadline
                            </p>
                            <p
                              className={`tabular-nums mt-1 font-mono text-[13px] font-semibold ${
                                alert.severity === 'critical'
                                  ? 'text-[#FF8A84]'
                                  : alert.severity === 'warning'
                                    ? 'text-[#EBCB45]'
                                    : 'text-[#73D29C]'
                              }`}
                            >
                              {alert.orderByDate}
                            </p>
                            {alert.recommendedAction === 'Order now' && (
                              <p className="mt-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#EBCB45]">
                                Action: Order now
                              </p>
                            )}
                          </div>

                          <div className="rounded-lg border border-[#242624] bg-[#141514] px-3 py-2.5">
                            <p className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[#8E908B]">
                              <Clock className="h-3 w-3" />
                              Days to Order
                            </p>
                            <p
                              className={`tabular-nums mt-1 font-mono text-[13px] font-semibold ${
                                alert.daysRemainingToOrder !== null &&
                                alert.daysRemainingToOrder <= 1
                                  ? 'text-[#FF8A84]'
                                  : alert.severity === 'warning'
                                    ? 'text-[#EBCB45]'
                                    : 'text-[#73D29C]'
                              }`}
                            >
                              {daysOrderText}
                            </p>
                          </div>
                        </div>

                        {/* Incoming PO pills (if any) */}
                        {alert.incomingOrders.length > 0 && (
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            {alert.incomingOrders.map((po) => (
                              <span
                                key={po.poNumber}
                                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] ${
                                  po.arrivesAfterStockout
                                    ? 'border-[#E5534B]/40 bg-[#E5534B]/10 text-[#FF8A84]'
                                    : 'border-[#4CAF7A]/35 bg-[#4CAF7A]/10 text-[#73D29C]'
                                }`}
                              >
                                <Truck className="h-3 w-3" />
                                <span>
                                  {po.poNumber}: +{po.quantityOrdered} {alert.unit} arriving{' '}
                                  {formatShortDate(po.expectedArrivalDate)}
                                  {po.arrivesAfterStockout ? ' (after shortage)' : ''}
                                </span>
                              </span>
                            ))}
                          </div>
                        )}
                      </article>
                    )
                  })
                )}
              </section>

              {/* Documented Risk Threshold Rules */}
              <section
                aria-label="Risk classification rules"
                className="mt-8 rounded-xl border border-[#2A2C2A] bg-[#161716] p-5 sm:p-6"
              >
                <div className="flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#EBCB45]">
                  <Info className="h-3.5 w-3.5" />
                  <span>Documented Risk Classification Thresholds</span>
                </div>
                <div className="mt-4 grid gap-4 md:grid-cols-3">
                  {data.thresholds.rules.map((rule) => (
                    <div
                      key={rule.level}
                      className="rounded-lg border border-[#2A2C2A] bg-[#1B1C1B] p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge status={rule.level} />
                      </div>
                      <h3 className="mt-2.5 font-display text-[15px] font-bold text-[#F2F2ED]">
                        {rule.title}
                      </h3>
                      <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#9C9E98]">
                        {rule.condition}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
