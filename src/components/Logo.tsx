interface LogoProps {
  compact?: boolean
}

export function Logo({ compact = false }: LogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <img
        src="/inventoro-logo.png"
        alt="Inventoro"
        width={275}
        height={96}
        className={compact ? 'h-7 w-auto' : 'h-9 w-auto'}
      />
      {!compact && (
        <span className="hidden font-mono text-[9.5px] uppercase tracking-[0.18em] text-[#8E908B] sm:inline">
          PS-017 · I4.0
        </span>
      )}
    </span>
  )
}
