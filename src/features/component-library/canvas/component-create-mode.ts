import { useSyncExternalStore } from 'react'
import type {
  ComponentVisualDefinition,
  VectorVisualLayer,
} from '../../../component-system/visual'

export type DrawableVisualPrimitive = 'rect' | 'ellipse' | 'line' | 'polygon' | 'arc' | 'scale'

export type ComponentCreateTool = {
  kind: 'vector'
  primitive: DrawableVisualPrimitive
  label: string
  defaultWidth: number
  defaultHeight: number
  initialStyle?: Partial<VectorVisualLayer['style']>
  initialSides?: number
  initialAngle?: number
  initialInnerRadiusRatio?: number
  initialScaleMode?: 'auto' | 'fixed'
  initialTickSpacing?: number
}

export type ComponentDesignPoint = {
  x: number
  y: number
}

export type ComponentCreateGeometry = {
  x: number
  y: number
  width: number
  height: number
  rotation: number
}

const CREATE_DRAG_THRESHOLD = 4
const DRAWN_LINE_HEIGHT = 8

let activeTool: ComponentCreateTool | null = null
const listeners = new Set<() => void>()

function emitToolChange() {
  for (const listener of listeners) listener()
}

function getComponentCreateTool() {
  return activeTool
}

function subscribeComponentCreateTool(listener: () => void) {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) activeTool = null
  }
}

function sameTool(left: ComponentCreateTool | null, right: ComponentCreateTool) {
  return left?.kind === right.kind && left.primitive === right.primitive
}

export function useComponentCreateTool() {
  return useSyncExternalStore(
    subscribeComponentCreateTool,
    getComponentCreateTool,
    () => null,
  )
}

export function selectComponentCreateTool(tool: ComponentCreateTool) {
  activeTool = sameTool(activeTool, tool) ? null : tool
  emitToolChange()
}

export function clearComponentCreateTool() {
  if (!activeTool) return
  activeTool = null
  emitToolChange()
}

