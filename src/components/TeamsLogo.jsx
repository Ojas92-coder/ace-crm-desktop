import React from 'react'

export default function TeamsLogo({ size = 20, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0 }}
    >
      {/* Background small person / team shape */}
      <circle cx="16.5" cy="7.5" r="3" fill="#7B83EB" />
      <path
        d="M13.5 13C13.5 11.62 14.85 10.5 16.5 10.5C18.15 10.5 19.5 11.62 19.5 13V15.5H13.5V13Z"
        fill="#7B83EB"
      />
      {/* Foreground primary person / team shape */}
      <circle cx="9.5" cy="6" r="3.5" fill="#505AC9" />
      <path
        d="M4.5 13C4.5 11.34 6.74 10 9.5 10C12.26 10 14.5 11.34 14.5 13V18H4.5V13Z"
        fill="#505AC9"
      />
      {/* Teams Badge / 'T' Box */}
      <rect x="2" y="7" width="9" height="9" rx="2" fill="#464EB8" />
      <text
        x="6.5"
        y="13.8"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="7.5"
        fontWeight="800"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        T
      </text>
    </svg>
  )
}
