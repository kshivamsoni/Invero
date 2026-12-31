import { useEffect, useState } from 'react'
import { useTheme } from '../context/ThemeContext'

const CYCLE_PLAY_MS = 1900
const MAX_WAIT_MS = 2150
const FADE_OUT_MS = 360

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Custom 2x2 kinetic geometric loader modeled on the Dribbble reference's
 * opening sequence (https://dribbble.com/shots/24472155-Loading-Animation-Figma):
 *   1. BR × disappears -> BL square slides right to BR -> × pops back in at BL
 *   2. Three smooth 90° CW turns (BL -> TL -> TR -> BR), pulling the 3 rounded
 *      squares inward at each 45° diagonal to coalesce into a connected L-shape
 *      before separating upright again.
 *   3. Paired with razor-sharp vector Invero branding, fading smoothly into the site.
 *
 * Respects active Dark/Light theme and prefers-reduced-motion.
 */
export function PageLoader() {
  const { isLight } = useTheme()

  const [phase, setPhase] = useState<'loading' | 'fading' | 'done'>(() =>
    prefersReducedMotion() ? 'done' : 'loading',
  )

  useEffect(() => {
    if (phase === 'done') {
      document.documentElement.dataset.loader = 'ready'
      return
    }

    document.documentElement.dataset.loader = 'loading'
    let cancelled = false
    let domLoaded = document.readyState === 'complete'
    let fontsLoaded = !('fonts' in document)
    let fadeTimer = 0
    let unmountTimer = 0
    const startTime = performance.now()

    const beginFade = () => {
      if (cancelled) return
      setPhase('fading')
      document.documentElement.dataset.loader = 'ready'
      unmountTimer = window.setTimeout(() => {
        if (!cancelled) setPhase('done')
      }, FADE_OUT_MS)
    }

    const maybeFinish = () => {
      if (cancelled) return
      const elapsed = performance.now() - startTime
      if (domLoaded && fontsLoaded) {
        const remaining = Math.max(0, CYCLE_PLAY_MS - elapsed)
        window.clearTimeout(fadeTimer)
        fadeTimer = window.setTimeout(beginFade, remaining)
      }
    }

    const onLoad = () => {
      domLoaded = true
      maybeFinish()
    }

    if (!domLoaded) {
      window.addEventListener('load', onLoad, { once: true })
    }

    if ('fonts' in document) {
      document.fonts.ready
        .then(() => {
          fontsLoaded = true
          maybeFinish()
        })
        .catch(() => {
          fontsLoaded = true
          maybeFinish()
        })
    }

    maybeFinish()
    const maxTimer = window.setTimeout(beginFade, MAX_WAIT_MS)

    return () => {
      cancelled = true
      window.clearTimeout(fadeTimer)
      window.clearTimeout(maxTimer)
      window.clearTimeout(unmountTimer)
      window.removeEventListener('load', onLoad)
      document.documentElement.dataset.loader = 'ready'
    }
    // Run once on initial page load only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (phase === 'done') return null

  const isFading = phase === 'fading'
  const bgColor = isLight ? '#F8F5EB' : '#101110'
  const squareColor = isLight ? '#181818' : '#EBCB45'
  const xColor = isLight ? '#C99A16' : '#F2F2ED'

  return (
    <div
      className={`invero-motion-loader fixed inset-0 z-[100] flex items-center justify-center ${
        isFading ? 'pointer-events-none is-fading' : ''
      }`}
      style={{ backgroundColor: bgColor }}
      aria-hidden={isFading}
      role={isFading ? undefined : 'status'}
      aria-live="polite"
      aria-label="Loading Invero"
    >
      <div className="flex flex-col items-center justify-center px-6">
        {/* 2x2 kinetic geometric mark */}
        <svg
          viewBox="0 0 120 120"
          className="h-[92px] w-[92px] overflow-visible sm:h-[108px] sm:w-[108px]"
          aria-hidden="true"
          shapeRendering="geometricPrecision"
        >
          <g className="invero-grid-rotate">
            {/* Top-left rounded square */}
            <rect
              x="19"
              y="19"
              width="36"
              height="36"
              rx="8"
              fill={squareColor}
              className="invero-sq-tl"
            />

            {/* Top-right rounded square */}
            <rect
              x="65"
              y="19"
              width="36"
              height="36"
              rx="8"
              fill={squareColor}
              className="invero-sq-tr"
            />

            {/* Bottom-left rounded square (slides horizontally to BR, then coalesces at 45° turns) */}
            <rect
              x="19"
              y="65"
              width="36"
              height="36"
              rx="8"
              fill={squareColor}
              className="invero-sq-bl"
            />

            {/* Initial bottom-right rounded × mark (disappears cleanly at start) */}
            <g className="invero-x-br" transform="translate(83 83)">
              <line
                x1="-9.5"
                y1="-9.5"
                x2="9.5"
                y2="9.5"
                stroke={xColor}
                strokeWidth="7.5"
                strokeLinecap="round"
              />
              <line
                x1="9.5"
                y1="-9.5"
                x2="-9.5"
                y2="9.5"
                stroke={xColor}
                strokeWidth="7.5"
                strokeLinecap="round"
              />
            </g>

            {/* Reappearing bottom-left rounded × mark (scales/fades in, rotates through + at 45°) */}
            <g className="invero-x-bl" transform="translate(37 83)">
              <line
                x1="-9.5"
                y1="-9.5"
                x2="9.5"
                y2="9.5"
                stroke={xColor}
                strokeWidth="7.5"
                strokeLinecap="round"
              />
              <line
                x1="9.5"
                y1="-9.5"
                x2="-9.5"
                y2="9.5"
                stroke={xColor}
                strokeWidth="7.5"
                strokeLinecap="round"
              />
            </g>
          </g>
        </svg>
      </div>
    </div>
  )
}
