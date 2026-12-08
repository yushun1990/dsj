import { useId } from 'react'
import { serializeManagedSvgDataUrl } from '../../component-system/managedSvg'
import type {
  ComponentVisualDefinition,
  ComponentVisualLayer,
} from '../../component-system/visual'
import type { ComponentLibraryEntry } from '../../persistence/component-library-storage'

function buildPolygonPoints(
  x: number,
  y: number,
  width: number,
  height: number,
  sides: number,
) {
  const count = Math.max(3, Math.round(sides))
  const cx = x + width / 2
  const cy = y + height / 2
  const rx = width / 2
  const ry = height / 2
  const coords: string[] = []
  for (let i = 0; i < count; i += 1) {
    const angle = (i * 2 * Math.PI) / count - Math.PI / 2
    coords.push(`${(cx + rx * Math.cos(angle)).toFixed(1)},${(cy + ry * Math.sin(angle)).toFixed(1)}`)
  }
  return coords.join(' ')
}

function renderBuiltInSymbol(componentType: string) {
  if (componentType.includes('pump')) {
    return (
      <svg viewBox="0 0 48 36" className="workspace-thumb-svg" aria-hidden="true">
        <path
          d="M15 26 11 31h26l-4-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.55"
        />
        <circle
          cx="24"
          cy="17"
          r="9.5"
          fill="color-mix(in srgb, currentColor 12%, transparent)"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <path
          d="M24 7.5h13v5.5H31"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M21.5 13.5 28.5 17l-7 3.5v-7Z"
          fill="currentColor"
        />
      </svg>
    )
  }

  if (componentType.includes('indicator') || componentType.includes('lamp')) {
    return (
      <svg viewBox="0 0 48 36" className="workspace-thumb-svg" aria-hidden="true">
        <circle
          cx="24"
          cy="18"
          r="11"
          fill="color-mix(in srgb, currentColor 10%, transparent)"
          stroke="currentColor"
          strokeWidth="1.6"
          opacity="0.55"
        />
        <circle
          cx="24"
          cy="18"
          r="6.8"
          fill="color-mix(in srgb, currentColor 28%, transparent)"
          stroke="currentColor"
          strokeWidth="1.8"
        />
        <circle cx="21.8" cy="15.6" r="1.8" fill="#ffffff" opacity="0.85" />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 48 36" className="workspace-thumb-svg" aria-hidden="true">
      <rect
        x="12"
        y="7"
        width="24"
        height="22"
        rx="4"
        fill="color-mix(in srgb, currentColor 12%, transparent)"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <circle cx="24" cy="18" r="4" fill="currentColor" opacity="0.7" />
    </svg>
  )
}

function renderCompositeLayer(layer: ComponentVisualLayer, idPrefix: string) {
  if (!layer.visible || layer.kind === 'group') return null
  const { x, y, width, height, rotation } = layer.transform
  const cx = x + width / 2
  const cy = y + height / 2
  const transform = rotation ? `rotate(${rotation} ${cx} ${cy})` : undefined
  const opacity = Number.isFinite(layer.opacity) ? layer.opacity : 1

  if (layer.kind === 'svg') {
    const href = layer.document
      ? serializeManagedSvgDataUrl(layer.document)
      : layer.assetRef
    if (!href) return null
    return (
      <image
        key={layer.id}
        href={href}
        x={x}
        y={y}
        width={width}
        height={height}
        opacity={opacity}
        transform={transform}
        preserveAspectRatio="xMidYMid meet"
      />
    )
  }

  if (layer.kind === 'image') {
    if (!layer.assetRef) return null
    return (
      <image
        key={layer.id}
        href={layer.assetRef}
        x={x}
        y={y}
        width={width}
        height={height}
        opacity={opacity}
        transform={transform}
        preserveAspectRatio="xMidYMid meet"
      />
    )
  }

  if (layer.kind === 'text') {
    const fill = layer.style?.fill || '#26332f'
    const fontSize = Math.max(10, layer.style?.fontSize ?? 14)
    return (
      <text
        key={layer.id}
        x={cx}
        y={cy}
        fill={fill}
        fontSize={fontSize}
        fontWeight="600"
        textAnchor="middle"
        dominantBaseline="central"
        opacity={opacity}
        transform={transform}
      >
        {layer.text.slice(0, 12)}
      </text>
    )
  }

  // Vector layer
  const style = layer.style
  const gradId = style?.gradient?.stops?.length ? `${idPrefix}-g-${layer.id}` : null
  const fill = gradId ? `url(#${gradId})` : (style?.fill || 'none')
  const stroke = style?.stroke || 'none'
  const strokeWidth = style?.strokeWidth ?? 0

  if (layer.primitive === 'rect') {
    const rx = style?.cornerRadius ?? 0
    return (
      <rect
        key={layer.id}
        x={x}
        y={y}
        width={width}
        height={height}
        rx={rx}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        opacity={opacity}
        transform={transform}
      />
    )
  }

  if (layer.primitive === 'circle' || layer.primitive === 'ellipse') {
    return (
      <ellipse
        key={layer.id}
        cx={cx}
        cy={cy}
        rx={Math.max(1, width / 2)}
        ry={Math.max(1, height / 2)}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        opacity={opacity}
        transform={transform}
      />
    )
  }

  if (layer.primitive === 'polygon') {
    return (
      <polygon
        key={layer.id}
        points={buildPolygonPoints(x, y, width, height, layer.sides ?? 3)}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        opacity={opacity}
        transform={transform}
      />
    )
  }

  if (layer.primitive === 'line') {
    const pts = layer.points
    if (pts && pts.length >= 4) {
      const pairs: string[] = []
      for (let i = 0; i + 1 < pts.length; i += 2) {
        pairs.push(`${(x + pts[i]).toFixed(1)},${(y + pts[i + 1]).toFixed(1)}`)
      }
      return (
        <polyline
          key={layer.id}
          points={pairs.join(' ')}
          fill="none"
          stroke={stroke !== 'none' ? stroke : '#137766'}
          strokeWidth={Math.max(2, strokeWidth)}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={opacity}
          transform={transform}
        />
      )
    }
    return (
      <line
        key={layer.id}
        x1={x}
        y1={y + height}
        x2={x + width}
        y2={y}
        stroke={stroke !== 'none' ? stroke : '#137766'}
        strokeWidth={Math.max(2, strokeWidth)}
        strokeLinecap="round"
        opacity={opacity}
        transform={transform}
      />
    )
  }

  if (layer.primitive === 'path' && layer.pathData) {
    return (
      <path
        key={layer.id}
        d={layer.pathData}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        opacity={opacity}
        transform={`translate(${x} ${y}) ${transform ?? ''}`.trim()}
      />
    )
  }

  if (layer.primitive === 'scale') {
    return (
      <line
        key={layer.id}
        x1={x + width * 0.3}
        y1={y}
        x2={x + width * 0.3}
        y2={y + height}
        stroke={stroke !== 'none' ? stroke : '#94a3b8'}
        strokeWidth={Math.max(1.5, strokeWidth)}
        strokeDasharray="3 4"
        opacity={opacity}
      />
    )
  }

  return null
}

function renderCompositeDefs(visual: ComponentVisualDefinition, idPrefix: string) {
  const defs = []
  for (const layer of visual.layers) {
    if (layer.kind !== 'vector' || !layer.style?.gradient?.stops?.length) continue
    const gradient = layer.style.gradient
    const gradId = `${idPrefix}-g-${layer.id}`
    if (gradient.type === 'radial') {
      defs.push(
        <radialGradient key={gradId} id={gradId} cx="50%" cy="50%" r="55%">
          {gradient.stops.map((stop, index) => (
            <stop
              key={`${gradId}-${index}`}
              offset={`${Math.round(stop.offset * 100)}%`}
              stopColor={stop.color}
            />
          ))}
        </radialGradient>,
      )
    } else {
      const angle = ((gradient.angle ?? 90) * Math.PI) / 180
      const x1 = 50 - Math.cos(angle) * 50
      const y1 = 50 - Math.sin(angle) * 50
      const x2 = 50 + Math.cos(angle) * 50
      const y2 = 50 + Math.sin(angle) * 50
      defs.push(
        <linearGradient
          key={gradId}
          id={gradId}
          x1={`${x1.toFixed(1)}%`}
          y1={`${y1.toFixed(1)}%`}
          x2={`${x2.toFixed(1)}%`}
          y2={`${y2.toFixed(1)}%`}
        >
          {gradient.stops.map((stop, index) => (
            <stop
              key={`${gradId}-${index}`}
              offset={`${Math.round(stop.offset * 100)}%`}
              stopColor={stop.color}
            />
          ))}
        </linearGradient>,
      )
    }
  }
  return defs.length > 0 ? <defs>{defs}</defs> : null
}

export function ComponentVisualThumbnail({
  component,
}: {
  component: ComponentLibraryEntry
}) {
  const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '')

  if (component.builtIn || component.visual.mode !== 'composite') {
    return (
      <span className="workspace-thumb workspace-thumb-builtin" aria-hidden="true">
        {renderBuiltInSymbol(component.definition.type)}
      </span>
    )
  }

  const visibleLayers = component.visual.layers.filter(
    (layer) => layer.visible && layer.kind !== 'group',
  )
  if (visibleLayers.length === 0) {
    return (
      <span className="workspace-thumb workspace-thumb-empty" aria-hidden="true">
        {renderBuiltInSymbol('custom')}
      </span>
    )
  }

  const designWidth = Math.max(1, component.visual.designSize.width)
  const designHeight = Math.max(1, component.visual.designSize.height)
  const padX = designWidth * 0.08
  const padY = designHeight * 0.08

  return (
    <span className="workspace-thumb workspace-thumb-composite" aria-hidden="true">
      <svg
        viewBox={`${-padX} ${-padY} ${designWidth + padX * 2} ${designHeight + padY * 2}`}
        className="workspace-thumb-svg"
        preserveAspectRatio="xMidYMid meet"
      >
        {renderCompositeDefs(component.visual, idPrefix)}
        {visibleLayers.map((layer) => renderCompositeLayer(layer, idPrefix))}
      </svg>
    </span>
  )
}
