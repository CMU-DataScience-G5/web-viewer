/** Brand mark: a scan ring around two lungs, one of them segmented. */
export default function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#ff5d5d" />
          <stop offset="0.55" stopColor="#ff8f3f" />
          <stop offset="1" stopColor="#ffc94a" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="13.5" fill="none" stroke="url(#logo-g)" strokeWidth="2.6" />
      <rect x="8.6" y="9.4" width="6" height="13.2" rx="3" fill="#f1f3fa" opacity="0.92" />
      <rect x="17.4" y="9.4" width="6" height="13.2" rx="3" fill="url(#logo-g)" />
    </svg>
  )
}

export const BRAND = 'CTseg'
