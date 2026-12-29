import type { RiskStatus } from '../types/inventory'

interface StatusBadgeProps {
  status: RiskStatus
  label?: string
}

const STATUS_STYLES: Record<
  RiskStatus,
  { bg: string; text: string; ring: string; dot: string; defaultLabel: string }
> = {
  critical: {
    bg: 'bg-[#E5534B]/12',
    text: 'text-[#FF8A84]',
    ring: 'ring-[#E5534B]/35',
    dot: 'bg-[#E5534B]',
    defaultLabel: 'Critical',
  },
  warning: {
    bg: 'bg-[#EBCB45]/12',
    text: 'text-[#EBCB45]',
    ring: 'ring-[#EBCB45]/35',
    dot: 'bg-[#EBCB45]',
    defaultLabel: 'Warning',
  },
  healthy: {
    bg: 'bg-[#4CAF7A]/12',
    text: 'text-[#73D29C]',
    ring: 'ring-[#4CAF7A]/30',
    dot: 'bg-[#4CAF7A]',
    defaultLabel: 'Healthy',
  },
}

export function StatusBadge({ status, label }: StatusBadgeProps) {
  const style = STATUS_STYLES[status]
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.05em] ring-1 ring-inset ${style.bg} ${style.text} ${style.ring}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      <span>{label ?? style.defaultLabel}</span>
    </span>
  )
}
