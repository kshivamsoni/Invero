import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import type { InventoryComponent, RiskStatus } from '../types/inventory'

interface ComponentSelectorProps {
  components: InventoryComponent[]
  selectedComponent: InventoryComponent
  onSelect: (slug: string) => void
  className?: string
  ariaLabel?: string
}

const GROUPS: Array<{ status: RiskStatus; label: string; dot: string }> = [
  { status: 'critical', label: 'Critical Risks', dot: 'bg-[#E5534B]' },
  { status: 'warning', label: 'Upcoming Warnings', dot: 'bg-[#EBCB45]' },
  { status: 'healthy', label: 'Healthy Stock', dot: 'bg-[#4CAF7A]' },
]

export function ComponentSelector({
  components,
  selectedComponent,
  onSelect,
  className = 'w-full shrink-0 sm:w-80',
  ariaLabel = 'Select component',
}: ComponentSelectorProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [open])

  const statusDot =
    selectedComponent.status === 'critical'
      ? 'bg-[#E5534B]'
      : selectedComponent.status === 'warning'
        ? 'bg-[#EBCB45]'
        : 'bg-[#4CAF7A]'

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-lg border bg-[#141514] px-3.5 py-2.5 text-left text-[13.5px] font-medium text-[#F2F2ED] transition ${
          open
            ? 'border-[#EBCB45]/70 ring-2 ring-[#EBCB45]/20'
            : 'border-[#323431] hover:border-[#464944]'
        }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className={`h-2 w-2 shrink-0 rounded-full ${statusDot}`} aria-hidden="true" />
          <span className="truncate">{selectedComponent.name}</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#8E908B] transition-transform duration-150 ${
            open ? 'rotate-180 text-[#EBCB45]' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Manufacturing components"
          className="absolute right-0 z-30 mt-2 max-h-80 w-full overflow-y-auto rounded-xl border border-[#323431] bg-[#141514] p-1.5 shadow-2xl sm:w-96"
        >
          {GROUPS.map((group) => {
            const groupItems = components.filter((c) => c.status === group.status)
            if (groupItems.length === 0) return null
            return (
              <div key={group.status} className="mb-1 last:mb-0">
                <div className="flex items-center gap-2 px-2.5 py-1.5 font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-[#8E908B]">
                  <span className={`h-1.5 w-1.5 rounded-full ${group.dot}`} aria-hidden="true" />
                  <span>{group.label}</span>
                </div>
                {groupItems.map((c) => {
                  const isSelected = c.slug === selectedComponent.slug
                  return (
                    <button
                      key={c.slug}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onSelect(c.slug)
                        setOpen(false)
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition ${
                        isSelected
                          ? 'bg-[#222420] text-[#EBCB45]'
                          : 'text-[#D8D8D2] hover:bg-[#1C1E1C] hover:text-[#F2F2ED]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium">{c.name}</p>
                        <p className="mt-0.5 font-mono text-[10.5px] text-[#8E908B]">
                          {c.sku} · {c.currentStock} {c.unit} on hand
                        </p>
                      </div>
                      {isSelected && <Check className="h-4 w-4 shrink-0 text-[#EBCB45]" />}
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
