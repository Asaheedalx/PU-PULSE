/**
 * PU-Pulse mark: four tally strokes (how votes are counted) struck through by
 * a pulse line in place of the fifth stroke.
 */
export function LogoMark({
  size = 22,
  pulse = 'var(--green)',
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
      viewBox="0 0 40 40"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <g stroke="currentColor" strokeWidth="4" strokeLinecap="square">
        <path d="M8 8v24M16 8v24M24 8v24M32 8v24" />
      </g>
      <path d="M3 26l8-3 6 6 8-17 5 8 7-2" fill="none" stroke={pulse} strokeWidth="4" />
    </svg>
  );
}

export function Brand({ pulse }: { pulse?: string }) {
  return (
    <span className="brand">
      <LogoMark pulse={pulse} />
      PU-PULSE
    </span>
  );
}

export function PuPulseLogo({
  className = 'h-8 w-8',
  pulse = '#5fd08f',
}: {
  className?: string;
  pulse?: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-md bg-[#15171a] text-white ${className}`}
      aria-hidden="true"
    >
      <LogoMark size={20} pulse={pulse} />
    </span>
  );
}
