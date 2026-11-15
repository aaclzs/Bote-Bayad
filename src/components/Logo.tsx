import { useId } from 'react'

export function Logo({ size = 32, className }: { size?: number; className?: string }) {
  const gradientId = useId()

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role="img"
      aria-label="Bote-Bayad"
      className={className}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3E85EE" />
          <stop offset="100%" stopColor="#2559B8" />
        </linearGradient>
      </defs>
      <path
        d="M16 2.6c5.2 6.1 9.2 10.9 9.2 15.9A9.2 9.2 0 1 1 6.8 18.5c0-5 4-9.8 9.2-15.9Z"
        fill={`url(#${gradientId})`}
      />
      <path
        d="M16 11.6c.9 0 1.6.7 1.6 1.6v.6h.5c.9 0 1.7.8 1.7 1.7v5.1c0 .9-.8 1.7-1.7 1.7h-4.2c-.9 0-1.7-.8-1.7-1.7v-5.1c0-.9.8-1.7 1.7-1.7h.5v-.6c0-.9.7-1.6 1.6-1.6Zm0 1.5a.4.4 0 0 0-.4.4v.3h.8v-.3a.4.4 0 0 0-.4-.4Z"
        fill="#FFFFFF"
        fillOpacity="0.95"
      />
    </svg>
  )
}
