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

      {/* Industrial parts fill the carton behind its front flaps. */}
      {withPart === 'bearing' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          {[
            { x: 44, y: 32, angle: -18 },
            { x: 65, y: 32, angle: 15 },
            { x: 53, y: 42, angle: -8 },
          ].map(({ x, y, angle }) => (
            <g key={x} transform={`translate(${x} ${y}) rotate(${angle})`}>
              <ellipse cx="0" cy="2" rx="7.2" ry="4.7" fill="#24271F" stroke="#777B68" strokeWidth="1" />
              <ellipse cx="0" cy="0" rx="7.2" ry="4.7" fill="#303329" stroke="#EBCB45" strokeWidth="1" />
              <ellipse cx="0" cy="0" rx="3.1" ry="2" fill="#101110" stroke="#A6A991" strokeWidth=".8" />
              <path d="M-5 0h1 M4 0h1 M0 -3.6v.8 M0 2.8v.8" stroke="#EBCB45" strokeWidth="1" />
            </g>
          ))}
          {[
            { x: 36, y: 39, angle: 55 },
            { x: 71, y: 41, angle: -55 },
            { x: 58, y: 30, angle: 30 },
          ].map(({ x, y, angle }) => (
            <g key={x} transform={`translate(${x} ${y}) rotate(${angle}) scale(.65)`} stroke="#BFC3B4" strokeWidth="1.2">
              <path d="M-2.5 -1 V9 L0 11 2.5 9 V-1" fill="#303329" />
              <path d="M-5 -6 L-2.5 -9 H2.5 L5 -6 2.5 -2 H-2.5 Z" fill="#454839" />
              <path d="M-2.5 2 L2.5 4 M-2.5 6 L2.5 8" stroke="#EBCB45" />
            </g>
          ))}
          {[
            { x: 39, y: 44 },
            { x: 65, y: 46 },
            { x: 76, y: 36 },
          ].map(({ x, y }) => (
            <g key={x} transform={`translate(${x} ${y})`} stroke="#D3B95B" strokeWidth=".85">
              <path d="M-4.5 0 -2 -3 2 -3 4.5 0 4.5 2 -2 4 -4.5 2 Z" fill="#343729" />
              <path d="M-4.5 0 -2 -3 2 -3 4.5 0 2 2 -2 2 Z" fill="#52523A" />
              <ellipse cx="0" cy="-.4" rx="1.8" ry="1.2" fill="#101110" />
            </g>
          ))}
        </g>
      )}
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
