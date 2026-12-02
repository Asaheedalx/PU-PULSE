import { ImageResponse } from 'next/og';

export const size = { width: 64, height: 64 };
export const contentType = 'image/png';

export default function Icon() {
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
          borderRadius: 14,
        }}
      >
        <svg width="52" height="52" viewBox="0 0 64 64" fill="none">
          <path
            d="M11 35H21L26 20L34 45L40 28L44 35H53"
            stroke="#FFFFFF"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="52" cy="18" r="4.5" fill="#34D399" />
        </svg>
      </div>
    ),
    { ...size }
  );
}