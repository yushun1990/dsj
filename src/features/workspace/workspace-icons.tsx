import type { SVGProps } from 'react'

const iconBase = (props: SVGProps<SVGSVGElement>): SVGProps<SVGSVGElement> => ({
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  ...props,
})

export function StudioBrandMarkIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase({ width: 18, height: 18, ...props })}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1" />
      <circle cx="17" cy="17" r="3.5" />
    </svg>
  )
}

export function OverviewGridIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1" />
      <rect x="13" y="3.5" width="7.5" height="4.5" rx="1" />
      <rect x="13" y="10" width="7.5" height="10.5" rx="1" />
      <rect x="3.5" y="13" width="7.5" height="7.5" rx="1" />
    </svg>
  )
}

export function WorksCanvasIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <rect x="3" y="4" width="18" height="14" rx="1.5" />
      <path d="M8 21h8M12 18v3" />
      <path d="M7 9h4v4H7zM14 11h3" />
    </svg>
  )
}

export function ComponentCubeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z" />
      <path d="M12 12 4 7.5M12 12l8-4.5M12 12v9" />
    </svg>
  )
}

export function RuntimePlayIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <rect x="3" y="4" width="18" height="16" rx="1.5" />
      <path d="m10 8.5 5.5 3.5-5.5 3.5v-7Z" />
    </svg>
  )
}

export function DatabaseIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <ellipse cx="12" cy="6" rx="7.5" ry="3" />
      <path d="M4.5 6v6c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3V6" />
      <path d="M4.5 12v6c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3v-6" />
    </svg>
  )
}

export function TableViewIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  )
}

export function CardViewIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <rect x="3.5" y="4" width="7" height="7" rx="1" />
      <rect x="13.5" y="4" width="7" height="7" rx="1" />
      <rect x="3.5" y="13.5" width="7" height="6.5" rx="1" />
      <rect x="13.5" y="13.5" width="7" height="6.5" rx="1" />
    </svg>
  )
}

export function ArrowRightIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  )
}

export function ExternalArrowIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase({ width: 14, height: 14, ...props })}>
      <path d="M7 17 17 7M9 7h8v8" />
    </svg>
  )
}

export function SceneSchematicIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
      <rect x="6.5" y="8" width="4.5" height="4.5" rx="0.5" />
      <rect x="13.5" y="11" width="4" height="4.5" rx="0.5" />
      <path d="M11 10.25h2.5v3" />
    </svg>
  )
}

export function BuiltInDeviceIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase(props)}>
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
    </svg>
  )
}

export function SearchIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...iconBase({ width: 15, height: 15, ...props })}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4.5 4.5" />
    </svg>
  )
}
