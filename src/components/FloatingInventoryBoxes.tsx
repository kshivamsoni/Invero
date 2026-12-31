import { useId } from 'react'
import { useTheme } from '../context/ThemeContext'

export type IllustrationTheme = 'dark' | 'cream'

interface FloatingInventoryBoxesProps {
  theme?: IllustrationTheme
}

interface MechanicalGearProps {
  size?: number
  teeth?: number
  outerR?: number
  rootR?: number
  phaseDeg?: number
  className?: string
  goldOpacity?: number
  strokeOpacity?: number
  theme?: IllustrationTheme
}

function buildGearPath(
  outerR: number,
  rootR: number,
  teeth: number,
  phaseDeg = 0,
): string {
  const step = (Math.PI * 2) / teeth
  const phase = (phaseDeg * Math.PI) / 180
  const points: string[] = []
  const cx = 100
  const cy = 100

  for (let i = 0; i < teeth; i++) {
    const base = phase + i * step
    // Tooth centered at 0.40 * step; valley (space) centered at 0.90 * step
    // Generous backlash clearance so meshing strokes stay visibly crisp at all angles
    const a1 = base + step * 0.17
    const a2 = base + step * 0.30
    const a3 = base + step * 0.50
    const a4 = base + step * 0.63

    const pt = (r: number, a: number) =>
      `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`

    points.push(pt(rootR, a1), pt(outerR, a2), pt(outerR, a3), pt(rootR, a4))
  }

  return `M ${points.join(' L ')} Z`
}

function MechanicalGear({
  size = 330,
  teeth = 12,
  outerR = 92,
  rootR = 74,
  phaseDeg = 0,
  className = '',
  goldOpacity = 0.28,
  strokeOpacity = 0.92,
  theme = 'dark',
}: MechanicalGearProps) {
  const isCream = theme === 'cream'
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const gearPath = buildGearPath(outerR, rootR, teeth, phaseDeg)
  const spokes = teeth >= 12 ? 6 : teeth >= 10 ? 5 : 4
  const rimR = rootR - 11
  const innerR = rootR - 23
  const hubR = Math.max(16, Math.round(innerR * 0.48))
  const boreR = Math.max(5.5, Math.round(hubR * 0.3))
  const boltR = Math.round(hubR * 0.78)

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}-gear-fill`} x1="0%" y1="0%" x2="100%" y2="100%">
          {isCream ? (
            <>
              <stop offset="0%" stopColor="#FFFCF4" stopOpacity="0.96" />
              <stop offset="55%" stopColor="#F0E9D8" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#E1D8C4" stopOpacity="0.86" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#2A2C27" stopOpacity="0.82" />
              <stop offset="52%" stopColor="#1B1C1B" stopOpacity="0.76" />
              <stop offset="100%" stopColor="#121312" stopOpacity="0.72" />
            </>
          )}
        </linearGradient>
        <linearGradient id={`${id}-gear-stroke`} x1="0%" y1="0%" x2="100%" y2="100%">
          {isCream ? (
            <>
              <stop offset="0%" stopColor="#181818" stopOpacity="0.82" />
              <stop offset="60%" stopColor="#2B2A26" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#181818" stopOpacity="0.78" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#EBCB45" stopOpacity={Math.min(0.68, goldOpacity * 1.9)} />
              <stop offset="45%" stopColor="#888B70" stopOpacity={strokeOpacity * 0.72} />
              <stop offset="100%" stopColor="#53574F" stopOpacity={strokeOpacity * 0.78} />
            </>
          )}
        </linearGradient>
      </defs>

      <path
        d={gearPath}
        fill={`url(#${id}-gear-fill)`}
        stroke={`url(#${id}-gear-stroke)`}
        strokeWidth={isCream ? '1.65' : '1.45'}
        strokeLinejoin="round"
      />
      <circle
        cx="100"
        cy="100"
        r={rimR}
        stroke={isCream ? '#F4C542' : '#EBCB45'}
        strokeOpacity={isCream ? 0.92 : goldOpacity}
        strokeWidth={isCream ? '1.6' : '1.1'}
        strokeDasharray="6 6"
      />
      <circle
        cx="100"
        cy="100"
        r={innerR}
        fill={isCream ? '#F8F5EB' : '#101110'}
        fillOpacity={isCream ? 0.85 : 0.62}
        stroke={isCream ? '#181818' : '#3F423C'}
        strokeOpacity={isCream ? 0.52 : 0.82}
        strokeWidth={isCream ? '1.3' : '1.2'}
      />
      {Array.from({ length: spokes }).map((_, idx) => {
        const angle = (phaseDeg * Math.PI) / 180 + (idx * Math.PI * 2) / spokes
        const x1 = (100 + hubR * Math.cos(angle)).toFixed(2)
        const y1 = (100 + hubR * Math.sin(angle)).toFixed(2)
        const x2 = (100 + innerR * Math.cos(angle)).toFixed(2)
        const y2 = (100 + innerR * Math.sin(angle)).toFixed(2)
        return (
          <line
            key={idx}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={isCream ? '#DDD6C6' : '#3A3D38'}
            strokeOpacity={isCream ? 0.95 : 0.9}
            strokeWidth="4.2"
            strokeLinecap="round"
          />
        )
      })}
      {isCream &&
        Array.from({ length: spokes }).map((_, idx) => {
          const angle = (phaseDeg * Math.PI) / 180 + (idx * Math.PI * 2) / spokes
          const x1 = (100 + hubR * Math.cos(angle)).toFixed(2)
          const y1 = (100 + hubR * Math.sin(angle)).toFixed(2)
          const x2 = (100 + innerR * Math.cos(angle)).toFixed(2)
          const y2 = (100 + innerR * Math.sin(angle)).toFixed(2)
          return (
            <line
              key={`ink-${idx}`}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="#181818"
              strokeOpacity="0.28"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          )
        })}
      <circle
        cx="100"
        cy="100"
        r={hubR}
        fill={isCream ? '#FFFCF4' : '#1B1C1B'}
        fillOpacity="0.96"
        stroke={isCream ? '#181818' : '#53574F'}
        strokeOpacity={isCream ? 0.78 : 1}
        strokeWidth="1.4"
      />
      <circle
        cx="100"
        cy="100"
        r={Math.round(hubR * 0.56)}
        stroke={isCream ? '#F4C542' : '#EBCB45'}
        strokeOpacity={isCream ? 0.98 : Math.min(0.62, goldOpacity * 1.6)}
        strokeWidth={isCream ? '1.8' : '1.1'}
      />
      {/* Hub fastener dots for mechanical detail */}
      {Array.from({ length: 4 }).map((_, idx) => {
        const angle = (phaseDeg * Math.PI) / 180 + (idx * Math.PI) / 2
        const bx = (100 + boltR * Math.cos(angle)).toFixed(2)
        const by = (100 + boltR * Math.sin(angle)).toFixed(2)
        return (
          <circle
            key={idx}
            cx={bx}
            cy={by}
            r="1.6"
            fill={isCream ? '#181818' : '#A7A895'}
            fillOpacity={isCream ? 0.7 : 0.65}
          />
        )
      })}
      <circle
        cx="100"
        cy="100"
        r={boreR}
        fill={isCream ? '#F8F5EB' : '#101110'}
        stroke={isCream ? '#181818' : '#6E706A'}
        strokeOpacity={isCream ? 0.85 : 1}
        strokeWidth="1.25"
      />
    </svg>
  )
}

