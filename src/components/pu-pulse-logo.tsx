/**
 * Unified PU-Pulse mark: four subtle vote-tally strokes inside an INEC-green
 * rounded badge, crossed diagonally by a bold white heartbeat pulse acting as
 * the fifth tally stroke.
 */
export function LogoMark({
  size = 26,
  pulse = '#34D399',
  className,
}: {
  size?: number;
  pulse?: string;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
      focusable="false"
      style={{ flexShrink: 0, display: 'block' }}
    >
      <rect width="64" height="64" rx="14" fill="#14532D" />
      <rect
        x="3.5"
        y="3.5"
        width="57"
        height="57"
        rx="11"
        stroke={pulse}
        strokeOpacity="0.32"
        strokeWidth="2"
      />
      {/* Four vote-counting tally strokes (muted background layer) */}
      <g
        stroke="#A7F3D0"
        strokeOpacity="0.38"
        strokeWidth="4.5"
        strokeLinecap="round"
      >
        <path d="M17 15V49M27 15V49M37 15V49M47 15V49" />
      </g>
      {/* Green cutout halo keeps the pulse crisp where it crosses the tally bars */}
      <path
        d="M10 42L20 39L26 45L35 19L41 34L46 29L54 25"
        stroke="#14532D"
        strokeWidth="9.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Bold white pulse sweeping upward as the fifth tally stroke */}
      <path
        d="M10 42L20 39L26 45L35 19L41 34L46 29L54 25"
        stroke="#FFFFFF"
        strokeWidth="4.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Brand({ pulse }: { pulse?: string }) {
  return (
    <span className="brand">
      <LogoMark size={26} pulse={pulse} />
      PU-PULSE
    </span>
  );
}

export function PuPulseLogo({
  className = 'h-8 w-8',
  pulse = '#34D399',
}: {
  className?: string;
  pulse?: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg ${className}`}
      aria-hidden="true"
    >
      <LogoMark size={32} pulse={pulse} className="h-full w-full" />
    </span>
  );
}