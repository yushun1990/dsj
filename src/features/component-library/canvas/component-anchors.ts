import type { VisualAnchorDefinition, VisualAnchorRole } from '../../../component-system/definition'

export type AnchorEdgePreset = 'top' | 'right' | 'bottom' | 'left'

export type AnchorPoint = Readonly<{
  x: number
  y: number
}>

export type AnchorArtboardSize = Readonly<{
  width: number
  height: number
}>

export type AnchorUpdateResult =
  | Readonly<{ ok: true; anchors: VisualAnchorDefinition[]; changed: boolean }>
  | Readonly<{ ok: false; reason: string }>

export const ANCHOR_EDGE_PRESETS: Readonly<
  Record<
    AnchorEdgePreset,
    Readonly<{
      id: string
      title: string
      position: AnchorPoint
      outward: AnchorPoint
    }>
  >
> = {
  top: {
    id: 'top',
    title: '顶部连接点',
    position: { x: 0.5, y: 0 },
    outward: { x: 0, y: -1 },
  },
  right: {
    id: 'right',
    title: '右侧连接点',
    position: { x: 1, y: 0.5 },
    outward: { x: 1, y: 0 },
  },
  bottom: {
    id: 'bottom',
    title: '底部连接点',
    position: { x: 0.5, y: 1 },
    outward: { x: 0, y: 1 },
  },
  left: {
    id: 'left',
    title: '左侧连接点',
    position: { x: 0, y: 0.5 },
    outward: { x: -1, y: 0 },
  },
}

const VALID_ROLES = new Set<VisualAnchorRole>(['neutral', 'source', 'target', 'both'])
const ANCHOR_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/

function roundCoord(value: number): number {
  return Math.round(value * 1000) / 1000
}

export function clampNormalizedAnchorCoord(value: number): number {
  if (!Number.isFinite(value)) return 0
  return roundCoord(Math.min(1, Math.max(0, value)))
}

/**
 * Infer a clean cardinal/diagonal outward routing normal from a normalized
 * [0..1] anchor position so moving an anchor to another edge updates its
 * routing direction naturally.
 */
export function inferAnchorOutwardVector(position: AnchorPoint): AnchorPoint {
  const x = clampNormalizedAnchorCoord(position.x)
  const y = clampNormalizedAnchorCoord(position.y)
  const dLeft = x
  const dRight = 1 - x
  const dTop = y
  const dBottom = 1 - y
  const minDist = Math.min(dLeft, dRight, dTop, dBottom)
  const cornerTolerance = 0.04

  const nearLeft = dLeft <= minDist + cornerTolerance && dLeft <= 0.2
  const nearRight = dRight <= minDist + cornerTolerance && dRight <= 0.2
  const nearTop = dTop <= minDist + cornerTolerance && dTop <= 0.2
  const nearBottom = dBottom <= minDist + cornerTolerance && dBottom <= 0.2

  const ox = nearLeft && !nearRight ? -1 : nearRight && !nearLeft ? 1 : 0
  const oy = nearTop && !nearBottom ? -1 : nearBottom && !nearTop ? 1 : 0

  if (ox !== 0 || oy !== 0) {
    return { x: ox, y: oy }
  }

  if (minDist === dLeft) return { x: -1, y: 0 }
  if (minDist === dRight) return { x: 1, y: 0 }
  if (minDist === dTop) return { x: 0, y: -1 }
  return { x: 0, y: 1 }
}

export function pixelToNormalizedAnchorPosition(
  point: AnchorPoint,
  artboardSize: AnchorArtboardSize,
  options?: { snapStep?: number },
): AnchorPoint {
  const width = Math.max(1, artboardSize.width)
  const height = Math.max(1, artboardSize.height)
  let nx = clampNormalizedAnchorCoord(point.x / width)
  let ny = clampNormalizedAnchorCoord(point.y / height)

  const snapStep = options?.snapStep
  if (snapStep && Number.isFinite(snapStep) && snapStep > 0) {
    nx = clampNormalizedAnchorCoord(Math.round(nx / snapStep) * snapStep)
    ny = clampNormalizedAnchorCoord(Math.round(ny / snapStep) * snapStep)
  }

  return { x: nx, y: ny }
}

