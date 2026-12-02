export function PuPulseLogo({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="14" fill="#14532D" />
      <rect x="3" y="3" width="58" height="58" rx="11" stroke="#34D399" strokeOpacity="0.3" strokeWidth="2" />
      <path
        d="M11 35H21L26 20L34 45L40 28L44 35H53"
        stroke="#FFFFFF"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="52" cy="18" r="4" fill="#34D399" />
    </svg>
  );
}