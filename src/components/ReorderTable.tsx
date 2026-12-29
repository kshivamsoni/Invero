import { ArrowUpRight, ClipboardList } from 'lucide-react'
import {
  formatInr,
  type ReorderRecommendation,
} from '../types/inventory'
import { StatusBadge } from './StatusBadge'

interface ReorderTableProps {
  recommendations: ReorderRecommendation[]
  selectedComponentId: string
  onSelectComponent: (componentId: string) => void
}

export function ReorderTable({
  recommendations,
  selectedComponentId,
  onSelectComponent,
}: ReorderTableProps) {
  const totalEstimatedSpend = recommendations.reduce(
    (sum, item) => sum + item.estimatedCostInr,
    0,
  )

  return (
    <section
      aria-label="Recommended reorder table"
      className="overflow-hidden rounded-xl border border-[#2A2C2A] bg-[#1B1C1B]"
    >
      <div className="flex flex-col gap-3 border-b border-[#2A2C2A] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#EBCB45]">
            <ClipboardList className="h-3.5 w-3.5" />
            Replenishment Plan
          </span>
          <h2 className="mt-1.5 font-display text-xl font-bold tracking-[-0.015em] text-[#F2F2ED]">
            Recommended Reorder Table
          </h2>
          <p className="mt-1 text-[13px] text-[#8E908B]">
            Suggested order quantities derived from database lead times, usage rates, and reorder points.
          </p>
        </div>

        <div className="shrink-0 rounded-lg border border-[#2E302E] bg-[#141514] px-4 py-2.5">
          <p className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-[#8E908B]">
            Est. Total Batch Cost
          </p>
          <p className="tabular-nums mt-0.5 font-display text-lg font-bold text-[#EBCB45]">
            {formatInr(totalEstimatedSpend)}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[#2A2C2A] bg-[#161716] font-mono text-[11px] uppercase tracking-[0.09em] text-[#8E908B]">
              <th className="px-5 py-3.5 font-medium">Component</th>
              <th className="px-4 py-3.5 font-medium">Supplier</th>
              <th className="px-4 py-3.5 font-medium">Stock vs. ROP</th>
              <th className="px-4 py-3.5 font-medium text-right">Lead Time</th>
              <th className="px-4 py-3.5 font-medium text-right">Order Qty</th>
              <th className="px-4 py-3.5 font-medium text-right">Est. Cost</th>
              <th className="px-4 py-3.5 font-medium">Order By</th>
              <th className="px-5 py-3.5 font-medium">Priority</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#242624]">
            {recommendations.map((item) => {
              const isSelected = item.componentSlug === selectedComponentId
              const ratio = Math.min(100, Math.round((item.currentStock / item.reorderPoint) * 100))
              const barColor =
                item.priority === 'critical' ? 'bg-[#E5534B]' : 'bg-[#EBCB45]'

              return (
                <tr
                  key={item.id}
                  onClick={() => onSelectComponent(item.componentSlug)}
                  className={`group cursor-pointer transition-colors ${
                    isSelected ? 'bg-[#222420]' : 'hover:bg-[#1F211F]'
                  }`}
                >
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <div>
                        <p className="text-[13.5px] font-semibold text-[#F2F2ED] transition-colors group-hover:text-[#EBCB45]">
                          {item.componentName}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-[#8E908B]">
                          {item.sku} · {item.category}
                        </p>
                      </div>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 shrink-0 text-[#6E706A] opacity-0 transition group-hover:text-[#EBCB45] group-hover:opacity-100"
                        aria-hidden="true"
                      />
                    </div>
                  </td>

                  <td className="px-4 py-4 text-[13px] text-[#C8C9C3]">
                    {item.supplier}
                  </td>

                  <td className="px-4 py-4">
                    <div className="w-32">
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <span className="tabular-nums text-[#F2F2ED]">{item.currentStock}</span>
                        <span className="tabular-nums text-[#6E706A]">/ {item.reorderPoint}</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#2A2C2A]">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{ width: `${ratio}%` }}
                        />
                      </div>
                    </div>
                  </td>

                  <td className="tabular-nums px-4 py-4 text-right font-mono text-[13px] text-[#C8C9C3]">
                    {item.leadTimeDays} days
                  </td>

                  <td className="tabular-nums px-4 py-4 text-right font-mono text-[13px] font-semibold text-[#F2F2ED]">
                    {item.recommendedQty.toLocaleString()}{' '}
                    <span className="font-normal text-[#8E908B]">{item.unit}</span>
                  </td>

                  <td className="tabular-nums px-4 py-4 text-right font-mono text-[13px] text-[#C8C9C3]">
                    {formatInr(item.estimatedCostInr)}
                  </td>

                  <td className="px-4 py-4">
                    <p
                      className={`font-mono text-[12px] font-medium ${
                        item.priority === 'critical' ? 'text-[#FF8A84]' : 'text-[#EBCB45]'
                      }`}
                    >
                      {item.orderByDate}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-[#8E908B]">
                      {item.orderDeadlineLabel}
                    </p>
                    {item.recommendedAction === 'Order now' && (
                      <p className="mt-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.05em] text-[#EBCB45]">
                        Order now
                      </p>
                    )}
                  </td>

                  <td className="px-5 py-4">
                    <StatusBadge status={item.priority} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
