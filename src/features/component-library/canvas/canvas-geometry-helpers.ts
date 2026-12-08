import type Konva from 'konva'
import {
  COMPOSITE_VISUAL_LAYER_NODE_NAME,
  compositeVisualLayerNodeId,
} from '../../../component-system/CompositeComponentVisualRenderer'
import type { ComponentVisualDefinition } from '../../../component-system/visual'
import {
  createComponentLayerLocalMatrix,
  decomposeComponentLayerMatrix,
  multiplyComponentLayerMatrices,
} from './component-layer-transform'

export type CanvasViewport = {
  width: number
  height: number
}

export type CanvasPoint = {
  x: number
  y: number
}

export type MarqueeState = {
  start: CanvasPoint
  current: CanvasPoint
  additive: boolean
}

export type MarqueeSession = MarqueeState & {
  active: boolean
}

export type LayerPositionSnapshot = {
  x: number
  y: number
}

export type LayerDragSession = {
  draggedLayerId: string
  layerIds: string[]
  initialTransforms: Record<string, LayerPositionSnapshot>
  nodeLookup: Map<string, Konva.Group>
}

export const TRANSFORMER_ANCHORS = [
  'top-left',
  'top-center',
  'top-right',
  'middle-left',
  'middle-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
]

export const WORKBENCH_ARTBOARD_FIT_GUTTER = 4
export const MARQUEE_THRESHOLD = 4

export function normalizeMarquee(marquee: MarqueeState) {
  return {
    x: Math.min(marquee.start.x, marquee.current.x),
    y: Math.min(marquee.start.y, marquee.current.y),
    width: Math.abs(marquee.current.x - marquee.start.x),
    height: Math.abs(marquee.current.y - marquee.start.y),
  }
}

export function hasSelectionModifier(event: MouseEvent) {
  return Boolean(event.shiftKey || event.ctrlKey || event.metaKey)
}

export type ComponentLayerTransform = ComponentVisualDefinition['layers'][number]['transform']

export function applyResizeDeltaToLayerTransforms(
  visual: ComponentVisualDefinition,
  layer: ComponentVisualDefinition['layers'][number],
  resizeScaleX: number,
  resizeScaleY: number,
) {
  if (resizeScaleX <= 0 || resizeScaleY <= 0) {
    return null
  }

  const transforms = new Map<string, ComponentLayerTransform>()

  if (layer.kind === 'group') {
    const childScaleMatrix = {
      a: resizeScaleX,
      b: 0,
      c: 0,
      d: resizeScaleY,
      e: 0,
      f: 0,
    }

    for (const child of visual.layers) {
      if (child.parentId !== layer.id) {
        continue
      }

      const nextChildTransform = decomposeComponentLayerMatrix(
        multiplyComponentLayerMatrices(
          childScaleMatrix,
          createComponentLayerLocalMatrix(child),
        ),
        child.transform,
      )

      if (!nextChildTransform) {
        return null
      }

      transforms.set(child.id, nextChildTransform)
    }
  }

  transforms.set(layer.id, {
    ...layer.transform,
    width: layer.transform.width * resizeScaleX,
    height: layer.transform.height * resizeScaleY,
  })

  return transforms
}

export function boundsIntersect(
  first: { x: number; y: number; width: number; height: number },
  second: { x: number; y: number; width: number; height: number },
) {
  return !(
    first.x + first.width < second.x ||
    first.x > second.x + second.width ||
    first.y + first.height < second.y ||
    first.y > second.y + second.height
  )
}

export function getLayerFallbackBounds(
  layer: ComponentVisualDefinition['layers'][number],
  artboardScale: number,
) {
  const { x, y, width, height, rotation, scaleX, scaleY } = layer.transform
  const radians = (rotation * Math.PI) / 180
  const cosine = Math.cos(radians)
  const sine = Math.sin(radians)
  const scaledWidth = width * scaleX * artboardScale
  const scaledHeight = height * scaleY * artboardScale
  const points = [
    { x: 0, y: 0 },
    { x: scaledWidth, y: 0 },
    { x: scaledWidth, y: scaledHeight },
    { x: 0, y: scaledHeight },
  ].map((point) => ({
    x: x * artboardScale + point.x * cosine - point.y * sine,
    y: y * artboardScale + point.x * sine + point.y * cosine,
  }))
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)

  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
  }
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

export function findLayerNode(stage: Konva.Stage, layerId: string) {
  const expectedId = compositeVisualLayerNodeId(layerId)

  return stage
    .find(`.${COMPOSITE_VISUAL_LAYER_NODE_NAME}`)
    .find((node) => node.id() === expectedId) as Konva.Group | undefined
}

export function measureCanvasViewport(element: HTMLDivElement): CanvasViewport {
  const container = element.closest<HTMLDivElement>('.component-workspace')
  const style = window.getComputedStyle(element)
  const horizontalPadding =
    Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight)
  const verticalPadding =
    Number.parseFloat(style.paddingTop) + Number.parseFloat(style.paddingBottom)

  const effectiveWidth = element.clientWidth < 200 && container
    ? Math.max(container.clientWidth - 112, 1)
    : element.clientWidth

  return {
    width: Math.max(
      1,
      effectiveWidth - horizontalPadding - WORKBENCH_ARTBOARD_FIT_GUTTER,
    ),
    height: Math.max(
      1,
      element.clientHeight - verticalPadding - WORKBENCH_ARTBOARD_FIT_GUTTER,
    ),
  }
}
