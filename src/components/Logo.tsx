import { useId } from 'react'
import { useTheme } from '../context/ThemeContext'

interface LogoProps {
  compact?: boolean
}

/**
 * Exact dot-arc coordinates extracted from public/invero-logo.png (197x96).
 * Rendered as crisp vector circles in both themes on a fully transparent background.
 */
const LOGO_DOTS = [
  { cx: 60.5, cy: 6.5, r: 5.0 },
  { cx: 32.5, cy: 12.0, r: 9.75 },
  { cx: 75.5, cy: 13.0, r: 2.75 },
  { cx: 85.0, cy: 20.0, r: 1.5 },
  { cx: 15.0, cy: 34.0, r: 12.5 },
  { cx: 16.0, cy: 62.0, r: 12.5 },
  { cx: 86.5, cy: 71.5, r: 1.0 },
  { cx: 77.5, cy: 78.5, r: 3.0 },
  { cx: 34.5, cy: 83.0, r: 9.75 },
  { cx: 62.5, cy: 86.5, r: 5.0 },
] as const

export function Logo({ compact = false }: LogoProps) {
  const { isLight } = useTheme()
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const clipId = `${rawId}-wordmark-clip`
  const filterId = `${rawId}-wordmark-tint`

  const dotColor = isLight ? '#C99A16' : '#EBCB45'
  const textColor = isLight ? '#181818' : '#F2F2ED'
  const sizeClass = compact ? 'h-7 w-auto' : 'h-9 w-auto'

  return (
    <span className="inline-flex items-center select-none bg-transparent">
      <svg
        viewBox="0 0 197 96"
        width={197}
        height={96}
        role="img"
        aria-label="Invero"
        xmlns="http://www.w3.org/2000/svg"
        className={`${sizeClass} bg-transparent`}
      >
        <defs>
          {/* Isolates the original wordmark glyphs (x: 44..197, y: 27..67) with zero dot overlap */}
          <clipPath id={clipId}>
            <rect x="44" y="27" width="153" height="40" />
          </clipPath>
          {/* Recolors exact anti-aliased wordmark pixels on a fully transparent background */}
          <filter
            id={filterId}
            x="0"
            y="0"
            width="197"
            height="96"
            filterUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feFlood floodColor={textColor} floodOpacity="1" result="ink" />
            <feComposite in="ink" in2="SourceAlpha" operator="in" />
          </filter>
        </defs>

        {/* Exact vector dot-arc preserving spacing and proportions */}
        <g fill={dotColor}>
          {LOGO_DOTS.map((dot, idx) => (
            <circle key={idx} cx={dot.cx} cy={dot.cy} r={dot.r} />
          ))}
        </g>

        {/* Exact original Invero wordmark preserving font, kerning, and proportions */}
        <g clipPath={`url(#${clipId})`}>
          <image
            href="/invero-logo.png"
            x="0"
            y="0"
            width="197"
            height="96"
            filter={`url(#${filterId})`}
          />
        </g>
      </svg>
    </span>
  )
}