export function isDrawableVisualPrimitive(
  primitive: string,
): primitive is DrawableVisualPrimitive {
  return primitive === 'rect'
    || primitive === 'ellipse'
    || primitive === 'line'
    || primitive === 'polygon'
    || primitive === 'arc'
    || primitive === 'scale'
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function clickGeometry(
  tool: ComponentCreateTool,
  point: ComponentDesignPoint,
  designWidth: number,
  designHeight: number,
): ComponentCreateGeometry {
  const width = Math.min(tool.defaultWidth, designWidth)
  const height = Math.min(tool.defaultHeight, designHeight)

  return {
    x: clamp(point.x - width / 2, 0, Math.max(0, designWidth - width)),
    y: clamp(point.y - height / 2, 0, Math.max(0, designHeight - height)),
    width,
    height,
    rotation: 0,
  }
}

function constrainedSquareGeometry(
  start: ComponentDesignPoint,
  dx: number,
  dy: number,
  designWidth: number,
  designHeight: number,
): ComponentCreateGeometry {
  const side = Math.max(CREATE_DRAG_THRESHOLD, Math.max(Math.abs(dx), Math.abs(dy)))
  const x = dx >= 0 ? start.x : start.x - side
  const y = dy >= 0 ? start.y : start.y - side
  const clampedSide = Math.min(side, designWidth, designHeight)

  return {
    x: clamp(x, 0, Math.max(0, designWidth - clampedSide)),
    y: clamp(y, 0, Math.max(0, designHeight - clampedSide)),
    width: clampedSide,
    height: clampedSide,
    rotation: 0,
  }
}

export function resolveComponentCreateGeometry(
  tool: ComponentCreateTool,
  start: ComponentDesignPoint,
  end: ComponentDesignPoint,
  designWidth: number,
  designHeight: number,
  constrainAspectRatio = false,
): ComponentCreateGeometry {
  const dx = end.x - start.x
  const dy = end.y - start.y
  const distance = Math.hypot(dx, dy)

  if (distance < CREATE_DRAG_THRESHOLD) {
    return clickGeometry(tool, start, designWidth, designHeight)
  }

  if (tool.primitive === 'line') {
    const rotation = Math.atan2(dy, dx) * 180 / Math.PI
    const radians = rotation * Math.PI / 180
    const halfHeight = DRAWN_LINE_HEIGHT / 2

    return {
      x: start.x + Math.sin(radians) * halfHeight,
      y: start.y - Math.cos(radians) * halfHeight,
      width: Math.max(CREATE_DRAG_THRESHOLD, distance),
      height: DRAWN_LINE_HEIGHT,
      rotation,
    }
  }

  if ((tool.primitive === 'ellipse' || tool.primitive === 'polygon' || tool.primitive === 'arc') && constrainAspectRatio) {
    return constrainedSquareGeometry(start, dx, dy, designWidth, designHeight)
  }

  const left = Math.min(start.x, end.x)
  const top = Math.min(start.y, end.y)
  const right = Math.max(start.x, end.x)
  const bottom = Math.max(start.y, end.y)
  const width = Math.max(CREATE_DRAG_THRESHOLD, Math.min(designWidth - left, right - left))
  const height = Math.max(CREATE_DRAG_THRESHOLD, Math.min(designHeight - top, bottom - top))

  return {
    x: clamp(left, 0, Math.max(0, designWidth - width)),
    y: clamp(top, 0, Math.max(0, designHeight - height)),
    width,
    height,
    rotation: 0,
  }
}

function nextVectorLayerName(visual: ComponentVisualDefinition, primitive: DrawableVisualPrimitive) {
  const existing = new Set(visual.layers.flatMap((layer) => [layer.id, layer.name]))
  const prefix = primitive === 'rect'
    ? 'rect'
    : primitive === 'ellipse'
      ? 'circ'
      : primitive === 'polygon'
        ? 'poly'
        : primitive === 'arc'
          ? 'arc'
          : primitive === 'scale'
            ? 'scale'
            : 'line'
  let index = 1

  while (existing.has(`${prefix}_${index}`)) index += 1
  return `${prefix}_${index}`
}

export function appendCreatedVectorLayer(
  visual: ComponentVisualDefinition,
  tool: ComponentCreateTool,
  geometry: ComponentCreateGeometry,
) {
  if (visual.mode !== 'composite') {
    return { visual, layerId: null as string | null }
  }

  const name = nextVectorLayerName(visual, tool.primitive)
  const defaultLineStyle = {
    fill: 'transparent',
    stroke: '#64748b',
    strokeWidth: 2,
    lineCap: 'round' as const,
    startMarker: 'none' as const,
    endMarker: 'none' as const,
    dash: 'solid' as const,
  }

  const defaultScaleStyle = {
    fill: 'transparent',
    stroke: '#94a3b8',
    strokeWidth: 1.5,
    lineCap: 'butt' as const,
    dash: 'solid' as const,
  }

  const layer: VectorVisualLayer = {
    id: name,
    name,
    kind: 'vector',
    parentId: null,
    transform: {
      ...geometry,
      scaleX: 1,
      scaleY: 1,
    },
    origin: 'top-left',
    visible: true,
    opacity: 1,
    primitive: tool.primitive,
    sides: tool.primitive === 'polygon' ? (tool.initialSides ?? 3) : undefined,
    angle: tool.primitive === 'arc' ? (tool.initialAngle ?? 270) : undefined,
    innerRadiusRatio: tool.primitive === 'arc' ? (tool.initialInnerRadiusRatio ?? 0) : undefined,
    scaleMode: tool.primitive === 'scale' ? (tool.initialScaleMode ?? 'auto') : undefined,
    tickSpacing: tool.primitive === 'scale' ? (tool.initialTickSpacing ?? 24) : undefined,
    subDivisions: tool.primitive === 'scale' ? 2 : undefined,
    tickLength: tool.primitive === 'scale' ? 12 : undefined,
    subTickLength: tool.primitive === 'scale' ? 6 : undefined,
    tickPlacement: tool.primitive === 'scale' ? 'right' : undefined,
    showAxis: tool.primitive === 'scale' ? true : undefined,
    showLabels: tool.primitive === 'scale' ? false : undefined,
    labelStart: tool.primitive === 'scale' ? 0 : undefined,
    minTickValue: tool.primitive === 'scale' ? 1 : undefined,
    labelDirection: tool.primitive === 'scale' ? 'bottomUp' : undefined,
    labelFontSize: tool.primitive === 'scale' ? 10 : undefined,
    labelDecimals: tool.primitive === 'scale' ? 0 : undefined,
    style: tool.primitive === 'line'
      ? { ...defaultLineStyle, ...tool.initialStyle }
      : tool.primitive === 'scale'
        ? { ...defaultScaleStyle, ...tool.initialStyle }
        : tool.initialStyle ? { fill: '#cbd5e1', stroke: '#64748b', strokeWidth: 1, ...tool.initialStyle } : undefined,
  }

  return {
    visual: { ...visual, layers: [...visual.layers, layer] },
    layerId: name,
  }
}

