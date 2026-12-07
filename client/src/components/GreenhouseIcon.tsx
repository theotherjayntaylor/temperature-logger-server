import type { SVGProps } from 'react'

// A small line-art greenhouse: pitched glass roof, a center support beam
// doubling as a door frame, and two wall pane dividers.
export function GreenhouseIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M3 10 L3 21 L21 21 L21 10" />
      <path d="M3 10 L12 3 L21 10" />
      <path d="M12 3 L12 21" />
      <path d="M7.5 10 L7.5 21" />
      <path d="M16.5 10 L16.5 21" />
      <rect x="10" y="15" width="4" height="6" />
    </svg>
  )
}
