import { ImageResponse } from 'next/og';

export const size = {
  width: 32,
  height: 32,
};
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
          borderRadius: 7,
        }}
      >
        <svg width="32" height="32" viewBox="0 0 64 64" fill="none">
          <path
            d="M17 15V49M27 15V49M37 15V49M47 15V49"
            stroke="#A7F3D0"
            strokeOpacity="0.38"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M10 42L20 39L26 45L35 19L41 34L46 29L54 25"
            stroke="#14532D"
            strokeWidth="10.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M10 42L20 39L26 45L35 19L41 34L46 29L54 25"
            stroke="#FFFFFF"
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    ),
    { ...size }
  );
}