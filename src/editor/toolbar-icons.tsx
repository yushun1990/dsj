import type { SVGProps } from 'react'

// draw.io 风格的单色描边图标：currentColor、1.6 描边、24×24 viewBox。
// 所有按钮共用一套图形语言，禁用态由按钮透明度控制。

const base = (props: SVGProps<SVGSVGElement>): SVGProps<SVGSVGElement> => ({
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  ...props,
})

export function RectangleIcon(props: SVGProps<SVGSVGElement>) {
  return <svg {...base(props)}><rect x="4" y="5" width="16" height="14" rx="1" /></svg>
}

export function EllipseIcon(props: SVGProps<SVGSVGElement>) {
  return <svg {...base(props)}><ellipse cx="12" cy="12" rx="8" ry="7" /></svg>
}

export function LineIcon(props: SVGProps<SVGSVGElement>) {
  return <svg {...base(props)}><path d="M5 19 19 5" /><path d="M4 17v3h3M17 4h3v3" /></svg>
}

export function TextIcon(props: SVGProps<SVGSVGElement>) {
  return <svg {...base(props)}><path d="M5 7V5h14v2M12 5v14M9 19h6" /></svg>
}

export function DesignNibIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="m17.674 11.408-1.905 5.715a.6.6 0 0 1-.398.386L3.693 20.98a.6.6 0 0 1-.74-.765L6.745 8.841a.6.6 0 0 1 .34-.365l5.387-2.218a.6.6 0 0 1 .653.13l4.404 4.406a.6.6 0 0 1 .145.614M3.296 20.602l6.364-6.364" />
      <path d="m17.792 11.056 2.828-2.829a2 2 0 0 0 0-2.828L18.5 3.277a2 2 0 0 0-2.829 0l-2.828 2.829m-1.062 6.01a1.5 1.5 0 1 0-2.121 2.122 1.5 1.5 0 0 0 2.121-2.122" />
    </svg>
  )
}

export function SettingsHorizontalIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth={2}>
        <path d="M3 5h4m14 0H11m-8 7h12m6 0h-2M3 19h2m16 0H9" />
        <circle cx="9" cy="5" r="2" />
        <circle cx="17" cy="12" r="2" />
        <circle cx="7" cy="19" r="2" />
      </g>
    </svg>
  )
}

export function ImageIcon(props: SVGProps<SVGSVGElement>) {
  return <svg {...base(props)}><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8" cy="8" r="1.5" /><path d="m3 17 5-5 4 4 4-6 5 7" /></svg>
}

export function VectorIcon(props: SVGProps<SVGSVGElement>) {
  return <svg {...base(props)}><path d="M5 17C5 6 19 18 19 7M5 17l7-13 7 3-7 13Z" /><circle cx="5" cy="17" r="2" fill="var(--ui-color-panel)" /><circle cx="19" cy="7" r="2" fill="var(--ui-color-panel)" /></svg>
}

export function AnchorPortIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 3v5.8M12 15.2V21M3 12h5.8M15.2 12H21" />
    </svg>
  )
}

export function EyeIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M2.5 12s3.2-5 9.5-5 9.5 5 9.5 5-3.2 5-9.5 5-9.5-5-9.5-5Z" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  )
}

export function EyeOffIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="m3 3 18 18" />
      <path d="M10.6 7.2A10 10 0 0 1 12 7c6.3 0 9.5 5 9.5 5a16 16 0 0 1-3.1 3.2M6.3 6.4C3.7 8.1 2.5 12 2.5 12s3.2 5 9.5 5a9.7 9.7 0 0 0 2.2-.3" />
    </svg>
  )
}

export function DragHandleIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <circle cx="8" cy="6" r="1" fill="currentColor" stroke="none" />
      <circle cx="16" cy="6" r="1" fill="currentColor" stroke="none" />
      <circle cx="8" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="16" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="8" cy="18" r="1" fill="currentColor" stroke="none" />
      <circle cx="16" cy="18" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function ChevronLeftIcon(props: SVGProps<SVGSVGElement>) {
  return <svg {...base(props)}><path d="m14 6-6 6 6 6" /></svg>
}

export function ChevronRightIcon(props: SVGProps<SVGSVGElement>) {
  return <svg {...base(props)}><path d="m10 6 6 6-6 6" /></svg>
}

export function ChevronUpIcon(props: SVGProps<SVGSVGElement>) {
  return <svg {...base(props)}><path d="m6 14 6-6 6 6" /></svg>
}

export function ChevronDownIcon(props: SVGProps<SVGSVGElement>) {
  return <svg {...base(props)}><path d="m6 10 6 6 6-6" /></svg>
}

export function MoreIcon(props: SVGProps<SVGSVGElement>) {
  return <svg {...base(props)} fill="currentColor"><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></svg>
}

export function CopyIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  )
}

export function TrashIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M3 6h18" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  )
}

export function GroupIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <rect x="13" y="13" width="8" height="8" rx="1.5" />
      <path d="M11 7h6a2 2 0 0 1 2 2v4" opacity="0.55" />
      <path d="M17 11V5" opacity="0.55" />
    </svg>
  )
}

export function UngroupIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  )
}

