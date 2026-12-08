import type Konva from 'konva'
import { isNodeEffectivelyVisible } from '../scene/anchors'
import type { ConnectionEndpointRole } from '../scene/connection-commands'
import {
  type Bounds,
  type TransformUpdates,
} from '../scene/geometry'
import {
  isGroupNode,
  type ConnectionEndpoint,
  type SceneConnection,
  type SceneDocument,
  type SceneNode,
} from '../scene/model'
import type { ContentBounds, ViewportTransform } from '../editor/viewport'

export type Point = {
  x: number
  y: number
}

export type PanSession = {
  startClientPointer: Point
  startTransform: ViewportTransform
}

export type MarqueeState = {
  start: Point
  current: Point
  additive: boolean
}

export type MarqueeSession = MarqueeState & {
  active: boolean
}

export type DragSession = {
  nodeId: string
  nodeIds: string[]
  affectedNodeIds: Set<string>
  initialBounds: Bounds
  initialTransforms: TransformUpdates
}

export type ConnectionSession = {
  source: ConnectionEndpoint
}

export type ReconnectCandidate = {
  endpoint: ConnectionEndpoint
  position: Point
  connection: SceneConnection
}

export type ReconnectSession = {
  connection: SceneConnection
  role: ConnectionEndpointRole
  handle: Konva.Circle
  candidate: ReconnectCandidate | null
}

export type HoveredPort = {
  endpoint: ConnectionEndpoint
  title: string
  x: number
  y: number
}

export const CORNER_ANCHORS = [
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
] as const

export const MARQUEE_THRESHOLD = 4
export const GROUP_MIN_SIZE = 48
export const RECONNECT_SNAP_RADIUS = 24
export const PORT_PREFIX = 'scene-port::'
export const CONNECTION_PREFIX = 'scene-connection::'
export const CONNECTION_HANDLE_PREFIX = 'scene-connection-handle::'

export function hasSelectionModifier(event: Event) {
  const keyboardEvent = event as MouseEvent
  return Boolean(
    keyboardEvent.shiftKey ||
    keyboardEvent.ctrlKey ||
    keyboardEvent.metaKey,
  )
}

export function findSceneNodeId(target: Konva.Node) {
  let current: Konva.Node | null = target

  while (current) {
    if (current.hasName('scene-node')) {
      return current.id()
    }

    current = current.getParent()
  }

  return null
}

export function findPortEndpoint(target: Konva.Node): ConnectionEndpoint | null {
  let current: Konva.Node | null = target

  while (current) {
    const id = current.id()

    if (id.startsWith(PORT_PREFIX)) {
      const [, nodeId, anchorId] = id.split('::')

      if (nodeId && anchorId) {
        return { nodeId, anchorId }
      }
    }

    current = current.getParent()
  }

  return null
}

export function findConnectionId(target: Konva.Node) {
  let current: Konva.Node | null = target

  while (current) {
    const id = current.id()

    if (id.startsWith(CONNECTION_PREFIX)) {
      return id.slice(CONNECTION_PREFIX.length)
    }

    current = current.getParent()
  }

  return null
}

export function findConnectionHandleRole(
  target: Konva.Node,
): ConnectionEndpointRole | null {
  let current: Konva.Node | null = target

  while (current) {
    const id = current.id()

    if (id === `${CONNECTION_HANDLE_PREFIX}source`) {
      return 'source'
    }

    if (id === `${CONNECTION_HANDLE_PREFIX}target`) {
      return 'target'
    }

    current = current.getParent()
  }

  return null
}

export function isInsideTransformer(
  target: Konva.Node,
  transformer: Konva.Transformer | null,
) {
  let current: Konva.Node | null = target

  while (current) {
    if (current === transformer) {
      return true
    }

    current = current.getParent()
  }

  return false
}

export function normalizeMarquee(marquee: MarqueeState): Bounds {
  const left = Math.min(marquee.start.x, marquee.current.x)
  const top = Math.min(marquee.start.y, marquee.current.y)
  const right = Math.max(marquee.start.x, marquee.current.x)
  const bottom = Math.max(marquee.start.y, marquee.current.y)

  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
    centerX: (left + right) / 2,
    centerY: (top + bottom) / 2,
  }
}

export function nextPointerSelection(
  selectedNodeIds: readonly string[],
  nodeId: string,
  additive: boolean,
) {
  const alreadySelected = selectedNodeIds.includes(nodeId)

  if (additive) {
    return alreadySelected
      ? selectedNodeIds.filter((id) => id !== nodeId)
      : [...selectedNodeIds, nodeId]
  }

  if (alreadySelected) {
    return [
      ...selectedNodeIds.filter((id) => id !== nodeId),
      nodeId,
    ]
  }

  return [nodeId]
}

export function isDarkBackground(color: string) {
  const match = /^#([0-9a-f]{6})$/i.exec(color.trim())

  if (!match) {
    return false
  }

  const value = Number.parseInt(match[1], 16)
  const red = (value >> 16) & 0xff
  const green = (value >> 8) & 0xff
  const blue = value & 0xff
  const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255

  return luminance < 0.48
}

export function isConnectionVisible(scene: SceneDocument, connection: SceneConnection) {
  const sourceNode = scene.nodes.find(
    (node) => node.id === connection.source.nodeId,
  )
  const targetNode = scene.nodes.find(
    (node) => node.id === connection.target.nodeId,
  )

  return Boolean(
    sourceNode &&
      targetNode &&
      isNodeEffectivelyVisible(scene, sourceNode) &&
      isNodeEffectivelyVisible(scene, targetNode),
  )
}

export function portKey(endpoint: ConnectionEndpoint) {
  return `${endpoint.nodeId}::${endpoint.anchorId}`
}

export function endpointFromPortKey(key: string): ConnectionEndpoint | null {
  const separatorIndex = key.lastIndexOf('::')

  if (separatorIndex <= 0) {
    return null
  }

  return {
    nodeId: key.slice(0, separatorIndex),
    anchorId: key.slice(separatorIndex + 2),
  }
}

export function reverseFlattenedPoints(points: number[]) {
  const reversed: number[] = []

  for (let index = points.length - 2; index >= 0; index -= 2) {
    reversed.push(points[index], points[index + 1])
  }

  return reversed
}

export function getPreviewTransform(node: SceneNode, group: Konva.Group) {
  const baseWidth = isGroupNode(node)
    ? node.props.designWidth
    : group.width()
  const baseHeight = isGroupNode(node)
    ? node.props.designHeight
    : group.height()

  return {
    x: group.x(),
    y: group.y(),
    width: Math.max(1, baseWidth * Math.abs(group.scaleX())),
    height: Math.max(1, baseHeight * Math.abs(group.scaleY())),
    rotation: group.rotation(),
  }
}

// 「适应」始终以固定画板为基准，而不是以组件内容包围盒为基准。
export function getContentBounds(scene: SceneDocument): ContentBounds {
  return {
    width: scene.width,
    height: scene.height,
    centerX: scene.width / 2,
    centerY: scene.height / 2,
  }
}

// 生成覆盖 [start, start+extent] 区间的网格坐标（按 step 对齐）。
export function buildGridCoordinates(start: number, extent: number, step: number) {
  const first = Math.floor(start / step) * step
  const last = start + extent
  const count = Math.ceil((last - first) / step) + 1
  return Array.from({ length: count }, (_, index) => first + index * step)
}