export function normalizedToPixelAnchorPosition(
  position: AnchorPoint,
  artboardSize: AnchorArtboardSize,
): AnchorPoint {
  return {
    x: clampNormalizedAnchorCoord(position.x) * Math.max(1, artboardSize.width),
    y: clampNormalizedAnchorCoord(position.y) * Math.max(1, artboardSize.height),
  }
}

export function nextUniqueAnchorId(
  base: string,
  existingAnchors: readonly Pick<VisualAnchorDefinition, 'id'>[],
): string {
  const existing = new Set(existingAnchors.map((anchor) => anchor.id))
  if (!existing.has(base)) return base
  let index = 1
  while (existing.has(`${base}_${index}`)) {
    index += 1
  }
  return `${base}_${index}`
}

export function createDefaultVisualAnchor(
  existingAnchors: readonly VisualAnchorDefinition[],
  preset?: AnchorEdgePreset,
): VisualAnchorDefinition {
  const unusedSide = (['right', 'left', 'top', 'bottom'] as const).find((side) => {
    const candidate = ANCHOR_EDGE_PRESETS[side]
    return !existingAnchors.some(
      (anchor) =>
        anchor.id === candidate.id ||
        (Math.abs(anchor.position.x - candidate.position.x) < 0.01 &&
          Math.abs(anchor.position.y - candidate.position.y) < 0.01),
    )
  })
  const chosenPreset: AnchorEdgePreset = preset ?? unusedSide ?? 'right'
  const spec = ANCHOR_EDGE_PRESETS[chosenPreset]
  const usePresetIdentity = preset !== undefined || unusedSide !== undefined
  const id = nextUniqueAnchorId(usePresetIdentity ? spec.id : 'anchor', existingAnchors)

  return {
    id,
    title: usePresetIdentity ? spec.title : `连接点 ${existingAnchors.length + 1}`,
    position: { ...spec.position },
    outward: { ...spec.outward },
    snapRadius: 24,
    role: 'neutral',
  }
}

/**
 * Add missing standard 4-side edge anchors (top/right/bottom/left) without
 * duplicating existing IDs or overwriting already-authored anchors.
 */
export function addFourSideAnchors(
  existingAnchors: readonly VisualAnchorDefinition[],
): VisualAnchorDefinition[] {
  const existingIds = new Set(existingAnchors.map((anchor) => anchor.id))
  const next: VisualAnchorDefinition[] = existingAnchors.map((anchor) => {
    const { kinds, ...rest } = anchor
    return {
      ...rest,
      position: { ...anchor.position },
      outward: { ...anchor.outward },
      ...(kinds && kinds.length > 0 ? { kinds: [...kinds] } : {}),
    }
  })

  for (const side of ['top', 'right', 'bottom', 'left'] as const) {
    const spec = ANCHOR_EDGE_PRESETS[side]
    if (existingIds.has(spec.id)) continue
    next.push({
      id: spec.id,
      title: spec.title,
      position: { ...spec.position },
      outward: { ...spec.outward },
      snapRadius: 24,
      role: 'neutral',
    })
    existingIds.add(spec.id)
  }

  return next
}