export function BringToFrontIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M5 5h14" />
      <path d="M12 19V7" />
      <path d="m8.5 10.5 3.5-3.5 3.5 3.5" />
    </svg>
  )
}

export function BringForwardIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <rect x="4" y="9" width="10" height="10" rx="1.5" opacity="0.55" />
      <rect x="8" y="5" width="10" height="10" rx="1.5" />
      <path d="M20 16V6" />
      <path d="m17.5 8.5 2.5-2.5 2.5 2.5" />
    </svg>
  )
}

export function SendBackwardIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <rect x="4" y="9" width="10" height="10" rx="1.5" />
      <rect x="8" y="5" width="10" height="10" rx="1.5" opacity="0.55" />
      <path d="M20 4v10" />
      <path d="m17.5 11.5 2.5 2.5 2.5-2.5" />
    </svg>
  )
}

export function SendToBackIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M5 19h14" />
      <path d="M12 5v12" />
      <path d="m8.5 13.5 3.5 3.5 3.5-3.5" />
    </svg>
  )
}

export function AlignLeftIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M5 3v18" />
      <rect x="5" y="4" width="11" height="5" rx="1" />
      <rect x="5" y="13" width="7" height="5" rx="1" />
    </svg>
  )
}

export function AlignCenterXIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M12 3v18" />
      <rect x="6" y="4" width="12" height="5" rx="1" />
      <rect x="8" y="13" width="8" height="5" rx="1" />
    </svg>
  )
}

export function AlignRightIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M19 3v18" />
      <rect x="8" y="4" width="11" height="5" rx="1" />
      <rect x="12" y="13" width="7" height="5" rx="1" />
    </svg>
  )
}

export function AlignTopIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M3 5h18" />
      <rect x="4" y="5" width="5" height="11" rx="1" />
      <rect x="13" y="5" width="7" height="7" rx="1" />
    </svg>
  )
}

export function AlignCenterYIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M3 12h18" />
      <rect x="4" y="6" width="5" height="12" rx="1" />
      <rect x="13" y="8" width="7" height="8" rx="1" />
    </svg>
  )
}

export function AlignBottomIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M3 19h18" />
      <rect x="4" y="8" width="5" height="11" rx="1" />
      <rect x="13" y="12" width="7" height="7" rx="1" />
    </svg>
  )
}

export function TextAlignLeftIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M4 6h16M4 12h10M4 18h14" />
    </svg>
  )
}

export function TextAlignCenterIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M4 6h16M7 12h10M5 18h14" />
    </svg>
  )
}

export function TextAlignRightIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M4 6h16M10 12h10M6 18h14" />
    </svg>
  )
}

export function TextAlignTopIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M3 4h18" strokeWidth={2} />
      <path d="M6 9h12M6 14h7" />
    </svg>
  )
}

export function TextAlignMiddleIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M3 4h18M3 20h18" opacity={0.35} strokeDasharray="2 2" />
      <path d="M5 10h14M7 14h10" />
    </svg>
  )
}

export function TextAlignBottomIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M3 20h18" strokeWidth={2} />
      <path d="M6 10h7M6 15h12" />
    </svg>
  )
}

export function DistributeHorizontalIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <rect x="3" y="5" width="4" height="14" rx="1" />
      <rect x="17" y="5" width="4" height="14" rx="1" />
      <path d="M7 12h10" strokeDasharray="2 2" />
      <path d="M9 9l3 3-3 3M15 9l-3 3 3 3" opacity="0.7" />
    </svg>
  )
}

export function DistributeVerticalIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <rect x="5" y="3" width="14" height="4" rx="1" />
      <rect x="5" y="17" width="14" height="4" rx="1" />
      <path d="M12 7v10" strokeDasharray="2 2" />
      <path d="M9 9l3 3 3-3M9 15l3-3 3 3" opacity="0.7" />
    </svg>
  )
}

export function GridIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M3 9h18M3 15h18M9 3v18M15 3v18" opacity="0.7" />
      <rect x="3" y="3" width="18" height="18" rx="1.5" />
    </svg>
  )
}

export function SnapIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M12 3v4l3 3v6a3 3 0 0 1-6 0v-6l3-3" />
      <circle cx="12" cy="3.5" r="0.6" fill="currentColor" stroke="none" />
      <path d="M12 13v5" opacity="0.6" />
    </svg>
  )
}

// 标准左向回转箭头：撤销
export function UndoIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </svg>
  )
}

// 标准右向回转箭头：重做
export function RedoIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="m15 14 5-5-5-5" />
      <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
    </svg>
  )
}

export function EditIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  )
}

export function PlusIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  )
}

export function MinusIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  )
}

export function CheckIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  )
}

export function CloseIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base(props)}>
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  )
}

export function StudioBrandMarkIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base({ width: 16, height: 16, strokeWidth: 1.85, ...props })}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.2" />
      <circle cx="17" cy="17" r="3.5" />
    </svg>
  )
}

export function ArrowLeftIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...base({ width: 15, height: 15, strokeWidth: 2, ...props })}>
      <path d="M19 12H5" />
      <path d="m11 6-6 6 6 6" />
    </svg>
  )
}
