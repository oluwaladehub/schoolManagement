export function WesleyBubblyLogo({ variant = 'light' }: { variant?: 'light' | 'dark' }) {
  const letters =
    variant === 'light'
      ? [
          { char: 'W', color: '#FFFFFF', rotate: '-6deg' },
          { char: 'e', color: '#FFE55C', rotate: '5deg' },
          { char: 's', color: '#39E75F', rotate: '-4deg' },
          { char: 'l', color: '#F9A8D4', rotate: '4deg' },
          { char: 'e', color: '#7DD3FC', rotate: '-5deg' },
          { char: 'y', color: '#FDE047', rotate: '5deg' },
        ]
      : [
          { char: 'W', color: '#651271', rotate: '-6deg' },
          { char: 'e', color: '#F59E0B', rotate: '5deg' },
          { char: 's', color: '#22C55E', rotate: '-4deg' },
          { char: 'l', color: '#EC4899', rotate: '4deg' },
          { char: 'e', color: '#0EA5E9', rotate: '-5deg' },
          { char: 'y', color: '#651271', rotate: '5deg' },
        ]

  return (
    <span className="hp-bubbly-logo" aria-hidden="true">
      {letters.map((item, idx) => (
        <span
          key={`${item.char}-${idx}`}
          style={{ color: item.color, transform: `rotate(${item.rotate})` }}
        >
          {item.char}
        </span>
      ))}
    </span>
  )
}

export function SparkleStarDoodle({ className = '' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M32 6C34 20 44 30 58 32C44 34 34 44 32 58C30 44 20 34 6 32C20 30 30 20 32 6Z"
        fill="#FFE55C"
        stroke="#2B0930"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path
        d="M32 15C33.2 23.5 39.5 29.8 48 31C39.5 32.2 33.2 38.5 32 47C30.8 38.5 24.5 32.2 16 31C24.5 29.8 30.8 23.5 32 15Z"
        fill="#FFF59D"
      />
    </svg>
  )
}

export function SunburstRaysDoodle({ className = '' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 88 88"
      fill="none"
      aria-hidden="true"
    >
      <path d="M18 36C24 22 30 14 38 8" stroke="#E0A96D" strokeWidth="6" strokeLinecap="round" />
      <path d="M28 48C42 36 56 26 70 22" stroke="#E0A96D" strokeWidth="6" strokeLinecap="round" />
      <path d="M36 64C52 58 66 56 80 58" stroke="#E0A96D" strokeWidth="6" strokeLinecap="round" />
    </svg>
  )
}

export function PinkRingDoodle({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 110 110" fill="none" aria-hidden="true">
      <circle cx="55" cy="55" r="38" stroke="#F8A5C2" strokeWidth="18" />
    </svg>
  )
}

export function GreenArcDoodle({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 90 90" fill="none" aria-hidden="true">
      <path
        d="M14 26C14 55 37 76 66 76"
        stroke="#39E75F"
        strokeWidth="12"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function OverlappingRingsDoodle({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 130 68" fill="none" aria-hidden="true">
      <circle cx="30" cy="34" r="24" stroke="#F49AC1" strokeWidth="2.4" />
      <circle cx="54" cy="34" r="24" stroke="#F49AC1" strokeWidth="2.4" />
      <circle cx="78" cy="34" r="24" stroke="#F49AC1" strokeWidth="2.4" />
      <circle cx="102" cy="34" r="24" stroke="#F49AC1" strokeWidth="2.4" />
    </svg>
  )
}

export function StarburstSealDoodle({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <path
        d="M60 6L69 20L85 11L87 28L105 27L99 43L116 49L104 61L116 74L99 80L105 96L87 95L85 112L69 103L60 117L51 103L35 112L33 95L15 96L21 80L4 74L16 61L4 49L21 43L15 27L33 28L35 11L51 20L60 6Z"
        fill="#82347A"
        opacity="0.72"
      />
    </svg>
  )
}

export function ZigzagSquiggleDoodle({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 120 36" fill="none" aria-hidden="true">
      <path
        d="M6 26L24 10L42 26L60 10L78 26L96 10L114 26"
        stroke="#B583B8"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function HeroZigzagDivider() {
  return (
    <svg
      className="hp-hero-zigzag"
      viewBox="0 0 1440 72"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M0,40 L45,8 L90,40 L135,8 L180,40 L225,8 L270,40 L315,8 L360,40 L405,8 L450,40 L495,8 L540,40 L585,8 L630,40 L675,8 L720,40 L765,8 L810,40 L855,8 L900,40 L945,8 L990,40 L1035,8 L1080,40 L1125,8 L1170,40 L1215,8 L1260,40 L1305,8 L1350,40 L1395,8 L1440,40 L1440,72 L0,72 Z"
        fill="#FFFFFF"
      />
    </svg>
  )
}
