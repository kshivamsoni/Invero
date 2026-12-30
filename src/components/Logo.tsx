interface LogoProps {
  compact?: boolean
}

export function Logo({ compact = false }: LogoProps) {
  return (
    <span className="inline-flex items-center select-none">
      <img
        src="/invero-logo.png"
        alt="Invero"
        width={197}
        height={96}
        className={compact ? 'h-7 w-auto' : 'h-9 w-auto'}
      />
    </span>
  )
}