export function updateAnchorAtIndex(
  anchors: readonly VisualAnchorDefinition[],
  index: number,
  patch: Partial<VisualAnchorDefinition>,
): AnchorUpdateResult {
  const target = anchors[index]
  if (!target) {
    return { ok: false, reason: '目标连接点不存在' }
  }

  const nextId = patch.id !== undefined ? patch.id.trim() : target.id
  if (!nextId) {
    return { ok: false, reason: '连接点 ID 不能为空' }
  }
  if (!ANCHOR_ID_PATTERN.test(nextId)) {
    return {
      ok: false,
      reason: '连接点 ID 仅支持字母、数字、点、下划线和连字符，且须以字母或数字开头',
    }
  }
  if (anchors.some((candidate, candidateIndex) => candidateIndex !== index && candidate.id === nextId)) {
    return { ok: false, reason: `连接点 ID 重复：${nextId}` }
  }

  const nextPosition = patch.position
    ? {
        x: clampNormalizedAnchorCoord(patch.position.x),
        y: clampNormalizedAnchorCoord(patch.position.y),
      }
    : { ...target.position }

  const nextOutward = patch.outward
    ? {
        x: Number.isFinite(patch.outward.x) ? roundCoord(patch.outward.x) : target.outward.x,
        y: Number.isFinite(patch.outward.y) ? roundCoord(patch.outward.y) : target.outward.y,
      }
    : { ...target.outward }

  const nextSnapRadius =
    patch.snapRadius !== undefined
      ? Number.isFinite(patch.snapRadius) && patch.snapRadius > 0
        ? Math.round(patch.snapRadius)
        : target.snapRadius
      : target.snapRadius

  const nextRole =
    patch.role !== undefined && VALID_ROLES.has(patch.role)
      ? patch.role
      : target.role

  const nextKinds =
    patch.kinds !== undefined
      ? patch.kinds.map((kind) => kind.trim()).filter(Boolean)
      : target.kinds
        ? [...target.kinds]
        : undefined

  const updated: VisualAnchorDefinition = {
    id: nextId,
    title: patch.title !== undefined ? patch.title : target.title,
    position: nextPosition,
    outward: nextOutward,
    ...(nextSnapRadius !== undefined ? { snapRadius: nextSnapRadius } : {}),
    ...(nextRole !== undefined ? { role: nextRole } : {}),
    ...(nextKinds && nextKinds.length > 0 ? { kinds: nextKinds } : {}),
  }

  const changed = JSON.stringify(updated) !== JSON.stringify(target)
  return {
    ok: true,
    changed,
    anchors: anchors.map((candidate, candidateIndex) =>
      candidateIndex === index ? updated : candidate,
    ),
  }
}

export function moveAnchorById(
  anchors: readonly VisualAnchorDefinition[],
  anchorId: string,
  nextPosition: AnchorPoint,
  options?: { autoOutward?: boolean },
): { anchors: VisualAnchorDefinition[]; changed: boolean } {
  const index = anchors.findIndex((anchor) => anchor.id === anchorId)
  if (index < 0) {
    return { anchors: [...anchors], changed: false }
  }

  const clamped = {
    x: clampNormalizedAnchorCoord(nextPosition.x),
    y: clampNormalizedAnchorCoord(nextPosition.y),
  }
  const current = anchors[index]
  const positionChanged =
    current.position.x !== clamped.x || current.position.y !== clamped.y

  if (!positionChanged) {
    return { anchors: [...anchors], changed: false }
  }

  const nextOutward =
    options?.autoOutward === false ? current.outward : inferAnchorOutwardVector(clamped)

  const result = updateAnchorAtIndex(anchors, index, {
    position: clamped,
    outward: nextOutward,
  })

  return result.ok
    ? { anchors: result.anchors, changed: result.changed }
    : { anchors: [...anchors], changed: false }
}

export function nudgeAnchorById(
  anchors: readonly VisualAnchorDefinition[],
  anchorId: string,
  deltaX: number,
  deltaY: number,
): { anchors: VisualAnchorDefinition[]; changed: boolean } {
  const current = anchors.find((anchor) => anchor.id === anchorId)
  if (!current) {
    return { anchors: [...anchors], changed: false }
  }

  return moveAnchorById(
    anchors,
    anchorId,
    {
      x: current.position.x + deltaX,
      y: current.position.y + deltaY,
    },
    { autoOutward: true },
  )
}
