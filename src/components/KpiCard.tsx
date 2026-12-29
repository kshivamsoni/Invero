import type { LucideIcon } from 'lucide-react'

type KpiTone = 'neutral' | 'critical' | 'warning' | 'healthy'

interface KpiCardProps {
  label: string
  value: number | string
  helper: string
  icon: LucideIcon
  tone?: KpiTone
  onClick?: () => void
  active?: boolean
}

const TONE_MAP: Record<
  KpiTone,
  { value: string; iconBg: string; iconColor: string; topBar: string; activeRing: string }
> = {
  neutral: {
    value: 'text-[#F2F2ED]',
    iconBg: 'bg-[#232523] border-[#313330]',
    iconColor: 'text-[#EBCB45]',
    topBar: 'group-hover:bg-[#EBCB45]/70',
    activeRing: 'border-[#EBCB45]/60',
  },
  critical: {
    value: 'text-[#FF8A84]',
    iconBg: 'bg-[#E5534B]/12 border-[#E5534B]/30',
    iconColor: 'text-[#FF8A84]',
    topBar: 'group-hover:bg-[#E5534B]',
    activeRing: 'border-[#E5534B]/60',
  },
  warning: {
    value: 'text-[#EBCB45]',
    iconBg: 'bg-[#EBCB45]/12 border-[#EBCB45]/30',
    iconColor: 'text-[#EBCB45]',
    topBar: 'group-hover:bg-[#EBCB45]',
    activeRing: 'border-[#EBCB45]/60',
  },
  healthy: {
    value: 'text-[#73D29C]',
    iconBg: 'bg-[#4CAF7A]/12 border-[#4CAF7A]/30',
    iconColor: 'text-[#73D29C]',
    topBar: 'group-hover:bg-[#4CAF7A]',
    activeRing: 'border-[#4CAF7A]/60',
  },
}

export function KpiCard({
  label,
  value,
  helper,
  icon: Icon,
  tone = 'neutral',
  onClick,
  active = false,
}: KpiCardProps) {
  const styles = TONE_MAP[tone]
  const Wrapper = onClick ? 'button' : 'div'

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`group relative overflow-hidden rounded-xl border bg-[#1B1C1B] p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#3A3D38] hover:bg-[#1F211F] ${
        active ? styles.activeRing : 'border-[#2A2C2A]'
      } ${onClick ? 'w-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EBCB45]/50' : ''}`}
    >
      <span
        className={`absolute inset-x-0 top-0 h-[2px] bg-transparent transition-colors duration-200 ${styles.topBar}`}
        aria-hidden="true"
      />
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[#9C9E98]">
            {label}
          </p>
          <p className={`tabular-nums mt-2.5 font-display text-3xl font-bold tracking-tight sm:text-[34px] ${styles.value}`}>
            {value}
          </p>
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${styles.iconBg}`}
        >
          <Icon className={`h-5 w-5 ${styles.iconColor}`} strokeWidth={1.75} />
        </div>
      </div>
      <p className="mt-3 text-[13px] text-[#8E908B]">{helper}</p>
    </Wrapper>
  )
}
