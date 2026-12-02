import { ImageResponse } from 'next/og';

export async function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#14532D',
        }}
      >
        <svg width="400" height="400" viewBox="0 0 64 64" fill="none">
          <rect x="4" y="4" width="56" height="56" rx="14" stroke="#34D399" strokeOpacity="0.35" strokeWidth="2.5" />
          <path
            d="M11 35H21L26 20L34 45L40 28L44 35H53"
            stroke="#FFFFFF"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="51" cy="18" r="4" fill="#34D399" />
        </svg>
      </div>
    ),
    { width: 512, height: 512 }
  );
}