/**
 * Generous arrangement of 3D-looking metallic ball bearings, chamfered hex nuts,
 * and threaded hex bolts rendered with subtle metallic gradients and beveled edges.
 */
function BoxParts({ theme = 'dark' }: { theme?: IllustrationTheme }) {
  const isCream = theme === 'cream'
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const steel = `url(#${id}-steel)`
  const steelTop = `url(#${id}-steel-top)`
  const edge = `url(#${id}-edge)`
  const rimStroke = isCream ? '#181818' : `url(#${id}-gold-bevel)`
  const boreDark = isCream ? '#2D2B27' : '#0F100E'

  const parts = [
    // Back row (peeking clearly over rear rim inside the open box)
    { kind: 'bearing', x: 76, y: 54, angle: -15, scale: 1.48 },
    { kind: 'bolt', x: 109, y: 50, angle: -24, scale: 1.42 },
    { kind: 'nut', x: 138, y: 54, angle: 16, scale: 1.42 },
    // Middle row
    { kind: 'nut', x: 65, y: 74, angle: -12, scale: 1.45 },
    { kind: 'bolt', x: 96, y: 69, angle: 56, scale: 1.46 },
    { kind: 'bearing', x: 127, y: 71, angle: 14, scale: 1.56 },
    { kind: 'bolt', x: 152, y: 68, angle: -52, scale: 1.3 },
    // Front row (resting low inside the opening, clear of front flaps)
    { kind: 'bolt', x: 82, y: 86, angle: 66, scale: 1.32 },
    { kind: 'bearing', x: 105, y: 88, angle: -8, scale: 1.34 },
    { kind: 'nut', x: 130, y: 86, angle: 6, scale: 1.38 },
    { kind: 'nut', x: 148, y: 78, angle: -18, scale: 1.24 },
  ] as const

  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <linearGradient id={`${id}-steel`} x1="0%" y1="0%" x2="90%" y2="100%">
          {isCream ? (
            <>
              <stop offset="0%" stopColor="#FFFCF4" />
              <stop offset="35%" stopColor="#E6DFCF" />
              <stop offset="68%" stopColor="#CEC6B4" />
              <stop offset="100%" stopColor="#9A9486" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#F2F2ED" />
              <stop offset="28%" stopColor="#C9BB83" />
              <stop offset="52%" stopColor="#E0D5A9" />
              <stop offset="76%" stopColor="#777B69" />
              <stop offset="100%" stopColor="#555A48" />
            </>
          )}
        </linearGradient>
        <linearGradient id={`${id}-steel-top`} x1="0%" y1="0%" x2="100%" y2="100%">
          {isCream ? (
            <>
              <stop offset="0%" stopColor="#FFFCF4" />
              <stop offset="45%" stopColor="#EDE6D5" />
              <stop offset="80%" stopColor="#C5BEB0" />
              <stop offset="100%" stopColor="#9A9486" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#F2F2ED" stopOpacity="0.96" />
              <stop offset="38%" stopColor="#E0D5A9" />
              <stop offset="74%" stopColor="#9C9E98" />
              <stop offset="100%" stopColor="#5D6150" />
            </>
          )}
        </linearGradient>
        <linearGradient id={`${id}-edge`} x1="0%" y1="0%" x2="100%" y2="20%">
          {isCream ? (
            <>
              <stop offset="0%" stopColor="#62605A" />
              <stop offset="36%" stopColor="#B8B2A4" />
              <stop offset="72%" stopColor="#7D796E" />
              <stop offset="100%" stopColor="#4A4842" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#3B3F33" />
              <stop offset="32%" stopColor="#9C9E84" />
              <stop offset="68%" stopColor="#535846" />
              <stop offset="100%" stopColor="#262922" />
            </>
          )}
        </linearGradient>
        <linearGradient id={`${id}-gold-bevel`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#EBCB45" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#F2F2ED" stopOpacity="0.98" />
          <stop offset="100%" stopColor="#C9BB83" stopOpacity="0.82" />
        </linearGradient>
      </defs>

      {parts.map(({ kind, x, y, angle, scale }, index) => (
        <g key={index} transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`}>
          {kind === 'bearing' && (
            <>
              {/* Cylindrical outer race wall */}
              <path
                d="M-9.2 0 V3.6 A9.2 5.6 0 0 0 9.2 3.6 V0Z"
                fill={edge}
                stroke={isCream ? '#181818' : '#5D6150'}
                strokeWidth="0.68"
              />
              {/* Outer chamfered steel face */}
              <ellipse rx="9.2" ry="5.6" fill={steelTop} stroke={rimStroke} strokeWidth="0.85" />
              {/* Recessed ball race channel */}
              <ellipse
                rx="6.2"
                ry="3.8"
                fill={isCream ? '#4A4842' : '#3E4235'}
                stroke={isCream ? '#F4C542' : '#E0D5A9'}
                strokeWidth={isCream ? '0.75' : '0.65'}
              />
              {/* Recognizable steel bearing balls */}
              <circle cx="-5.0" cy="0" r="1.05" fill="#FFFCF4" stroke="none" />
              <circle cx="5.0" cy="0" r="1.05" fill="#FFFCF4" stroke="none" />
              <circle cx="0" cy="-3.0" r="1.05" fill="#FFFCF4" stroke="none" />
              <circle cx="0" cy="3.0" r="1.05" fill={isCream ? '#F4C542' : '#C9BB83'} stroke="none" />
              <circle cx="-3.5" cy="-2.2" r="0.95" fill={isCream ? '#EFE9DA' : '#E0D5A9'} stroke="none" />
              <circle cx="3.5" cy="-2.2" r="0.95" fill={isCream ? '#EFE9DA' : '#E0D5A9'} stroke="none" />
              <circle cx="-3.5" cy="2.2" r="0.9" fill="#C9C3B5" stroke="none" />
              <circle cx="3.5" cy="2.2" r="0.9" fill="#C9C3B5" stroke="none" />
              {/* Inner steel race ring */}
              <ellipse
                cy="0.3"
                rx="3.9"
                ry="2.4"
                fill={steel}
                stroke={isCream ? '#181818' : '#C9BB83'}
                strokeWidth="0.6"
              />
              {/* Deep hollow bore */}
              <ellipse
                cy="0.55"
                rx="2.35"
                ry="1.45"
                fill={boreDark}
                stroke={isCream ? '#62605A' : '#888B70'}
                strokeWidth="0.55"
              />
              {/* Specular rim bevel arcs */}
              <path
                d="M-7.5 -2.1 Q-3.8 -5.1 1.8 -4.6 M3.8 4.2 Q6.6 3.5 7.6 1.6"
                fill="none"
                stroke="#FFFCF4"
                strokeOpacity="0.92"
                strokeWidth="0.7"
              />
            </>
          )}

          {kind === 'nut' && (
            <>
              {/* 3D faceted side walls */}
              <path
                d="M-6.6 -1.1 L0 2.9 6.6 -1.1 V3.2 L0 7.2 -6.6 3.2Z"
                fill={edge}
                stroke={isCream ? '#181818' : '#5D6150'}
                strokeWidth="0.68"
              />
              {/* Right vertical facet slightly darker for 3D plane separation */}
              <polygon
                points="0,2.9 6.6,-1.1 6.6,3.2 0,7.2"
                fill={isCream ? '#181818' : '#2A2D24'}
                fillOpacity={isCream ? 0.25 : 0.45}
              />
              {/* Chamfered top hex face */}
              <path
                d="M-6.6 -1.1 L-3.3 -4.9 3.3 -4.9 6.6 -1.1 3.3 2.5 -3.3 2.5Z"
                fill={steel}
                stroke={rimStroke}
                strokeWidth="0.82"
              />
              {/* Recessed threaded bore */}
              <ellipse
                cy="-1.1"
                rx="2.9"
                ry="1.85"
                fill={boreDark}
                stroke={isCream ? '#181818' : '#9C9E84'}
                strokeWidth="0.65"
              />
              <path
                d="M-2.2 -0.5 A2.4 1.2 0 0 0 2.2 -0.5"
                fill="none"
                stroke={isCream ? '#F4C542' : '#C9BB83'}
                strokeOpacity={isCream ? 0.85 : 0.65}
                strokeWidth="0.58"
              />
              {/* Top chamfer highlight */}
              <path
                d="M-5.7 -1.8 L-3.0 -4.2 2.8 -4.2 M0 2.9 V6.6"
                stroke="#FFFCF4"
                strokeOpacity="0.88"
                strokeWidth="0.6"
                fill="none"
              />
            </>
          )}

          {kind === 'bolt' && (
            <>
              {/* Threaded cylindrical shaft */}
              <path
                d="M-2.9 -3.2 V9.8 Q0 11.8 2.9 9.8 V-3.2Z"
                fill={edge}
                stroke={isCream ? '#181818' : '#A7A895'}
                strokeWidth="0.68"
              />
              {/* Crisp angled thread ridges */}
              <path
                d="M-2.7 0.2 L2.7 1.8 M-2.7 2.5 L2.7 4.1 M-2.7 4.8 L2.7 6.4 M-2.7 7.1 L2.7 8.7 M-2.1 9.3 L2.1 10.6"
                stroke={isCream ? '#FFFCF4' : '#E0D5A9'}
                strokeOpacity="0.92"
                strokeWidth="0.72"
              />
              {/* Hex head vertical faces */}
              <path
                d="M-6.4 -6.8 L-3.2 -3.3 3.2 -3.3 6.4 -6.8 V-3.0 L3.2 0.4 -3.2 0.4 -6.4 -3.0Z"
                fill={edge}
                stroke={isCream ? '#181818' : '#6E735A'}
                strokeWidth="0.7"
              />
              <polygon
                points="3.2,-3.3 6.4,-6.8 6.4,-3.0 3.2,0.4"
                fill={isCream ? '#181818' : '#2A2D24'}
                fillOpacity={isCream ? 0.22 : 0.4}
              />
              {/* Beveled hex head crown */}
              <path
                d="M-6.4 -6.8 L-3.2 -10.2 3.2 -10.2 6.4 -6.8 3.2 -3.6 -3.2 -3.6Z"
                fill={isCream ? '#F4C542' : steelTop}
                fillOpacity={isCream ? 0.92 : 1}
                stroke={rimStroke}
                strokeWidth="0.82"
              />
              {/* Specular crown bevel highlight */}
              <path
                d="M-5.2 -7.4 L-2.6 -9.5 2.5 -9.5"
                stroke="#FFFCF4"
                strokeOpacity="0.92"
                strokeWidth="0.65"
                fill="none"
              />
            </>
          )}
        </g>
      ))}
    </g>
  )
}

/**
 * Hero foreground illustration: large open isometric cardboard box (~214px wide on desktop)
 * with clearly unfolded flaps, beveled cardboard lips, and generous 3D hardware inside.
 */
function OpenBox({
  className = '',
  theme = 'dark',
}: {
  className?: string
  theme?: IllustrationTheme
}) {
  const isCream = theme === 'cream'
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const stroke = isCream ? '#181818' : '#EBCB45'
  const accent = isCream ? '#F4C542' : '#EBCB45'

  return (
    <svg
      viewBox="0 0 220 182"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}-flap-l`} x1="0%" y1="0%" x2="100%" y2="100%">
          {isCream ? (
            <>
              <stop offset="0%" stopColor="#FFFCF4" />
              <stop offset="100%" stopColor="#ECE4D2" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#32352E" />
              <stop offset="100%" stopColor="#1E201C" />
            </>
          )}
        </linearGradient>
        <linearGradient id={`${id}-flap-r`} x1="100%" y1="0%" x2="0%" y2="100%">
          {isCream ? (
            <>
              <stop offset="0%" stopColor="#F5EFE0" />
              <stop offset="100%" stopColor="#E1D8C3" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#2A2D27" />
              <stop offset="100%" stopColor="#181A17" />
            </>
          )}
        </linearGradient>
        <linearGradient id={`${id}-wall-l`} x1="0%" y1="0%" x2="0%" y2="100%">
          {isCream ? (
            <>
              <stop offset="0%" stopColor="#F6F0E1" />
              <stop offset="100%" stopColor="#E2D9C4" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#282B25" />
              <stop offset="100%" stopColor="#161815" />
            </>
          )}
        </linearGradient>
        <linearGradient id={`${id}-wall-r`} x1="0%" y1="0%" x2="0%" y2="100%">
          {isCream ? (
            <>
              <stop offset="0%" stopColor="#E6DEC9" />
              <stop offset="100%" stopColor="#CFC5AE" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#1D1F1B" />
              <stop offset="100%" stopColor="#111210" />
            </>
          )}
        </linearGradient>
        <linearGradient id={`${id}-interior`} x1="50%" y1="0%" x2="50%" y2="100%">
          {isCream ? (
            <>
              <stop offset="0%" stopColor="#5C5850" />
              <stop offset="100%" stopColor="#857F73" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#0C0D0C" />
              <stop offset="100%" stopColor="#1A1C18" />
            </>
          )}
        </linearGradient>
      </defs>

      {/* Rear-left unfolded cardboard flap */}
      <polygon
        points="42,74 110,40 90,10 22,44"
        fill={`url(#${id}-flap-l)`}
        stroke={stroke}
        strokeOpacity={isCream ? 0.88 : 0.72}
        strokeWidth={isCream ? '1.65' : '1.45'}
        strokeLinejoin="round"
      />
      <line
        x1="25"
        y1="43.5"
        x2="89"
        y2="12"
        stroke={isCream ? '#FFFCF4' : '#F2F2ED'}
        strokeOpacity={isCream ? 0.85 : 0.28}
        strokeWidth="1.1"
      />

      {/* Rear-right unfolded cardboard flap */}
      <polygon
        points="110,40 178,74 198,44 130,10"
        fill={`url(#${id}-flap-r)`}
        stroke={stroke}
        strokeOpacity={isCream ? 0.84 : 0.68}
        strokeWidth={isCream ? '1.65' : '1.45'}
        strokeLinejoin="round"
      />
      <line
        x1="131"
        y1="12"
        x2="195"
        y2="43.5"
        stroke={isCream ? '#FFFCF4' : '#F2F2ED'}
        strokeOpacity={isCream ? 0.68 : 0.2}
        strokeWidth="1"
      />

      {/* Hollow recessed interior walls */}
      <polygon
        points="42,74 110,40 178,74 110,108"
        fill={`url(#${id}-interior)`}
        stroke={isCream ? '#181818' : '#464A41'}
        strokeOpacity={isCream ? 0.7 : 1}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <line
        x1="110"
        y1="40"
        x2="110"
        y2="96"
        stroke={isCream ? '#3B3832' : '#363932'}
        strokeWidth="1.1"
      />
      <path
        d="M58 82 L110 56 L162 82"
        stroke={isCream ? '#47433B' : '#262923'}
        strokeWidth="1"
      />

      {/* Generous pile of 3D bearings, hex nuts and threaded bolts */}
      <BoxParts theme={theme} />

      {/* Exterior front-left wall */}
      <polygon
        points="42,74 110,108 110,164 42,130"
        fill={`url(#${id}-wall-l)`}
        stroke={stroke}
        strokeOpacity={isCream ? 0.9 : 0.76}
        strokeWidth={isCream ? '1.75' : '1.55'}
        strokeLinejoin="round"
      />
      {/* Beveled left edge highlight */}
      <line
        x1="44.2"
        y1="77"
        x2="44.2"
        y2="128.5"
        stroke="#FFFCF4"
        strokeOpacity={isCream ? 0.7 : 0.18}
        strokeWidth="1.1"
      />
      {/* Minimalist industrial handling stencil on left wall */}
      <g opacity={isCream ? 0.85 : 0.42} stroke={isCream ? '#181818' : accent} strokeWidth="1.15">
        <rect
          x="53"
          y="102"
          width="18"
          height="12"
          rx="1"
          fill={isCream ? '#F4C542' : 'none'}
          fillOpacity={isCream ? 0.82 : 0}
          strokeOpacity="0.8"
        />
        <line x1="56" y1="106" x2="68" y2="106" strokeOpacity="0.78" />
        <line x1="56" y1="110" x2="64" y2="110" strokeOpacity="0.6" />
      </g>

      {/* Exterior front-right wall */}
      <polygon
        points="178,74 110,108 110,164 178,130"
        fill={`url(#${id}-wall-r)`}
        stroke={stroke}
        strokeOpacity={isCream ? 0.86 : 0.62}
        strokeWidth={isCream ? '1.75' : '1.55'}
        strokeLinejoin="round"
      />
      {/* Crisp center corner bevel highlight */}
      <line
        x1="110"
        y1="109.2"
        x2="110"
        y2="162.5"
        stroke={accent}
        strokeOpacity={isCream ? 0.92 : 0.42}
        strokeWidth={isCream ? '1.6' : '1.1'}
      />
      {/* Minimal vertical arrow stencil on right wall */}
      <g
        opacity={isCream ? 0.68 : 0.34}
        stroke={isCream ? '#181818' : '#C9BB83'}
        strokeWidth="1.15"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <line x1="154" y1="126" x2="154" y2="110" />
        <polyline points="150,114 154,110 158,114" fill="none" />
        <line x1="162" y1="122" x2="162" y2="106" />
        <polyline points="158,110 162,106 166,110" fill="none" />
        <line x1="149" y1="130" x2="166" y2="122" />
      </g>

      {/* Front-left unfolded flap */}
      <polygon
        points="42,74 110,108 88,136 20,102"
        fill={`url(#${id}-flap-l)`}
        stroke={stroke}
        strokeOpacity={isCream ? 0.92 : 0.88}
        strokeWidth={isCream ? '1.75' : '1.5'}
        strokeLinejoin="round"
      />
      <line
        x1="22.5"
        y1="101.2"
        x2="87"
        y2="133.4"
        stroke={isCream ? '#F4C542' : '#F2F2ED'}
        strokeOpacity={isCream ? 0.72 : 0.24}
        strokeWidth={isCream ? '1.3' : '1'}
      />

      {/* Front-right unfolded flap */}
      <polygon
        points="178,74 110,108 132,136 200,102"
        fill={`url(#${id}-flap-r)`}
        stroke={stroke}
        strokeOpacity={isCream ? 0.88 : 0.8}
        strokeWidth={isCream ? '1.75' : '1.5'}
        strokeLinejoin="round"
      />
      <line
        x1="133"
        y1="133.4"
        x2="197.5"
        y2="101.2"
        stroke={isCream ? '#FFFCF4' : '#F2F2ED'}
        strokeOpacity={isCream ? 0.6 : 0.16}
        strokeWidth="1"
      />
    </svg>
  )
}

function ClosedBox({
  className = '',
  strokeOpacity = 0.64,
  showTape = true,
  showLabel = false,
  theme = 'dark',
}: {
  className?: string
  strokeOpacity?: number
  showTape?: boolean
  showLabel?: boolean
  theme?: IllustrationTheme
}) {
  const isCream = theme === 'cream'
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const stroke = isCream ? '#181818' : '#EBCB45'
  const op = isCream ? 0.88 : strokeOpacity

  return (
    <svg
      viewBox="0 0 96 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}-top`} x1="0%" y1="0%" x2="100%" y2="100%">
          {isCream ? (
            <>
              <stop offset="0%" stopColor="#FFFCF4" />
              <stop offset="100%" stopColor="#EFE8D8" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#2F322C" />
              <stop offset="100%" stopColor="#1D1F1B" />
            </>
          )}
        </linearGradient>
        <linearGradient id={`${id}-left`} x1="0%" y1="0%" x2="0%" y2="100%">
          {isCream ? (
            <>
              <stop offset="0%" stopColor="#F2EBDC" />
              <stop offset="100%" stopColor="#DFD6C2" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#242621" />
              <stop offset="100%" stopColor="#141513" />
            </>
          )}
        </linearGradient>
        <linearGradient id={`${id}-right`} x1="0%" y1="0%" x2="0%" y2="100%">
          {isCream ? (
            <>
              <stop offset="0%" stopColor="#E4DCC8" />
              <stop offset="100%" stopColor="#CEC4AE" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#1B1C19" />
              <stop offset="100%" stopColor="#0F100E" />
            </>
          )}
        </linearGradient>
      </defs>

      <polygon
        points="48,12 86,31 48,50 10,31"
        fill={`url(#${id}-top)`}
        stroke={stroke}
        strokeOpacity={op}
        strokeWidth={isCream ? '1.6' : '1.35'}
        strokeLinejoin="round"
      />
      <polygon
        points="10,31 48,50 48,86 10,67"
        fill={`url(#${id}-left)`}
        stroke={stroke}
        strokeOpacity={isCream ? 0.86 : op * 0.85}
        strokeWidth={isCream ? '1.6' : '1.35'}
        strokeLinejoin="round"
      />
      <polygon
        points="86,31 48,50 48,86 86,67"
        fill={`url(#${id}-right)`}
        stroke={stroke}
        strokeOpacity={isCream ? 0.82 : op * 0.7}
        strokeWidth={isCream ? '1.6' : '1.35'}
        strokeLinejoin="round"
      />
      {/* Bevel highlights along top ridge and vertical front seam */}
      <line
        x1="12.5"
        y1="30.8"
        x2="48"
        y2="13.8"
        stroke="#FFFCF4"
        strokeOpacity={isCream ? 0.85 : 0.24}
        strokeWidth="1.05"
      />
      <line
        x1="48"
        y1="51.2"
        x2="48"
        y2="84.5"
        stroke={isCream ? '#F4C542' : '#EBCB45'}
        strokeOpacity={isCream ? 0.8 : 0.34}
        strokeWidth={isCream ? '1.35' : '0.95'}
      />

      {showTape && (
        <>
          <polygon
            points="25,23.5 33,19.5 71,38.5 63,42.5"
            fill={isCream ? '#F4C542' : '#EBCB45'}
            fillOpacity={isCream ? 0.58 : 0.1}
            stroke={isCream ? '#181818' : '#EBCB45'}
            strokeOpacity={isCream ? 0.5 : op * 0.48}
            strokeWidth="0.85"
          />
          <polygon
            points="63,42.5 71,38.5 71,52 63,56"
            fill={isCream ? '#F4C542' : '#EBCB45'}
            fillOpacity={isCream ? 0.46 : 0.08}
            stroke={isCream ? '#181818' : '#EBCB45'}
            strokeOpacity={isCream ? 0.45 : op * 0.4}
            strokeWidth="0.85"
          />
        </>
      )}

      {showLabel && (
        <g opacity={isCream ? 0.82 : 0.52} stroke={isCream ? '#181818' : '#C9BB83'} strokeWidth="0.95">
          <polygon
            points="18,46 34,54 34,63 18,55"
            fill={isCream ? '#FFFCF4' : '#101110'}
            fillOpacity={isCream ? 0.92 : 0.55}
          />
          <line x1="21" y1="50" x2="31" y2="55" />
          <line x1="21" y1="53.5" x2="28" y2="57" strokeOpacity="0.65" />
        </g>
      )}
    </svg>
  )
}

/**
 * Combination spanner (~158px wide on desktop) with a clearly recognizable
 * 12-point ring/box end on the left, beveled I-beam shaft, and angled open jaw on the right.
 */
function ToolSpanner({
  className = '',
  theme = 'dark',
}: {
  className?: string
  theme?: IllustrationTheme
}) {
  const isCream = theme === 'cream'
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')

  return (
    <svg
      viewBox="0 0 168 58"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}-body`} x1="0%" y1="0%" x2="0%" y2="100%">
          {isCream ? (
            <>
              <stop offset="0%" stopColor="#FFFCF4" />
              <stop offset="48%" stopColor="#EBE4D4" />
              <stop offset="100%" stopColor="#CFC7B4" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#383B33" />
              <stop offset="48%" stopColor="#222420" />
              <stop offset="100%" stopColor="#141513" />
            </>
          )}
        </linearGradient>
        <linearGradient id={`${id}-rim`} x1="0%" y1="0%" x2="100%" y2="0%">
          {isCream ? (
            <>
              <stop offset="0%" stopColor="#181818" stopOpacity="0.92" />
              <stop offset="50%" stopColor="#2E2C28" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#181818" stopOpacity="0.94" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#EBCB45" stopOpacity="0.72" />
              <stop offset="50%" stopColor="#C9BB83" stopOpacity="0.68" />
              <stop offset="100%" stopColor="#EBCB45" stopOpacity="0.76" />
            </>
          )}
        </linearGradient>
      </defs>

      {/* Main combination wrench silhouette */}
      <path
        d="M36 21.5 L121 21.5 Q128 11 141.5 11.5 Q150.5 12 156.5 17.5 L143.5 23.2 Q139.8 25 140.5 29 Q141.5 33.2 145.6 34.2 L158.8 30.8 Q158.5 39.8 148.5 45.2 Q135.5 51.5 123 36.5 L36 36.5 A14.5 14.5 0 1 1 36 21.5 Z"
        fill={`url(#${id}-body)`}
        stroke={`url(#${id}-rim)`}
        strokeWidth={isCream ? '1.8' : '1.5'}
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* Ring/box-end inner 12-point collar */}
      <circle
        cx="24"
        cy="29"
        r="9.4"
        fill={isCream ? '#F4C542' : '#121312'}
        fillOpacity={isCream ? 0.25 : 1}
        stroke={isCream ? '#181818' : '#C9BB83'}
        strokeOpacity={isCream ? 0.78 : 0.72}
        strokeWidth="1.25"
      />
      <polygon
        points="24,21.5 27.8,22.5 30.5,25.2 31.5,29 30.5,32.8 27.8,35.5 24,36.5 20.2,35.5 17.5,32.8 16.5,29 17.5,25.2 20.2,22.5"
        fill={isCream ? '#F8F5EB' : '#101110'}
        stroke={isCream ? '#181818' : '#EBCB45'}
        strokeOpacity={isCream ? 0.85 : 0.58}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <circle
        cx="24"
        cy="29"
        r="12.2"
        stroke={isCream ? '#FFFCF4' : '#F2F2ED'}
        strokeOpacity={isCream ? 0.65 : 0.16}
        strokeWidth="0.9"
      />

      {/* Recessed I-beam handle channel */}
      <rect
        x="43"
        y="25.2"
        width="72"
        height="7.6"
        rx="3.8"
        fill={isCream ? '#F4C542' : '#151614'}
        fillOpacity={isCream ? 0.32 : 1}
        stroke={isCream ? '#181818' : '#6E735A'}
        strokeOpacity={isCream ? 0.55 : 0.72}
        strokeWidth="1"
      />
      <line
        x1="42"
        y1="23.2"
        x2="117"
        y2="23.2"
        stroke="#FFFCF4"
        strokeOpacity={isCream ? 0.88 : 0.28}
        strokeWidth="1"
      />
      <line
        x1="42"
        y1="34.8"
        x2="117"
        y2="34.8"
        stroke={isCream ? '#9A9486' : '#EBCB45'}
        strokeOpacity={isCream ? 0.5 : 0.32}
        strokeWidth="0.85"
      />

      {/* Open jaw flat bevel highlights */}
      <path
        d="M126 19.2 Q137.5 12.2 151.5 16.8"
        stroke="#FFFCF4"
        strokeOpacity={isCream ? 0.85 : 0.3}
        strokeWidth="1"
        strokeLinecap="round"
      />
      <path
        d="M142.8 24.4 L154 19.6"
        stroke={isCream ? '#F4C542' : '#EBCB45'}
        strokeOpacity={isCream ? 0.95 : 0.55}
        strokeWidth={isCream ? '1.6' : '0.9'}
      />
    </svg>
  )
}

/**
 * Industrial flathead screwdriver (~174px wide on desktop) with a textured fluted handle,
 * knurled collar, polished steel shaft, and clearly visible wedge tip.
 */
function ToolScrewdriver({
  className = '',
  theme = 'dark',
}: {
  className?: string
  theme?: IllustrationTheme
}) {
  const isCream = theme === 'cream'
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')

  return (
    <svg
      viewBox="0 0 184 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${id}-handle`} x1="0%" y1="0%" x2="0%" y2="100%">
          {isCream ? (
            <>
              <stop offset="0%" stopColor="#F9D568" />
              <stop offset="35%" stopColor="#F4C542" />
              <stop offset="78%" stopColor="#DDA929" />
              <stop offset="100%" stopColor="#B88B1F" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#343730" />
              <stop offset="32%" stopColor="#222420" />
              <stop offset="72%" stopColor="#161715" />
              <stop offset="100%" stopColor="#242721" />
            </>
          )}
        </linearGradient>
        <linearGradient id={`${id}-shaft`} x1="0%" y1="0%" x2="0%" y2="100%">
          {isCream ? (
            <>
              <stop offset="0%" stopColor="#FFFCF4" />
              <stop offset="48%" stopColor="#CFC9BB" />
              <stop offset="100%" stopColor="#7C776D" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#E0D5A9" stopOpacity="0.88" />
              <stop offset="45%" stopColor="#888B70" stopOpacity="0.82" />
              <stop offset="100%" stopColor="#3B3F33" stopOpacity="0.9" />
            </>
          )}
        </linearGradient>
      </defs>

      {/* Contoured ergonomic handle body */}
      <path
        d="M12 12 C12 9 20 8.5 34 9.5 C46 10.5 54 13.5 64 13.5 L68 11 C72 10.5 76 12.5 76 24 C76 35.5 72 37.5 68 37 L64 34.5 C54 34.5 46 37.5 34 38.5 C20 39.5 12 39 12 36 C7.5 32.5 7.5 15.5 12 12 Z"
        fill={`url(#${id}-handle)`}
        stroke={isCream ? '#181818' : '#EBCB45'}
        strokeOpacity={isCream ? 0.92 : 0.72}
        strokeWidth={isCream ? '1.75' : '1.45'}
        strokeLinejoin="round"
      />

      {/* Hanging eye hole near butt cap */}
      <circle
        cx="15"
        cy="24"
        r="2.8"
        fill={isCream ? '#F8F5EB' : '#101110'}
        stroke={isCream ? '#181818' : '#A7A895'}
        strokeOpacity={isCream ? 0.8 : 0.6}
        strokeWidth="1.05"
      />

      {/* Accent grip band */}
      <rect
        x="22"
        y="9.8"
        width="5"
        height="28.4"
        rx="1"
        fill={isCream ? '#181818' : '#EBCB45'}
        fillOpacity={isCream ? 0.86 : 0.18}
        stroke={isCream ? '#181818' : '#EBCB45'}
        strokeOpacity={isCream ? 0.9 : 0.52}
        strokeWidth="0.9"
      />

      {/* Longitudinal fluted grip grooves */}
      <line
        x1="30"
        y1="15.2"
        x2="59"
        y2="15.8"
        stroke="#FFFCF4"
        strokeOpacity={isCream ? 0.65 : 0.24}
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <line
        x1="29"
        y1="20.6"
        x2="60"
        y2="20.6"
        stroke={isCream ? '#181818' : '#101110'}
        strokeOpacity={isCream ? 0.55 : 0.75}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <line
        x1="29"
        y1="21.4"
        x2="60"
        y2="21.4"
        stroke={isCream ? '#FFFCF4' : '#EBCB45'}
        strokeOpacity={isCream ? 0.42 : 0.24}
        strokeWidth="0.7"
        strokeLinecap="round"
      />
      <line
        x1="29"
        y1="27.4"
        x2="60"
        y2="27.4"
        stroke={isCream ? '#181818' : '#101110'}
        strokeOpacity={isCream ? 0.55 : 0.75}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <line
        x1="29"
        y1="28.2"
        x2="60"
        y2="28.2"
        stroke={isCream ? '#FFFCF4' : '#EBCB45'}
        strokeOpacity={isCream ? 0.35 : 0.2}
        strokeWidth="0.7"
        strokeLinecap="round"
      />
      <line
        x1="30"
        y1="32.8"
        x2="59"
        y2="32.2"
        stroke={isCream ? '#8F6A14' : '#C9BB83'}
        strokeOpacity={isCream ? 0.55 : 0.26}
        strokeWidth="1"
        strokeLinecap="round"
      />

      {/* Cross-hatched knurl ticks on bolster collar */}
      <g stroke={isCream ? '#181818' : '#EBCB45'} strokeOpacity={isCream ? 0.65 : 0.46} strokeWidth="0.9">
        <line x1="69" y1="14" x2="72.5" y2="17.5" />
        <line x1="69" y1="19" x2="73" y2="23" />
        <line x1="69" y1="24" x2="73" y2="28" />
        <line x1="69" y1="29" x2="73" y2="33" />
      </g>

      {/* Metal ferrule collar */}
      <rect
        x="76"
        y="17.5"
        width="9"
        height="13"
        rx="1.5"
        fill={isCream ? '#DDD6C6' : '#2C2F28'}
        stroke={isCream ? '#181818' : '#C9BB83'}
        strokeOpacity={isCream ? 0.9 : 0.74}
        strokeWidth="1.35"
      />
      <line
        x1="80.5"
        y1="18.2"
        x2="80.5"
        y2="29.8"
        stroke={isCream ? '#181818' : '#EBCB45'}
        strokeOpacity={isCream ? 0.45 : 0.38}
        strokeWidth="0.85"
      />

      {/* Round metallic shaft */}
      <rect
        x="85"
        y="21.4"
        width="74"
        height="5.2"
        fill={`url(#${id}-shaft)`}
        stroke={isCream ? '#181818' : '#C9BB83'}
        strokeOpacity={isCream ? 0.88 : 0.62}
        strokeWidth={isCream ? '1.25' : '0.95'}
      />
      <line
        x1="86"
        y1="22.8"
        x2="157"
        y2="22.8"
        stroke="#FFFCF4"
        strokeOpacity={isCream ? 0.85 : 0.52}
        strokeWidth="0.85"
      />

      {/* Clearly defined flathead wedge tip */}
      <polygon
        points="159,20.8 175,21.9 175,26.1 159,27.2"
        fill={isCream ? '#62605A' : '#3B3F33'}
        stroke={isCream ? '#181818' : '#EBCB45'}
        strokeOpacity={isCream ? 0.95 : 0.82}
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <line
        x1="160.5"
        y1="23.2"
        x2="173.8"
        y2="23.2"
        stroke={isCream ? '#F4C542' : '#F2F2ED'}
        strokeOpacity={isCream ? 0.85 : 0.48}
        strokeWidth="0.9"
      />
      <line
        x1="175"
        y1="22.2"
        x2="175"
        y2="25.8"
        stroke={isCream ? '#181818' : '#F2F2ED'}
        strokeOpacity="0.8"
        strokeWidth="1.05"
      />
    </svg>
  )
}

export function FloatingInventoryBoxes({ theme }: FloatingInventoryBoxesProps) {
  const { isLight } = useTheme()
  const resolvedTheme: IllustrationTheme = theme ?? (isLight ? 'cream' : 'dark')
  const isCream = resolvedTheme === 'cream'

  return (
    <div
      className="pointer-events-none absolute inset-0 hidden overflow-hidden lg:block"
      aria-hidden="true"
    >
      {/* 1. Upper-left corner: one large, slowly rotating gear partially cropped at edge */}
      <div
        className={`absolute -left-40 -top-28 xl:-left-36 xl:-top-24 2xl:-left-28 ${
          isCream ? 'opacity-92' : 'opacity-90'
        }`}
      >
        <MechanicalGear
          size={330}
          teeth={12}
          outerR={92}
          rootR={74}
          goldOpacity={0.28}
          strokeOpacity={0.9}
          theme={resolvedTheme}
          className="gear-spin-cw"
        />
      </div>

      {/* 2. Lower-left hero margin: cohesive group of 3 boxes (2 closed behind/beside + 1 large open foreground box) */}
      <div className="absolute bottom-[106px] left-2 h-[228px] w-[176px] opacity-75 lg:origin-bottom-left lg:scale-[0.76] xl:bottom-[104px] xl:left-5 xl:h-[268px] xl:w-[276px] xl:scale-100 xl:opacity-100 2xl:left-14">
        {/* Rear-left closed cardboard box (depth layer) */}
        <div className="iso-float-b absolute left-0 top-[6px] w-[86px] xl:left-0 xl:top-[12px] xl:w-[102px]">
          <ClosedBox strokeOpacity={0.62} showTape={true} showLabel={true} theme={resolvedTheme} />
        </div>

        {/* Rear-right closed cardboard box beside the open box */}
        <div className="iso-float-b absolute left-[94px] top-[34px] w-[72px] opacity-90 xl:left-[164px] xl:top-[44px] xl:w-[88px]">
          <ClosedBox strokeOpacity={0.56} showTape={true} showLabel={false} theme={resolvedTheme} />
        </div>

        {/* Main foreground illustration: large open box (214px wide on desktop xl+) filled with 3D metal hardware */}
        <div className="iso-float-a absolute bottom-0 left-[12px] w-[184px] xl:left-[18px] xl:w-[214px]">
          <OpenBox theme={resolvedTheme} />
        </div>
      </div>

      {/* 3. Right hero margin: enlarged spanner (~158px) and screwdriver (~174px) positioned separately */}
      <div className="iso-float-tool-a absolute right-4 top-[14%] w-[114px] opacity-72 xl:right-14 xl:top-[13%] xl:w-[158px] xl:opacity-96 2xl:right-24">
        <ToolSpanner theme={resolvedTheme} />
      </div>

      <div className="iso-float-tool-b absolute right-6 top-[38%] w-[124px] opacity-70 xl:right-16 xl:top-[36%] xl:w-[174px] xl:opacity-95 2xl:right-28">
        <ToolScrewdriver theme={resolvedTheme} />
      </div>

      {/* 4. Bottom-right corner: two mathematically meshed interlocking gears rotating slowly in opposite directions */}
      <div className="absolute bottom-[106px] -right-14 h-[280px] w-[300px] origin-bottom-right scale-[0.72] opacity-80 xl:bottom-[92px] xl:-right-8 xl:scale-100 xl:opacity-96 2xl:-right-4">
        {/* Small gear: 8 teeth, size 152px, pitchR = 63.84px, exact matching module & addendum/dedendum */}
        <div
          className="absolute"
          style={{ left: '-2px', top: '-6px', width: '152px', height: '152px' }}
        >
          <MechanicalGear
            size={152}
            teeth={8}
            outerR={95.8}
            rootR={69.3}
            phaseDeg={-0.5}
            goldOpacity={0.3}
            strokeOpacity={0.94}
            theme={resolvedTheme}
            className="gear-mesh-ccw"
          />
        </div>

        {/* Medium gear: 12 teeth, size 228px, pitchR = 95.76px, center distance = 161.84px at -140.0° */}
        <div
          className="absolute"
          style={{ left: '84px', top: '60px', width: '228px', height: '228px' }}
        >
          <MechanicalGear
            size={228}
            teeth={12}
            outerR={91.9}
            rootR={74.2}
            phaseDeg={-2}
            goldOpacity={0.32}
            strokeOpacity={0.95}
            theme={resolvedTheme}
            className="gear-mesh-cw"
          />
        </div>
      </div>
    </div>
  )
}
