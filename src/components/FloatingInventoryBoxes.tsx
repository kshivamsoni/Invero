import { useId } from 'react'

interface OpenBoxProps {
  className?: string
  size?: number
  strokeOpacity?: number
  withPart?: 'bearing' | 'bolt' | 'none'
}
interface MechanicalGearProps {
  size?: number
  teeth?: number
  className?: string
  goldOpacity?: number
}

function buildGearPath(outerR: number, rootR: number, teeth: number): string {
  const step = (Math.PI * 2) / teeth
  const points: string[] = []
  const cx = 100
  const cy = 100

  for (let i = 0; i < teeth; i++) {
    const base = i * step
    const a1 = base + step * 0.14
    const a2 = base + step * 0.28
    const a3 = base + step * 0.56
    const a4 = base + step * 0.70

    const pt = (r: number, a: number) =>
      `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`

    points.push(pt(rootR, a1), pt(outerR, a2), pt(outerR, a3), pt(rootR, a4))
  }

  return `M ${points.join(' L ')} Z`
}

function MechanicalGear({
  size = 320,
  teeth = 12,
  className = '',
  goldOpacity = 0.16,
}: MechanicalGearProps) {
  const gearPath = buildGearPath(92, 76, teeth)
  const spokes = teeth >= 12 ? 6 : 5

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
      <path
        d={gearPath}
        fill="#171817"
        fillOpacity="0.58"
        stroke="#2F322D"
        strokeOpacity="0.72"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle
        cx="100"
        cy="100"
        r="64"
        stroke="#EBCB45"
        strokeOpacity={goldOpacity}
        strokeWidth="0.9"
        strokeDasharray="6 6"
      />
      <circle
        cx="100"
        cy="100"
        r="52"
        fill="#101110"
        fillOpacity="0.45"
        stroke="#2D302B"
        strokeOpacity="0.6"
        strokeWidth="1"
      />
      {Array.from({ length: spokes }).map((_, idx) => {
        const angle = (idx * Math.PI * 2) / spokes
        const x1 = (100 + 24 * Math.cos(angle)).toFixed(2)
        const y1 = (100 + 24 * Math.sin(angle)).toFixed(2)
        const x2 = (100 + 52 * Math.cos(angle)).toFixed(2)
        const y2 = (100 + 52 * Math.sin(angle)).toFixed(2)
        return (
          <line
            key={idx}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="#323530"
            strokeOpacity="0.65"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        )
      })}
      <circle
        cx="100"
        cy="100"
        r="24"
        fill="#161716"
        fillOpacity="0.9"
        stroke="#363934"
        strokeWidth="1.1"
      />
      <circle
        cx="100"
        cy="100"
        r="14"
        stroke="#EBCB45"
        strokeOpacity={goldOpacity * 1.15}
        strokeWidth="0.9"
      />
      <circle cx="100" cy="100" r="6" fill="#101110" stroke="#363934" strokeWidth="1" />
    </svg>
  )
}

