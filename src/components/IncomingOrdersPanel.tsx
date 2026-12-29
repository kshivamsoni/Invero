import { PackageCheck, Truck } from 'lucide-react'
import {
  formatInr,
  formatShortDate,
  type PurchaseOrder,
  type PurchaseOrderStatus,
} from '../types/inventory'

interface IncomingOrdersPanelProps {
  orders: PurchaseOrder[]
  selectedComponentSlug: string
  onSelectComponent: (slug: string) => void
}

const PO_STATUS_STYLE: Record<
  PurchaseOrderStatus,
  { label: string; classes: string }
> = {
  in_transit: {
    label: 'In Transit',
    classes: 'bg-[#4CAF7A]/12 text-[#73D29C] ring-[#4CAF7A]/30',
  },
  ordered: {
    label: 'Ordered',
    classes: 'bg-[#EBCB45]/12 text-[#EBCB45] ring-[#EBCB45]/35',
  },
  scheduled: {
    label: 'Scheduled',
    classes: 'bg-[#2A2C2A] text-[#C8C9C3] ring-[#3B3E3A]',
  },
  received: {
    label: 'Received',
    classes: 'bg-[#4CAF7A]/12 text-[#73D29C] ring-[#4CAF7A]/30',
  },
}

export function IncomingOrdersPanel({
  orders,
  selectedComponentSlug,
  onSelectComponent,
}: IncomingOrdersPanelProps) {
  const totalValue = orders.reduce((sum, po) => sum + po.totalCostInr, 0)

  return (
    <section
      aria-label="Incoming purchase orders"
      className="overflow-hidden rounded-xl border border-[#2A2C2A] bg-[#1B1C1B]"
    >
      <div className="flex flex-col gap-3 border-b border-[#2A2C2A] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[#73D29C]">
            <Truck className="h-3.5 w-3.5" />
            Inbound Pipeline
          </span>
          <h2 className="mt-1.5 font-display text-xl font-bold tracking-[-0.015em] text-[#F2F2ED]">
            Incoming Purchase Orders
          </h2>
          <p className="mt-1 text-[13px] text-[#8E908B]">
            Active supplier shipments loaded from the SQLite inventory database.
          </p>
        </div>

        <div className="shrink-0 rounded-lg border border-[#2E302E] bg-[#141514] px-4 py-2.5">
          <p className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-[#8E908B]">
            {orders.length} Open Orders
          </p>
          <p className="tabular-nums mt-0.5 font-display text-lg font-bold text-[#F2F2ED]">
            {formatInr(totalValue)}
          </p>
        </div>
      </div>

      {orders.length === 0 ? (
        <div className="flex items-center gap-3 p-6 text-[13.5px] text-[#8E908B]">
          <PackageCheck className="h-4.5 w-4.5 text-[#6E706A]" />
          <span>No open purchase orders recorded in the database.</span>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#2A2C2A] bg-[#161716] font-mono text-[11px] uppercase tracking-[0.09em] text-[#8E908B]">
                <th className="px-5 py-3.5 font-medium">PO Number</th>
                <th className="px-4 py-3.5 font-medium">Component</th>
                <th className="px-4 py-3.5 font-medium">Supplier</th>
                <th className="px-4 py-3.5 font-medium text-right">Qty Ordered</th>
                <th className="px-4 py-3.5 font-medium">Expected Arrival</th>
                <th className="px-5 py-3.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#242624]">
              {orders.map((po) => {
                const badge = PO_STATUS_STYLE[po.status] ?? PO_STATUS_STYLE.ordered
                const isSelected = po.componentSlug === selectedComponentSlug

                return (
                  <tr
                    key={po.id}
                    onClick={() => onSelectComponent(po.componentSlug)}
                    className={`group cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#222420]' : 'hover:bg-[#1F211F]'
                    }`}
                  >
                    <td className="px-5 py-4 font-mono text-[12.5px] font-medium text-[#EBCB45]">
                      {po.poNumber}
                    </td>
                    <td className="px-4 py-4">
                      <p className="text-[13.5px] font-semibold text-[#F2F2ED] transition-colors group-hover:text-[#EBCB45]">
                        {po.componentName}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#8E908B]">
                        {po.componentSku} · {po.category}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-[13px] text-[#C8C9C3]">
                      {po.supplierName}
                    </td>
                    <td className="tabular-nums px-4 py-4 text-right font-mono text-[13px] font-semibold text-[#F2F2ED]">
                      {po.quantityOrdered.toLocaleString()}{' '}
                      <span className="font-normal text-[#8E908B]">{po.unit}</span>
                    </td>
                    <td className="px-4 py-4">
                      <p className="font-mono text-[12.5px] text-[#F2F2ED]">
                        {formatShortDate(po.expectedArrivalDate)}
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-[#8E908B]">
                        Ordered {formatShortDate(po.orderDate)}
                      </p>
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.05em] ring-1 ring-inset ${badge.classes}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
