import { useState } from 'react'
import { AlertTriangle, ArrowRight, CalendarClock, ShieldAlert, Truck } from 'lucide-react'
import type { AlertItem } from '../types/inventory'
import { StatusBadge } from './StatusBadge'

interface PriorityAlertsPanelProps {
  alerts: AlertItem[]
  selectedComponentId: string
  onSelectComponent: (componentId: string) => void
  onOpenAlertsPage?: () => void
}

type AlertFilter = 'all' | 'critical' | 'warning'

export function PriorityAlertsPanel({
  alerts,
  selectedComponentId,
  onSelectComponent,
  onOpenAlertsPage,
}: PriorityAlertsPanelProps) {
  const [filter, setFilter] = useState<AlertFilter>('all')

  const filteredAlerts =
    filter === 'all' ? alerts : alerts.filter((alert) => alert.severity === filter)

  const counts = {
    all: alerts.length,
    critical: alerts.filter((a) => a.severity === 'critical').length,
    warning: alerts.filter((a) => a.severity === 'warning').length,
  }

  return (
    <section
      aria-label="Priority alerts"
      className="flex h-full flex-col rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#2A2C2A] pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#FF8A84]">
            <AlertTriangle className="h-3.5 w-3.5" />
            Priority Alerts
          </span>
          <h2 className="mt-1.5 font-display text-lg font-bold tracking-[-0.01em] text-[#F2F2ED]">
            Order Deadlines & Lead Times
          </h2>
        </div>
        <span className="rounded-md border border-[#2E302E] bg-[#141514] px-2.5 py-1 font-mono text-[11px] text-[#9C9E98]">
          {filteredAlerts.length} active
        </span>
      </div>

      {/* Filter pills */}
      <div className="mt-4 flex items-center gap-1.5">
        {(['all', 'critical', 'warning'] as const).map((tab) => {
          const isActive = filter === tab
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`cursor-pointer rounded-md px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.06em] transition ${
                isActive
                  ? 'bg-[#252725] text-[#F2F2ED] ring-1 ring-inset ring-[#3D403B]'
                  : 'text-[#8E908B] hover:bg-[#161716] hover:text-[#D8D8D2]'
              }`}
            >
              {tab} ({counts[tab]})
            </button>
          )
        })}
      </div>

      {/* Scrollable alert list */}
      <div className="mt-4 flex max-h-[420px] flex-1 flex-col gap-3 overflow-y-auto pr-1">
        {filteredAlerts.map((alert) => {
          const isSelected = alert.componentSlug === selectedComponentId
          return (
            <button
              key={alert.id}
              type="button"
              onClick={() => onSelectComponent(alert.componentSlug)}
              className={`group w-full cursor-pointer rounded-lg border p-3.5 text-left transition-all duration-150 ${
                isSelected
                  ? 'border-[#EBCB45]/60 bg-[#212320]'
                  : 'border-[#2A2C2A] bg-[#141514] hover:border-[#3A3D38] hover:bg-[#181918]'
              }`}
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold leading-snug text-[#F2F2ED] transition-colors group-hover:text-[#EBCB45]">
                    {alert.componentName}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[#8E908B]">
                    {alert.sku} · {alert.supplier}
                  </p>
                </div>
                <StatusBadge status={alert.severity} />
              </div>

              <p className="mt-2 text-[12.5px] leading-relaxed text-[#9C9E98]">
                {alert.reason}
              </p>

              {/* Accurate trigger pills distinguishing overdue deadlines, safety breaches, and stockouts */}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {!alert.standardDeliveryInTime && (
                  <span className="inline-flex items-center gap-1 rounded border border-[#E5534B]/40 bg-[#E5534B]/12 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#FF8A84]">
                    <ShieldAlert className="h-2.5 w-2.5" />
                    Unpreventable stockout
                  </span>
                )}
                {alert.daysRemainingToOrder !== null && alert.daysRemainingToOrder < 0 && (
                  <span className="inline-flex items-center gap-1 rounded border border-[#E5534B]/35 bg-[#E5534B]/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#FF8A84]">
                    Order overdue
                  </span>
                )}
                {alert.daysRemainingToOrder === 0 && (
                  <span className="inline-flex items-center gap-1 rounded border border-[#EBCB45]/45 bg-[#EBCB45]/12 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#EBCB45]">
                    Order due today
                  </span>
                )}
                {alert.safetyBreachDate && (
                  <span className="inline-flex items-center gap-1 rounded border border-[#343632] bg-[#1C1E1C] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#C8C9C3]">
                    Safety breach
                  </span>
                )}
                {alert.projectedStockoutDate && alert.standardDeliveryInTime && (
                  <span className="inline-flex items-center gap-1 rounded border border-[#E5534B]/30 bg-[#E5534B]/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#FF8A84]">
                    Projected stockout
                  </span>
                )}
                {alert.delayedPoAfterShortage && (
                  <span className="inline-flex items-center gap-1 rounded border border-[#EBCB45]/40 bg-[#EBCB45]/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#EBCB45]">
                    Delayed PO after shortage
                  </span>
                )}
                {!alert.safetyBreachDate &&
                  !alert.projectedStockoutDate &&
                  alert.severity === 'warning' && (
                    <span className="inline-flex items-center gap-1 rounded border border-[#EBCB45]/30 bg-[#EBCB45]/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#EBCB45]">
                      Below reorder point
                    </span>
                  )}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#242624] pt-2.5 font-mono text-[11px]">
                <span className="inline-flex items-center gap-1.5 text-[#9C9E98]">
                  <Truck className="h-3.5 w-3.5 text-[#6E706A]" />
                  Lead time: <span className="text-[#F2F2ED]">{alert.leadTimeDays}d</span>
                </span>
                  <span
                    className={`inline-flex items-center gap-1.5 font-medium ${
                      alert.severity === 'critical' ? 'text-[#FF8A84]' : 'text-[#EBCB45]'
                    }`}
                  >
                    <CalendarClock className="h-3.5 w-3.5" />
                    {alert.orderByDate} ({alert.orderDeadlineLabel})
                    {alert.recommendedAction === 'Order now' && (
                      <span className="ml-1 rounded bg-[#EBCB45]/15 px-1.5 py-0.5 text-[9.5px] uppercase text-[#EBCB45]">
                        Order now
                      </span>
                    )}
                  </span>
              </div>
            </button>
          )
        })}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 pt-1">
        <p className="text-[11.5px] text-[#6E706A]">
          Select an alert to inspect its projection.
        </p>
        {onOpenAlertsPage && (
          <button
            type="button"
            onClick={onOpenAlertsPage}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[#EBCB45] transition hover:text-[#F2D65D]"
          >
            <span>All Alerts</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </section>
  )
}