function BoxParts() {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const steel = `url(#${id}-steel)`
  const edge = `url(#${id}-edge)`
  const parts = [
    { kind: 'bearing', x: 46, y: 30, angle: -18, scale: 0.95 },
    { kind: 'nut', x: 64, y: 29, angle: 12, scale: 0.9 },
    { kind: 'bolt', x: 56, y: 31, angle: 55, scale: 0.8 },
    { kind: 'bearing', x: 73, y: 37, angle: 18, scale: 0.8 },
    { kind: 'nut', x: 38, y: 39, angle: -12, scale: 0.9 },
    { kind: 'bolt', x: 48, y: 39, angle: 62, scale: 0.85 },
    { kind: 'nut', x: 64, y: 43, angle: 8, scale: 0.95 },
    { kind: 'bolt', x: 53, y: 44, angle: -62, scale: 0.75 },
    { kind: 'nut', x: 48, y: 47, angle: 20, scale: 0.7 },
  ]

  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <linearGradient id={`${id}-steel`} x1="0%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="#F4EACB" />
          <stop offset="24%" stopColor="#A7A895" />
          <stop offset="45%" stopColor="#E0D5A9" />
          <stop offset="67%" stopColor="#777B69" />
          <stop offset="86%" stopColor="#C9BB83" />
          <stop offset="100%" stopColor="#656957" />
        </linearGradient>
        <linearGradient id={`${id}-edge`} x1="0%" y1="0%" x2="100%" y2="15%">
          <stop offset="0%" stopColor="#414638" />
          <stop offset="32%" stopColor="#888B70" />
          <stop offset="58%" stopColor="#4B5140" />
          <stop offset="100%" stopColor="#292D25" />
        </linearGradient>
      </defs>
      {parts.map(({ kind, x, y, angle, scale }, index) => (
        <g key={index} transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`}>
          <ellipse cx="1.4" cy="3.7" rx="7.6" ry="3.2" fill="#050605" opacity=".65" />
          {kind === 'bearing' && (
            <>
              <path d="M-7.6 0 V2.5 A7.6 4.8 0 0 0 7.6 2.5 V0Z" fill={edge} stroke="#535846" strokeWidth=".65" />
              <ellipse rx="7.6" ry="4.8" fill={steel} stroke="#D9C77D" strokeWidth=".8" />
              <ellipse rx="4.9" ry="3.1" fill="#555A48" stroke="#F0DEA0" strokeWidth=".65" />
              <ellipse cy=".45" rx="3.2" ry="1.9" fill="#11140F" stroke="#8D906F" strokeWidth=".6" />
              <path d="M-6.2 -1.8 Q-3.5 -4.4 1 -4 M3.6 3.6 Q5.5 3 6.4 1.5" fill="none" stroke="#FFF1B5" strokeWidth=".7" />
            </>
          )}
          {kind === 'nut' && (
            <>
              <path d="M-5.7 -1 L0 2.4 5.7 -1 V2.4 L0 5.8 -5.7 2.4Z" fill={edge} stroke="#6B7058" strokeWidth=".65" />
              <path d="M-5.7 -1 L-2.8 -4.2 2.8 -4.2 5.7 -1 2.8 2.1 -2.8 2.1Z" fill={steel} stroke="#D5C17B" strokeWidth=".75" />
              <ellipse cy="-1" rx="2.5" ry="1.6" fill="#171A13" stroke="#84866A" strokeWidth=".7" />
              <path d="M-5 -1.7 L-2.6 -3.7 2.3 -3.7 M0 2.4 V5.2" stroke="#ECE0A7" strokeWidth=".55" fill="none" />
            </>
          )}
          {kind === 'bolt' && (
            <>
              <path d="M-2.6 -3 V8 Q0 10 2.6 8 V-3Z" fill={edge} stroke="#A8A68A" strokeWidth=".7" />
              <path d="M-2.5 1 L2.5 2.5 M-2.5 3 L2.5 4.5 M-2.5 5 L2.5 6.5 M-2.2 7 L2 8.3" stroke="#D6C68D" strokeWidth=".7" />
              <path d="M-5.7 -6.3 L-2.8 -3 2.8 -3 5.7 -6.3 V-3 L2.8 .1 -2.8 .1 -5.7 -3Z" fill={edge} stroke="#777C62" strokeWidth=".7" />
              <path d="M-5.7 -6.3 L-2.8 -9.2 2.8 -9.2 5.7 -6.3 2.8 -3.6 -2.8 -3.6Z" fill={steel} stroke="#E1CF89" strokeWidth=".8" />
              <path d="M-4.7 -6.7 L-2.3 -8.6 2.2 -8.6" stroke="#FFF0AF" strokeWidth=".65" fill="none" />
            </>
          )}
        </g>
      ))}
    </g>
  )
}


function OpenBox({
  className = '',
  size = 90,
  strokeOpacity = 0.5,
  withPart = 'none',
}: OpenBoxProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 112 104"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Rear-left unfolded flap */}
      <polygon
        points="26,38 56,23 47,9 17,24"
        fill="#1D1F1C"
        fillOpacity="0.92"
        stroke="#EBCB45"
        strokeOpacity={strokeOpacity * 0.85}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      {/* Rear-right unfolded flap */}
      <polygon
        points="56,23 86,38 95,24 65,9"
        fill="#191B18"
        fillOpacity="0.92"
        stroke="#EBCB45"
        strokeOpacity={strokeOpacity * 0.78}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />

      {/* Hollow interior */}
      <polygon
        points="26,38 56,23 86,38 56,53"
        fill="#0B0C0B"
        fillOpacity="0.98"
        stroke="#2B2E29"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <line x1="56" y1="23" x2="56" y2="46" stroke="#2F322D" strokeWidth="0.9" />
      <path d="M36 43 L56 34 L76 43" stroke="#232522" strokeWidth="0.8" />

      {withPart === 'bearing' && <BoxParts />}

      {withPart === 'bolt' && (
        <g
          transform="translate(56, 35) rotate(22)"
          stroke="#C2C6BC"
          strokeOpacity={Math.min(0.88, strokeOpacity * 1.5)}
          strokeWidth="1.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polygon points="-5,-11 5,-11 7.5,-6.5 5,-2 -5,-2 -7.5,-6.5" fill="#1B1D1A" />
          <line x1="-3" y1="-2" x2="-3" y2="10" />
          <line x1="3" y1="-2" x2="3" y2="10" />
          <line x1="-3" y1="2" x2="3" y2="3" stroke="#EBCB45" strokeOpacity="0.65" />
          <line x1="-3" y1="5.5" x2="3" y2="6.5" stroke="#EBCB45" strokeOpacity="0.65" />
        </g>
      )}

      {/* Exterior front-left wall */}
      <polygon
        points="26,38 56,53 56,82 26,67"
        fill="#161716"
        fillOpacity="0.96"
        stroke="#EBCB45"
        strokeOpacity={strokeOpacity * 0.8}
        strokeWidth="1.15"
        strokeLinejoin="round"
      />
      {/* Exterior front-right wall */}
      <polygon
        points="86,38 56,53 56,82 86,67"
        fill="#111211"
        fillOpacity="0.97"
        stroke="#EBCB45"
        strokeOpacity={strokeOpacity * 0.65}
        strokeWidth="1.15"
        strokeLinejoin="round"
      />

      {/* Front-left unfolded flap */}
      <polygon
        points="26,38 56,53 45,67 15,52"
        fill="#1E201D"
        fillOpacity="0.94"
        stroke="#EBCB45"
        strokeOpacity={strokeOpacity}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      {/* Front-right unfolded flap */}
      <polygon
        points="86,38 56,53 67,67 97,52"
        fill="#181A17"
        fillOpacity="0.94"
        stroke="#EBCB45"
        strokeOpacity={strokeOpacity * 0.88}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
    </svg>
  )
}


interface ClosedBoxProps {
  className?: string
  size?: number
  strokeOpacity?: number
  showSeam?: boolean
}

function ClosedBox({
  className = '',
  size = 54,
  strokeOpacity = 0.44,
  showSeam = true,
}: ClosedBoxProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
      <polygon points="32,8 56,20 32,32 8,20" fill="#1E201E" fillOpacity="0.94" stroke="#EBCB45" strokeOpacity={strokeOpacity} strokeWidth="1.1" strokeLinejoin="round" />
      <polygon points="8,20 32,32 32,56 8,44" fill="#161716" fillOpacity="0.96" stroke="#EBCB45" strokeOpacity={strokeOpacity * 0.78} strokeWidth="1.1" strokeLinejoin="round" />
      <polygon points="56,20 32,32 32,56 56,44" fill="#111211" fillOpacity="0.97" stroke="#EBCB45" strokeOpacity={strokeOpacity * 0.62} strokeWidth="1.1" strokeLinejoin="round" />
      {showSeam && (
        <>
          <line x1="20" y1="14" x2="44" y2="26" stroke="#EBCB45" strokeOpacity={strokeOpacity * 0.45} strokeWidth="0.9" />
          <line x1="44" y1="26" x2="44" y2="34" stroke="#EBCB45" strokeOpacity={strokeOpacity * 0.32} strokeWidth="0.9" />
        </>
      )}
    </svg>
  )
}

export function FloatingInventoryBoxes() {
  return (
    <div className="pointer-events-none absolute inset-0 hidden overflow-hidden lg:block" aria-hidden="true">
      <div className="absolute -left-40 top-1/2 -translate-y-1/2 opacity-90 xl:-left-36 2xl:-left-28">
        <MechanicalGear size={340} teeth={12} goldOpacity={0.18} className="gear-spin-cw" />
      </div>
      <div className="absolute -right-36 top-[18%] opacity-85 xl:-right-32 2xl:-right-24">
        <MechanicalGear size={300} teeth={10} goldOpacity={0.15} className="gear-spin-ccw" />
      </div>
      <div className="iso-float-a absolute left-5 top-24 opacity-92 xl:left-12 2xl:left-20">
        <OpenBox size={92} strokeOpacity={0.5} withPart="bearing" />
      </div>
      <div className="iso-float-b absolute bottom-28 left-12 opacity-80 xl:left-24 2xl:left-32">
        <ClosedBox size={48} strokeOpacity={0.4} showSeam={true} />
      </div>
      <div className="iso-float-d absolute right-8 top-24 opacity-90 xl:right-16 2xl:right-24">
        <OpenBox size={86} strokeOpacity={0.48} withPart="bolt" />
      </div>
      <div className="iso-float-stack absolute bottom-20 right-6 opacity-90 xl:right-14 2xl:right-22">
        <svg width="104" height="112" viewBox="0 0 104 112" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <g stroke="#EBCB45" strokeWidth="1.1" strokeLinejoin="round">
            <polygon points="52,44 86,61 52,78 18,61" fill="#1E201E" strokeOpacity=".44" />
            <polygon points="18,61 52,78 52,106 18,89" fill="#161716" strokeOpacity=".34" />
            <polygon points="86,61 52,78 52,106 86,89" fill="#111211" strokeOpacity=".28" />
            <line x1="35" y1="52.5" x2="69" y2="69.5" strokeOpacity=".18" />
            <polygon points="52,14 78,27 52,40 26,27" fill="#222421" strokeOpacity=".52" />
            <polygon points="26,27 52,40 52,64 26,51" fill="#181A18" strokeOpacity=".38" />
            <polygon points="78,27 52,40 52,64 78,51" fill="#121312" strokeOpacity=".3" />
            <path d="M39 20.5 65 33.5 65 42" strokeOpacity=".22" />
          </g>
        </svg>
      </div>
    </div>
  )
}
