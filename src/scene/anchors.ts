import {
  isGroupNode,
  type ConnectionEndpoint,
  type NodeTransform,
  type SceneDocument,
  type SceneNode,
} from './model'
import { getWorldTransform, type TransformUpdates } from './geometry'
import { withLiveTransformOverrides } from './live-preview'
import { builtInComponentRegistry } from '../component-system/builtins'
import { DEFAULT_RECT_ANCHORS } from '../component-system/default-anchors'
import type {
  VisualAnchorDefinition,
  VisualAnchorRole,
} from '../component-system/definition'

export type {
  VisualAnchorDefinition,
  VisualAnchorRole,
} from '../component-system/definition'
export { DEFAULT_RECT_ANCHORS } from '../component-system/default-anchors'

export function getNodeAnchorDefinitions(node: SceneNode) {
  if (isGroupNode(node)) {
    return []
  }

  return (
    builtInComponentRegistry.get(node.type)?.definition.anchors ??
    DEFAULT_RECT_ANCHORS
  )
}

export function getAnchorDefinition(node: SceneNode, anchorId: string) {
  return getNodeAnchorDefinitions(node).find((item) => item.id === anchorId) ?? null
}

export function getAnchorWorldPosition(
  scene: SceneDocument,
  endpoint: ConnectionEndpoint,
  overrides: TransformUpdates = {},
) {
  const node = scene.nodes.find((candidate) => candidate.id === endpoint.nodeId)

  if (!node || isGroupNode(node)) {
    return null
  }

  const anchorDefinition = getAnchorDefinition(node, endpoint.anchorId)
  const transform = getWorldTransform(
    scene,
    node.id,
    withLiveTransformOverrides(overrides),
  )

  if (!anchorDefinition || !transform) {
    return null
  }

  return normalizedPointToWorld(transform, anchorDefinition.position)
}

export function getAnchorWorldDirection(
  scene: SceneDocument,
  endpoint: ConnectionEndpoint,
  overrides: TransformUpdates = {},
) {
  const node = scene.nodes.find((candidate) => candidate.id === endpoint.nodeId)

  if (!node || isGroupNode(node)) {
    return null
  }

  const anchorDefinition = getAnchorDefinition(node, endpoint.anchorId)
  const transform = getWorldTransform(
    scene,
    node.id,
    withLiveTransformOverrides(overrides),
  )

  if (!anchorDefinition || !transform) {
    return null
  }

  return rotateVector(anchorDefinition.outward, transform.rotation)
}

function normalizedPointToWorld(
  transform: NodeTransform,
  point: { x: number; y: number },
) {
  const radians = (transform.rotation * Math.PI) / 180
  const cosine = Math.cos(radians)
  const sine = Math.sin(radians)
  const localX = point.x * transform.width
  const localY = point.y * transform.height

  return {
    x: transform.x + localX * cosine - localY * sine,
    y: transform.y + localX * sine + localY * cosine,
  }
}

function rotateVector(vector: { x: number; y: number }, rotation: number) {
  const radians = (rotation * Math.PI) / 180
  const cosine = Math.cos(radians)
  const sine = Math.sin(radians)

  return {
    x: vector.x * cosine - vector.y * sine,
    y: vector.x * sine + vector.y * cosine,
  }
}

function canActAsSource(role: VisualAnchorRole | undefined) {
  return role === undefined || role === 'neutral' || role === 'source' || role === 'both'
}

function canActAsTarget(role: VisualAnchorRole | undefined) {
  return role === undefined || role === 'neutral' || role === 'target' || role === 'both'
}

function kindsCompatible(
  first: VisualAnchorDefinition,
  second: VisualAnchorDefinition,
) {
  if (!first.kinds?.length || !second.kinds?.length) {
    return true
  }

  return first.kinds.some((kind) => second.kinds?.includes(kind))
}

export function normalizeVisualConnectionEndpoints(
  scene: SceneDocument,
  source: ConnectionEndpoint,
  target: ConnectionEndpoint,
) {
  if (
    source.nodeId === target.nodeId &&
    source.anchorId === target.anchorId
  ) {
    return null
  }

  const sourceNode = scene.nodes.find((node) => node.id === source.nodeId)
  const targetNode = scene.nodes.find((node) => node.id === target.nodeId)

  if (!sourceNode || !targetNode) {
    return null
  }

  const sourceAnchor = getAnchorDefinition(sourceNode, source.anchorId)
  const targetAnchor = getAnchorDefinition(targetNode, target.anchorId)

  if (
    !sourceAnchor ||
    !targetAnchor ||
    !canActAsSource(sourceAnchor.role) ||
    !canActAsTarget(targetAnchor.role) ||
    !kindsCompatible(sourceAnchor, targetAnchor)
  ) {
    return null
  }

  return { source, target }
}

export function isNodeEffectivelyVisible(scene: SceneDocument, node: SceneNode) {
  if (!node.visible) {
    return false
  }

  let parentId = node.parentId
  const visited = new Set<string>([node.id])

  while (parentId) {
    if (visited.has(parentId)) {
      return false
    }

    visited.add(parentId)
    const parent = scene.nodes.find((candidate) => candidate.id === parentId)

    if (!parent || !parent.visible) {
      return false
    }

    parentId = parent.parentId
  }

  return true
}
