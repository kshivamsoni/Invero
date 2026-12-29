import { useCallback, useEffect, useState } from 'react'
import {
  AlertOctagon,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FilePlus2,
  IndianRupee,
  RefreshCw,
  Save,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Truck,
  X,
} from 'lucide-react'
import {
  createPurchaseDraft,
  deletePurchaseDraft,
  fetchDrafts,
  fetchReorderPlan,
  getDraftsCsvExportUrl,
  updatePurchaseDraft,
} from '../services/api'
import {
  formatInr,
  formatShortDate,
  type PurchaseOrderDraft,
  type ReorderPlanItem,
  type ReorderPlannerResponse,
} from '../types/inventory'
import { KpiCard } from '../components/KpiCard'
import { StatusBadge } from '../components/StatusBadge'

const REVIEW_PERIODS = [7, 14, 21]

export function ReordersPage() {
  const [reviewPeriod, setReviewPeriod] = useState<number>(14)
  const [planner, setPlanner] = useState<ReorderPlannerResponse | null>(null)
  const [drafts, setDrafts] = useState<PurchaseOrderDraft[]>([])

  const [draftQtyInputs, setDraftQtyInputs] = useState<Record<number, string>>({})
  const [savedDraftEdits, setSavedDraftEdits] = useState<Record<number, string>>({})
  const [busyCompId, setBusyCompId] = useState<number | null>(null)
  const [busyDraftId, setBusyDraftId] = useState<number | null>(null)
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const showToast = (msg: string) => {
    setToastMessage(msg)
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr))
    }, 3500)
  }

  const loadData = useCallback(async (period = reviewPeriod) => {
    setIsLoading(true)
    setError(null)
    try {
      const [planData, draftList] = await Promise.all([
        fetchReorderPlan(period),
        fetchDrafts(),
      ])
      setPlanner(planData)
      setDrafts(draftList)

      const qtyMap: Record<number, string> = {}
      planData.recommendations.forEach((item) => {
        qtyMap[item.componentId] = String(item.recommendedQty)
      })
      setDraftQtyInputs(qtyMap)

      const editMap: Record<number, string> = {}
      draftList.forEach((d) => {
        editMap[d.id] = String(d.draftQty)
      })
      setSavedDraftEdits(editMap)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load reorder planner data from backend.',
      )
    } finally {
      setIsLoading(false)
    }
  }, [reviewPeriod])

  useEffect(() => {
    void loadData(reviewPeriod)
  }, [loadData, reviewPeriod])

  const handleCreateDraft = async (item: ReorderPlanItem) => {
    const raw = draftQtyInputs[item.componentId] ?? String(item.recommendedQty)
    const parsedQty = Math.floor(Number(raw))
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setError(`Enter a valid positive draft quantity for ${item.sku}.`)
      return
    }

    setBusyCompId(item.componentId)
    setError(null)
    try {
      const created = await createPurchaseDraft({
        componentId: item.componentId,
        draftQty: parsedQty,
        reviewPeriodDays: reviewPeriod,
      })
      showToast(`Created draft ${created.draftNumber} for ${item.sku} (${parsedQty} ${item.unit}).`)
      await loadData(reviewPeriod)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create draft.')
    } finally {
      setBusyCompId(null)
    }
  }

  const handleUpdateDraft = async (draft: PurchaseOrderDraft) => {
    const raw = savedDraftEdits[draft.id] ?? String(draft.draftQty)
    const parsedQty = Math.floor(Number(raw))
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setError(`Enter a valid positive quantity for ${draft.draftNumber}.`)
      return
    }

    setBusyDraftId(draft.id)
    setError(null)
    try {
      const updated = await updatePurchaseDraft(draft.id, { draftQty: parsedQty })
      showToast(`Updated ${updated.draftNumber} to ${updated.draftQty} ${updated.unit}.`)
      await loadData(reviewPeriod)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update draft.')
    } finally {
      setBusyDraftId(null)
    }
  }

  const handleDeleteDraft = async (draft: PurchaseOrderDraft) => {
    setBusyDraftId(draft.id)
    setError(null)
    try {
      await deletePurchaseDraft(draft.id)
      showToast(`Removed draft ${draft.draftNumber}.`)
      await loadData(reviewPeriod)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete draft.')
    } finally {
      setBusyDraftId(null)
    }
  }

  const totalDraftCost = drafts.reduce((sum, d) => sum + d.estimatedCostInr, 0)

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
              <ShoppingCart className="h-3.5 w-3.5" />
              Intelligent Reorder Planner
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-[-0.02em] text-[#F2F2ED] sm:text-[34px]">
              Replenishment &amp; Draft Orders
            </h1>
            <p className="mt-1.5 max-w-2xl text-[14px] text-[#9C9E98]">
              Demand-driven order quantities honoring supplier MOQ, pack size, and timely incoming
              POs. All saved orders remain drafts for human review—no real POs are sent.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
            <div
              role="group"
              aria-label="Review period"
              className="inline-flex rounded-lg border border-[#2E302E] bg-[#141514] p-1"
            >
              {REVIEW_PERIODS.map((days) => {
                const active = reviewPeriod === days
                return (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setReviewPeriod(days)}
                    className={`cursor-pointer rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                      active
                        ? 'bg-[#EBCB45] text-[#101110]'
                        : 'text-[#9C9E98] hover:text-[#F2F2ED]'
                    }`}
                  >
                    {days}d rev
                  </button>
                )
              })}
            </div>

            <a
              href={getDraftsCsvExportUrl()}
              download="inventoro-purchase-drafts.csv"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E302E] bg-[#1B1C1B] px-3 py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#EBCB45] transition hover:border-[#EBCB45]/60 hover:bg-[#222420]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </a>

            <button
              type="button"
              onClick={() => void loadData(reviewPeriod)}
              disabled={isLoading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#2E302E] bg-[#1B1C1B] px-3 py-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#C8C9C3] transition hover:border-[#464944] hover:text-[#F2F2ED] disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin text-[#EBCB45]' : ''}`}
              />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        {/* Feedback Toast */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="mt-5 flex items-center justify-between gap-3 rounded-lg border border-[#4CAF7A]/40 bg-[#4CAF7A]/12 px-4 py-2.5 text-[13px] text-[#73D29C]"
          >
            <span className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{toastMessage}</span>
            </span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              aria-label="Dismiss notification"
              className="cursor-pointer rounded p-0.5 text-[#73D29C]/80 transition hover:bg-[#4CAF7A]/15 hover:text-[#73D29C]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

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

        <div className="mt-6">
          {isLoading ? (
            <div className="space-y-6" aria-busy="true" aria-label="Loading reorder planner">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-[132px] animate-pulse rounded-xl border border-[#2A2C2A] bg-[#1B1C1B]"
                  />
                ))}
              </div>
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-[180px] animate-pulse rounded-xl border border-[#2A2C2A] bg-[#1B1C1B]"
                  />
                ))}
              </div>
            </div>
          ) : planner ? (
            <>
              {/* Summary KPIs */}
              <section
                aria-label="Replenishment summary"
                className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
              >
                <KpiCard
                  label="Recommended Orders"
                  value={planner.totalRecommendedItems}
                  helper={`Shortfall within lead + ${planner.reviewPeriodDays}d review`}
                  icon={ShoppingCart}
                  tone="warning"
                />
                <KpiCard
                  label="Est. Plan Cost"
                  value={formatInr(planner.totalEstimatedCostInr)}
                  helper="Based on recommended MOQ/pack qty"
                  icon={IndianRupee}
                  tone="neutral"
                />
                <KpiCard
                  label="Covered by Incoming"
                  value={planner.coveredByIncomingCount}
                  helper="Duplicate orders automatically avoided"
                  icon={ShieldCheck}
                  tone="healthy"
                />
                <KpiCard
                  label="Saved Drafts"
                  value={drafts.length}
                  helper={`Total draft value: ${formatInr(totalDraftCost)}`}
                  icon={ClipboardCheck}
                  tone="neutral"
                />
              </section>

              {/* Priority Order Queue */}
              <section aria-label="Priority order queue" className="mt-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#EBCB45]">
                      Priority Order Queue
                    </p>
                    <h2 className="mt-1 font-display text-xl font-bold text-[#F2F2ED]">
                      Recommended Replenishments ({planner.recommendations.length})
                    </h2>
                  </div>
                  <span className="rounded-md border border-[#2E302E] bg-[#161716] px-2.5 py-1 font-mono text-[11px] text-[#9C9E98]">
                    Review Period: {planner.reviewPeriodDays} days
                  </span>
                </div>

                {planner.recommendations.length === 0 ? (
                  <div className="rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-8 text-center">
                    <p className="font-display text-lg font-bold text-[#F2F2ED]">
                      No new orders recommended
                    </p>
                    <p className="mt-1 text-[13.5px] text-[#8E908B]">
                      Current stock and scheduled incoming POs cover the selected planning window.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {planner.recommendations.map((item) => {
                      const rawInput = draftQtyInputs[item.componentId] ?? String(item.recommendedQty)
                      const previewQty = Math.max(0, Math.floor(Number(rawInput) || 0))
                      const previewCost = previewQty * item.unitCostInr
                      const previewProjectedStock = Math.max(
                        0,
                        Math.round(
                          item.currentStock +
                            item.incomingCoveredQty +
                            previewQty -
                            item.totalCoverageDemand,
                        ),
                      )

                      return (
                        <article
                          key={item.componentId}
                          className="rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-5 transition-colors hover:border-[#3A3D38] sm:p-6"
                        >
                          <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
                            {/* Left: Component & Calculation Details */}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <StatusBadge status={item.riskLevel} />
                                <span className="rounded-md border border-[#2E302E] bg-[#141514] px-2 py-0.5 font-mono text-[10.5px] uppercase text-[#9C9E98]">
                                  MOQ: {item.minOrderQty}
                                </span>
                                <span className="rounded-md border border-[#2E302E] bg-[#141514] px-2 py-0.5 font-mono text-[10.5px] uppercase text-[#9C9E98]">
                                  Pack: {item.packSize}
                                </span>
                                {item.existingDraftId && (
                                  <span className="rounded-md border border-[#4CAF7A]/35 bg-[#4CAF7A]/12 px-2 py-0.5 font-mono text-[10.5px] uppercase text-[#73D29C]">
                                    Draft saved ({item.existingDraftQty} {item.unit})
                                  </span>
                                )}
                              </div>

                              <h3 className="mt-2.5 font-display text-lg font-bold text-[#F2F2ED]">
                                {item.componentName}
                              </h3>
                              <p className="mt-0.5 font-mono text-[11.5px] text-[#8E908B]">
                                {item.sku} · {item.category} · {item.supplierName} · Lead time{' '}
                                {item.leadTimeDays}d
                              </p>

                              <p className="mt-3 max-w-3xl text-[13px] leading-relaxed text-[#C8C9C3]">
                                {item.explanation}
                              </p>

                              <div className="mt-3.5 flex flex-wrap gap-x-5 gap-y-2 font-mono text-[11.5px]">
                                <span className="text-[#8E908B]">
                                  Deadline:{' '}
                                  <span
                                    className={
                                      item.riskLevel === 'critical'
                                        ? 'font-semibold text-[#FF8A84]'
                                        : 'font-semibold text-[#EBCB45]'
                                    }
                                  >
                                    {item.orderByDate} ({item.orderDeadlineLabel})
                                  </span>
                                </span>
                                {item.recommendedAction === 'Order now' && (
                                  <span className="rounded border border-[#EBCB45]/45 bg-[#EBCB45]/12 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold uppercase text-[#EBCB45]">
                                    Action: Order now
                                  </span>
                                )}
                                <span className="text-[#8E908B]">
                                  Recommended:{' '}
                                  <span className="font-semibold text-[#F2F2ED]">
                                    {item.recommendedQty.toLocaleString()} {item.unit}
                                  </span>
                                </span>
                                <span className="text-[#8E908B]">
                                  Unit cost:{' '}
                                  <span className="text-[#C8C9C3]">
                                    {formatInr(item.unitCostInr)}
                                  </span>
                                </span>
                              </div>
                            </div>

                            {/* Right: Editable Draft Qty & Create Draft CTA */}
                            <div className="flex w-full shrink-0 flex-col gap-3 rounded-xl border border-[#2A2C2A] bg-[#141514] p-4 sm:flex-row sm:items-end xl:w-[360px] xl:flex-col xl:items-stretch">
                              <div className="flex-1">
                                <label
                                  htmlFor={`draft-qty-${item.componentId}`}
                                  className="block font-mono text-[10.5px] uppercase tracking-[0.1em] text-[#8E908B]"
                                >
                                  Draft Quantity ({item.unit})
                                </label>
                                <input
                                  id={`draft-qty-${item.componentId}`}
                                  type="number"
                                  min={1}
                                  step={1}
                                  value={rawInput}
                                  onChange={(e) =>
                                    setDraftQtyInputs((prev) => ({
                                      ...prev,
                                      [item.componentId]: e.target.value,
                                    }))
                                  }
                                  className="tabular-nums mt-1.5 w-full rounded-lg border border-[#343632] bg-[#101110] px-3 py-2 font-mono text-[14px] font-semibold text-[#F2F2ED] focus:border-[#EBCB45]/70 focus:outline-none focus:ring-2 focus:ring-[#EBCB45]/20"
                                />
                              </div>

                              <div className="grid grid-cols-2 gap-2 text-[12px]">
                                <div className="rounded-lg border border-[#242624] bg-[#1B1C1B] px-2.5 py-2">
                                  <p className="font-mono text-[10px] uppercase text-[#8E908B]">
                                    Est. Cost
                                  </p>
                                  <p className="tabular-nums mt-0.5 font-mono font-semibold text-[#EBCB45]">
                                    {formatInr(previewCost)}
                                  </p>
                                </div>
                                <div className="rounded-lg border border-[#242624] bg-[#1B1C1B] px-2.5 py-2">
                                  <p className="font-mono text-[10px] uppercase text-[#8E908B]">
                                    Post-Cover Bal.
                                  </p>
                                  <p className="tabular-nums mt-0.5 font-mono font-semibold text-[#73D29C]">
                                    {previewProjectedStock} {item.unit}
                                  </p>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => void handleCreateDraft(item)}
                                disabled={busyCompId === item.componentId}
                                className="btn-accent-glow inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#EBCB45] px-4 py-2.5 text-[13.5px] font-semibold text-[#101110] transition hover:bg-[#F2D65D] disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                <FilePlus2 className="h-4 w-4" />
                                <span>
                                  {busyCompId === item.componentId ? 'Saving...' : 'Create Draft'}
                                </span>
                              </button>
                            </div>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                )}
              </section>

              {/* Duplicate Avoidance: Covered by Incoming POs */}
              {planner.coveredByIncoming.length > 0 && (
                <section className="mt-6 rounded-xl border border-[#4CAF7A]/30 bg-[#161816] p-5 sm:p-6">
                  <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#73D29C]">
                    <Truck className="h-3.5 w-3.5" />
                    <span>Duplicate Orders Avoided ({planner.coveredByIncoming.length})</span>
                  </div>
                  <p className="mt-1.5 text-[13px] text-[#9C9E98]">
                    These components already have scheduled incoming purchase orders covering the{' '}
                    lead-time + {planner.reviewPeriodDays}-day review window.
                  </p>
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
                    {planner.coveredByIncoming.map((item) => (
                      <div
                        key={item.componentId}
                        className="rounded-lg border border-[#2A2C2A] bg-[#1B1C1B] p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[13.5px] font-semibold text-[#F2F2ED]">
                            {item.componentName}
                          </p>
                          <span className="font-mono text-[11px] text-[#73D29C]">
                            +{item.incomingCoveredQty} incoming
                          </span>
                        </div>
                        <p className="mt-1 text-[12px] text-[#8E908B]">{item.explanation}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Saved Purchase Drafts Table (SQLite) */}
              <section
                aria-label="Saved purchase order drafts"
                className="mt-6 overflow-hidden rounded-xl border border-[#2A2C2A] bg-[#1B1C1B]"
              >
                <div className="flex flex-col gap-3 border-b border-[#2A2C2A] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                  <div>
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-[#EBCB45]">
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      Drafts Only · Human Review Required
                    </span>
                    <h2 className="mt-1.5 font-display text-xl font-bold text-[#F2F2ED]">
                      Saved Purchase Drafts ({drafts.length})
                    </h2>
                  </div>

                  <a
                    href={getDraftsCsvExportUrl()}
                    download="inventoro-purchase-drafts.csv"
                    className="inline-flex shrink-0 items-center gap-2 self-start rounded-lg border border-[#343632] bg-[#141514] px-3.5 py-2 font-mono text-[11.5px] uppercase tracking-[0.06em] text-[#F2F2ED] transition hover:border-[#EBCB45]/60 hover:text-[#EBCB45] sm:self-auto"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export Drafts CSV</span>
                  </a>
                </div>

                {drafts.length === 0 ? (
                  <p className="p-6 text-[13.5px] text-[#8E908B]">
                    No purchase drafts saved yet. Use <strong>Create Draft</strong> on any item in
                    the Priority Order Queue above to save a draft in SQLite for review.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[860px] border-collapse text-left">
                      <thead>
                        <tr className="border-b border-[#2A2C2A] bg-[#161716] font-mono text-[11px] uppercase tracking-[0.08em] text-[#8E908B]">
                          <th className="px-5 py-3.5 font-medium">Draft #</th>
                          <th className="px-4 py-3.5 font-medium">Component</th>
                          <th className="px-4 py-3.5 font-medium">Status</th>
                          <th className="px-4 py-3.5 font-medium text-right">Rec. Qty</th>
                          <th className="px-4 py-3.5 font-medium">Draft Qty</th>
                          <th className="px-4 py-3.5 font-medium text-right">Est. Cost</th>
                          <th className="px-4 py-3.5 font-medium">Deadline</th>
                          <th className="px-5 py-3.5 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#242624]">
                        {drafts.map((draft) => {
                          const editVal = savedDraftEdits[draft.id] ?? String(draft.draftQty)
                          return (
                            <tr key={draft.id} className="hover:bg-[#1F211F]">
                              <td className="px-5 py-4 font-mono text-[12.5px] font-medium text-[#EBCB45]">
                                {draft.draftNumber}
                              </td>
                              <td className="px-4 py-4">
                                <p className="text-[13.5px] font-semibold text-[#F2F2ED]">
                                  {draft.componentName}
                                </p>
                                <p className="mt-0.5 font-mono text-[11px] text-[#8E908B]">
                                  {draft.componentSku} · {draft.supplierName}
                                </p>
                              </td>
                              <td className="px-4 py-4">
                                <span className="rounded-md border border-[#EBCB45]/35 bg-[#EBCB45]/10 px-2 py-0.5 font-mono text-[10.5px] uppercase tracking-[0.05em] text-[#EBCB45]">
                                  Draft
                                </span>
                              </td>
                              <td className="tabular-nums px-4 py-4 text-right font-mono text-[13px] text-[#9C9E98]">
                                {draft.recommendedQty.toLocaleString()} {draft.unit}
                              </td>
                              <td className="px-4 py-4">
                                <input
                                  type="number"
                                  min={1}
                                  step={1}
                                  value={editVal}
                                  aria-label={`Edit draft quantity for ${draft.draftNumber}`}
                                  onChange={(e) =>
                                    setSavedDraftEdits((prev) => ({
                                      ...prev,
                                      [draft.id]: e.target.value,
                                    }))
                                  }
                                  className="tabular-nums w-24 rounded-md border border-[#343632] bg-[#141514] px-2.5 py-1.5 font-mono text-[13px] text-[#F2F2ED] focus:border-[#EBCB45]/70 focus:outline-none"
                                />
                              </td>
                              <td className="tabular-nums px-4 py-4 text-right font-mono text-[13px] font-semibold text-[#F2F2ED]">
                                {formatInr(draft.estimatedCostInr)}
                              </td>
                              <td className="px-4 py-4">
                                <p className="font-mono text-[12px] text-[#C8C9C3]">
                                  {draft.latestSafeOrderDate
                                    ? formatShortDate(draft.latestSafeOrderDate)
                                    : 'N/A'}
                                </p>
                                <p className="text-[11px] text-[#8E908B]">
                                  {draft.orderDeadlineLabel}
                                </p>
                              </td>
                              <td className="px-5 py-4 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => void handleUpdateDraft(draft)}
                                    disabled={busyDraftId === draft.id}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#343632] bg-[#141514] px-2.5 py-1.5 font-mono text-[11px] text-[#F2F2ED] transition hover:border-[#EBCB45]/60 hover:text-[#EBCB45] disabled:opacity-50"
                                  >
                                    <Save className="h-3 w-3" />
                                    <span>Save</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteDraft(draft)}
                                    disabled={busyDraftId === draft.id}
                                    aria-label={`Delete draft ${draft.draftNumber}`}
                                    className="inline-flex cursor-pointer items-center rounded-md border border-[#343632] bg-[#141514] p-1.5 text-[#9C9E98] transition hover:border-[#E5534B]/60 hover:text-[#FF8A84] disabled:opacity-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
