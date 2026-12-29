import {
  ArrowLeft,
  ArrowRight,
  Boxes,
  type LucideIcon,
} from 'lucide-react'
import type { PageId } from '../types/inventory'

type PlaceholderPageId = Extract<PageId, 'inventory'>

interface PlaceholderConfig {
  title: string
  stageLabel: string
  summary: string
  icon: LucideIcon
  plannedItems: string[]
}

const PLACEHOLDER_CONTENT: Record<PlaceholderPageId, PlaceholderConfig> = {
  inventory: {
    title: 'Inventory Catalog',
    stageLabel: 'Upcoming Module',
    summary:
      'A searchable, filterable master directory of manufacturing components with bin locations, category filters, and editable stock thresholds will be implemented here.',
    icon: Boxes,
    plannedItems: [
      'Full SKU catalog with search, category, and plant-zone filters',
      'Per-component specification drawer and safety stock editor',
      'Bulk CSV import workflow for plant inventory snapshots',
    ],
  },
}

interface PlaceholderPageProps {
  page: PlaceholderPageId
  onNavigate: (page: PageId) => void
}

export function PlaceholderPage({ page, onNavigate }: PlaceholderPageProps) {
  const config = PLACEHOLDER_CONTENT[page]
  const Icon = config.icon

  return (
    <div className="relative flex min-h-[calc(100vh-8rem)] items-center justify-center overflow-hidden bg-[#101110] px-4 py-20 sm:px-6">
      <div
        className="industrial-grid hero-radial-mask pointer-events-none absolute inset-0 opacity-80"
        aria-hidden="true"
      />

      <div className="relative w-full max-w-2xl rounded-xl border border-[#2A2C2A] bg-[#1B1C1B] p-8 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#EBCB45]/30 bg-[#EBCB45]/10 text-[#EBCB45]">
            <Icon className="h-6 w-6" strokeWidth={1.75} />
          </div>

          <span className="inline-flex items-center gap-2 rounded-md border border-[#EBCB45]/35 bg-[#EBCB45]/10 px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-[#EBCB45]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#EBCB45]" aria-hidden="true" />
            Placeholder · {config.stageLabel}
          </span>
        </div>

        <h1 className="mt-6 font-display text-3xl font-bold tracking-[-0.02em] text-[#F2F2ED]">
          {config.title}
        </h1>
        <p className="mt-3 text-[15px] leading-[1.65] text-[#9C9E98]">
          {config.summary}
        </p>

        <div className="mt-7 rounded-lg border border-[#2A2C2A] bg-[#141514] p-5">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[#8E908B]">
            Planned for upcoming stages
          </p>
          <ul className="mt-3.5 space-y-2.5 text-[13.5px] text-[#C8C9C3]">
            {config.plannedItems.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span
                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#EBCB45]/75"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              onNavigate('dashboard')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className="btn-accent-glow inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#EBCB45] px-5 py-2.5 text-[14px] font-semibold text-[#101110] transition hover:bg-[#F2D65D]"
          >
            <span>Open Dashboard</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              onNavigate('home')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#323431] bg-[#141514] px-5 py-2.5 text-[14px] font-medium text-[#F2F2ED] transition hover:border-[#464944] hover:bg-[#222422]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </button>
        </div>
      </div>
    </div>
  )
}
