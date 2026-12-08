import { useCallback, useEffect, useRef, useState } from 'react'
import type Konva from 'konva'
import {
  Circle,
  Group,
  Layer,
  Line,
  Rect,
  Stage,
  Text,
  Transformer,
} from 'react-konva'
import { builtInComponentRegistry } from '../component-system/builtins'
import {
  getAnchorDefinition,
  getAnchorWorldPosition,
  getNodeAnchorDefinitions,
  isNodeEffectivelyVisible,
  normalizeVisualConnectionEndpoints,
} from '../scene/anchors'
import type { ConnectionEndpointRole } from '../scene/connection-commands'
import {
  boundsIntersect,
  computeSnap,
  getNodeBounds,
  getRootNodes,
  getSelectionBounds,
  type AlignmentGuide,
  type SnapSettings,
  type TransformUpdates,
} from '../scene/geometry'
import { collectSubtreeIds } from '../scene/hierarchy'
import {
  getConnectionPreviewRoutePoints,
  getConnectionRoutePoints,
} from '../scene/connection-routing'
import {
  isGroupNode,
  type ConnectionEndpoint,
  type SceneDocument,
} from '../scene/model'
import {
  centerSceneAtScale,
  fillContentToViewport,
  isPointInsideScene,
  scenePointFromViewport,
  VIEWPORT_ZOOM_FACTOR,
  type ViewportTransform,
} from '../editor/viewport'
import { isTextEditingTarget } from '../editor/keyboard'
import { SceneNodeRenderer } from './SceneNodeRenderer'
import { SceneViewportHud } from './SceneViewportHud'
import {
  buildGridCoordinates,
  CONNECTION_HANDLE_PREFIX,
  CONNECTION_PREFIX,
  CORNER_ANCHORS,
  endpointFromPortKey,
  findConnectionHandleRole,
  findConnectionId,
  findPortEndpoint,
  findSceneNodeId,
  getContentBounds,
  getPreviewTransform,
  GROUP_MIN_SIZE,
  hasSelectionModifier,
  isConnectionVisible,
  isDarkBackground,
  isInsideTransformer,
  MARQUEE_THRESHOLD,
  nextPointerSelection,
  normalizeMarquee,
  PORT_PREFIX,
  portKey,
  type ConnectionSession,
  type DragSession,
  type HoveredPort,
  type MarqueeSession,
  type MarqueeState,
  type PanSession,
  type Point,
  type ReconnectSession,
} from './scene-renderer-helpers'
import { useConnectionReconnect } from './use-connection-reconnect'

export type RendererMode = 'editor' | 'preview'

export type SceneRendererProps = {
  scene: SceneDocument
  mode: RendererMode
  selectedNodeIds: string[]
  selectedConnectionId: string | null
  snapSettings: SnapSettings
  gridVisible: boolean
  onSelectionChange: (nodeIds: string[]) => void
  onConnectionSelectionChange: (connectionId: string | null) => void
  onCreateConnection: (
    source: ConnectionEndpoint,
    target: ConnectionEndpoint,
  ) => void
  onReconnectConnection: (
    connectionId: string,
    role: ConnectionEndpointRole,
    endpoint: ConnectionEndpoint,
  ) => boolean
  onTransformNodes: (updates: TransformUpdates) => void
}

export function SceneRenderer({
  scene,
  mode,
  selectedNodeIds,
  selectedConnectionId,
  snapSettings,
  gridVisible,
  onSelectionChange,
  onConnectionSelectionChange,
  onCreateConnection,
  onReconnectConnection,
  onTransformNodes,
}: SceneRendererProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const transformerRef = useRef<Konva.Transformer>(null)
  const staticLayerRef = useRef<Konva.Layer>(null)
  const staticViewportGroupRef = useRef<Konva.Group>(null)
  const dynamicViewportGroupRef = useRef<Konva.Group>(null)
  const dynamicLayerRef = useRef<Konva.Layer>(null)
  const connectionPreviewRef = useRef<Konva.Line>(null)
  const verticalGuideRef = useRef<Konva.Line>(null)
  const horizontalGuideRef = useRef<Konva.Line>(null)
  const selectionBoundsRef = useRef<Konva.Rect>(null)
  const selectedSourceHandleRef = useRef<Konva.Circle>(null)
  const selectedTargetHandleRef = useRef<Konva.Circle>(null)
  const nodeRefs = useRef(new Map<string, Konva.Group>())
  const connectionRefs = useRef(new Map<string, Konva.Line>())
  const portRefs = useRef(new Map<string, Konva.Circle>())
  const selectionRectRefs = useRef(new Map<string, Konva.Rect>())
  const pendingSelectionRef = useRef<string[] | null>(null)
  const dragSessionRef = useRef<DragSession | null>(null)
  const dragPreviewRef = useRef<TransformUpdates>({})
  const dragFrameRef = useRef<number | null>(null)
  const pendingDragTargetRef = useRef<Konva.Node | null>(null)
  const transformFrameRef = useRef<number | null>(null)
  const marqueeSessionRef = useRef<MarqueeSession | null>(null)
  const connectionSessionRef = useRef<ConnectionSession | null>(null)
  const connectionFrameRef = useRef<number | null>(null)
  const pendingConnectionPointRef = useRef<Point | null>(null)
  const reconnectSessionRef = useRef<ReconnectSession | null>(null)
  const hoveredPortNodeIdRef = useRef<string | null>(null)
  const panSessionRef = useRef<PanSession | null>(null)
  const spacePressedRef = useRef(false)
  const pointerInsideCanvasRef = useRef(false)
  const viewportInitializedRef = useRef(false)
  const viewportTransformRef = useRef<ViewportTransform>({ x: 0, y: 0, scale: 1 })
  const pointerStatusRef = useRef<HTMLSpanElement>(null)
  const [viewport, setViewport] = useState({ width: 960, height: 640 })
  const [viewportTransform, setViewportTransform] = useState<ViewportTransform>({
    x: 0,
    y: 0,
    scale: 1,
  })
  const [marquee, setMarquee] = useState<MarqueeState | null>(null)
  const [hoveredPort, setHoveredPort] = useState<HoveredPort | null>(null)

  const rootNodes = getRootNodes(scene)
  const contentBounds = getContentBounds(scene)
  const selectedNodes = rootNodes.filter((node) =>
    selectedNodeIds.includes(node.id),
  )
  const primaryNode =
    selectedNodes.find(
      (node) => node.id === selectedNodeIds[selectedNodeIds.length - 1],
    ) ?? null
  const selectedConnection = scene.connections.find(
    (connection) => connection.id === selectedConnectionId,
  ) ?? null

  useEffect(() => {
    const container = containerRef.current

    if (!container) {
      return
    }

    const observer = new ResizeObserver(([entry]) => {
      if (!entry) {
        return
      }

      const nextViewport = {
        width: Math.max(320, Math.floor(entry.contentRect.width)),
        height: Math.max(360, Math.floor(entry.contentRect.height)),
      }
      setViewport(nextViewport)

      if (!viewportInitializedRef.current) {
        viewportInitializedRef.current = true
        commitViewportTransform(
          fillContentToViewport(nextViewport, contentBounds),
        )
      }
    })

    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.code !== 'Space' ||
        !pointerInsideCanvasRef.current ||
        event.isComposing ||
        isTextEditingTarget(event.target)
      ) {
        return
      }

      // Canvas navigation owns Space only from a canvas interaction context.
      // Text inputs, textareas, contenteditable controls and IME composition
      // keep their native Space behavior even when the pointer remains over
      // the canvas behind an Inspector or floating control.
      event.preventDefault()
      event.stopPropagation()
      spacePressedRef.current = true
      setStageCursor('grab')
    }
    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || !spacePressedRef.current) {
        return
      }

      event.preventDefault()
      event.stopPropagation()
      spacePressedRef.current = false
      if (!panSessionRef.current) {
        setStageCursor('default')
      }
    }

    window.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('keyup', handleKeyUp, true)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('keyup', handleKeyUp, true)
    }
  }, [])

  useEffect(() => {
    const cancelTransientInteraction = () => {
      pendingSelectionRef.current = null
      marqueeSessionRef.current = null
      setMarquee(null)
      setHoveredPort(null)
      clearConnectionSession()
      cancelReconnectSession()
      hideGuides()
    }

    window.addEventListener('blur', cancelTransientInteraction)
    return () => window.removeEventListener('blur', cancelTransientInteraction)
  }, [])

  useEffect(() => {
    return () => {
      cancelScheduledDrag()
      cancelScheduledConnectionPreview()
      cancelScheduledReconnect()

      if (transformFrameRef.current !== null) {
        cancelAnimationFrame(transformFrameRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (mode === 'editor') {
      return
    }

    cancelScheduledDrag()
    cancelScheduledConnectionPreview()
    cancelScheduledReconnect()
    pendingSelectionRef.current = null
    marqueeSessionRef.current = null
    connectionSessionRef.current = null
    dragSessionRef.current = null
    dragPreviewRef.current = {}
    hoveredPortNodeIdRef.current = null
    setMarquee(null)
    setHoveredPort(null)
    hideConnectionPreview()
    hideGuides()
  }, [mode])

  useEffect(() => {
    const session = reconnectSessionRef.current

    if (session && session.connection.id !== selectedConnectionId) {
      cancelReconnectSession()
    }
  }, [selectedConnectionId])

  useEffect(() => {
    setHoveredNodePorts(null)
    const transformer = transformerRef.current

    if (!transformer) {
      return
    }

    const nodeId = selectedNodeIds.length === 1 ? selectedNodeIds[0] : null
    const selectedNode = nodeId
      ? rootNodes.find((node) => node.id === nodeId)
      : null
    const selectedNodeRef = nodeId ? nodeRefs.current.get(nodeId) : undefined

    transformer.nodes(
      mode === 'editor' &&
        selectedNode &&
        !selectedNode.locked &&
        selectedNodeRef
        ? [selectedNodeRef]
        : [],
    )
    drawDynamicLayer()
  }, [mode, selectedNodeIds, scene.nodes])

  function drawDynamicLayer() {
    dynamicLayerRef.current?.batchDraw()
  }

  function setHoveredNodePorts(nodeId: string | null) {
    const nextNodeId =
      mode === 'editor' &&
      nodeId &&
      !selectedNodeIds.includes(nodeId) &&
      !connectionSessionRef.current &&
      !reconnectSessionRef.current
        ? nodeId
        : null

    if (hoveredPortNodeIdRef.current === nextNodeId) {
      return
    }

    hoveredPortNodeIdRef.current = nextNodeId
    const controlScale = 1 / viewportTransformRef.current.scale

    for (const [key, circle] of portRefs.current) {
      const endpoint = endpointFromPortKey(key)
      const node = endpoint
        ? scene.nodes.find((candidate) => candidate.id === endpoint.nodeId)
        : null
      const visible = Boolean(
        endpoint &&
          node &&
          endpoint.nodeId === nextNodeId &&
          isNodeEffectivelyVisible(scene, node),
      )

      circle.visible(visible)
      circle.listening(visible)
      circle.opacity(visible ? 0.82 : 0)
      circle.radius(5 * controlScale)
      circle.fill('#ffffff')
      circle.stroke('#2563eb')
      circle.strokeWidth(1.5 * controlScale)
    }

    if (!nextNodeId) {
      setHoveredPort(null)
    }

    drawDynamicLayer()
  }

  function drawViewportLayers() {
    staticLayerRef.current?.batchDraw()
    dynamicLayerRef.current?.batchDraw()
  }

  function applyViewportTransform(next: ViewportTransform) {
    viewportTransformRef.current = next
    staticViewportGroupRef.current?.setAttrs({
      x: next.x,
      y: next.y,
      scaleX: next.scale,
      scaleY: next.scale,
    })
    dynamicViewportGroupRef.current?.setAttrs({
      x: next.x,
      y: next.y,
      scaleX: next.scale,
      scaleY: next.scale,
    })
    drawViewportLayers()
  }

  function commitViewportTransform(next: ViewportTransform) {
    applyViewportTransform(next)
    setViewportTransform(next)
  }

  function getScenePointer(stage: Konva.Stage) {
    const pointer = stage.getPointerPosition()
    return pointer
      ? scenePointFromViewport(pointer, viewportTransformRef.current)
      : null
  }

  function updatePointerStatus(stage: Konva.Stage) {
    const point = getScenePointer(stage)
    const status = pointerStatusRef.current

    if (!status) {
      return
    }

    status.textContent = point && isPointInsideScene(point, scene)
      ? `X ${Math.round(point.x)}  Y ${Math.round(point.y)}`
      : 'X —  Y —'
  }

  function fitScene() {
    commitViewportTransform(fillContentToViewport(viewport, contentBounds))
  }

  function resetViewport() {
    commitViewportTransform(
      centerSceneAtScale(viewport, { width: scene.width, height: scene.height }, 1),
    )
  }

  function zoomAtViewportPoint(point: Point, requestedScale: number) {
    const current = viewportTransformRef.current
    const scenePoint = scenePointFromViewport(point, current)
    const nextScale = Math.min(8, Math.max(0.1, requestedScale))
    commitViewportTransform({
      x: point.x - scenePoint.x * nextScale,
      y: point.y - scenePoint.y * nextScale,
      scale: nextScale,
    })
  }

  function zoomBy(factor: number) {
    zoomAtViewportPoint(
      { x: viewport.width / 2, y: viewport.height / 2 },
      viewportTransformRef.current.scale * factor,
    )
  }

  function shouldStartPan(nativeEvent: Event) {
    const mouseEvent = nativeEvent as MouseEvent
    return spacePressedRef.current || mouseEvent.button === 1
  }

  function beginPan(nativeEvent: Event) {
    const mouseEvent = nativeEvent as MouseEvent

    if (panSessionRef.current) {
      finishPan()
    }

    nativeEvent.preventDefault()
    cancelPointerInteraction()
    cancelReconnectSession()
    panSessionRef.current = {
      startClientPointer: {
        x: mouseEvent.clientX,
        y: mouseEvent.clientY,
      },
      startTransform: { ...viewportTransformRef.current },
    }
    window.addEventListener('mousemove', handleWindowPanMove)
    window.addEventListener('mouseup', handleWindowPanEnd)
    window.addEventListener('blur', handleWindowPanEnd)
    setStageCursor('grabbing')
    return true
  }

  function updatePan(clientPointer: Point) {
    const session = panSessionRef.current

    if (!session) {
      return false
    }

    applyViewportTransform({
      ...session.startTransform,
      x:
        session.startTransform.x +
        clientPointer.x -
        session.startClientPointer.x,
      y:
        session.startTransform.y +
        clientPointer.y -
        session.startClientPointer.y,
    })
    return true
  }

  function handleWindowPanMove(event: MouseEvent) {
    updatePan({ x: event.clientX, y: event.clientY })
  }

  function handleWindowPanEnd() {
    finishPan()
  }

  function finishPan() {
    if (!panSessionRef.current) {
      return false
    }

    panSessionRef.current = null
    window.removeEventListener('mousemove', handleWindowPanMove)
    window.removeEventListener('mouseup', handleWindowPanEnd)
    window.removeEventListener('blur', handleWindowPanEnd)
    setViewportTransform({ ...viewportTransformRef.current })
    setStageCursor(spacePressedRef.current ? 'grab' : 'default')
    return true
  }

  function setStageCursor(cursor: string) {
    const stage = dynamicLayerRef.current?.getStage()

    if (stage) {
      stage.container().style.cursor = cursor
    }
  }

  function hideGuides() {
    verticalGuideRef.current?.visible(false)
    horizontalGuideRef.current?.visible(false)
    drawDynamicLayer()
  }

  function updateGuides(guides: AlignmentGuide[]) {
    const vertical = guides.find((guide) => guide.orientation === 'vertical')
    const horizontal = guides.find((guide) => guide.orientation === 'horizontal')

    if (verticalGuideRef.current) {
      verticalGuideRef.current.visible(Boolean(vertical))

      if (vertical) {
        verticalGuideRef.current.points([
          vertical.position,
          0,
          vertical.position,
          scene.height,
        ])
        verticalGuideRef.current.stroke(
          vertical.source === 'object' ? '#db2777' : '#0891b2',
        )
        verticalGuideRef.current.dash(
          vertical.source === 'grid' ? [5, 4] : [],
        )
      }
    }

    if (horizontalGuideRef.current) {
      horizontalGuideRef.current.visible(Boolean(horizontal))

      if (horizontal) {
        horizontalGuideRef.current.points([
          0,
          horizontal.position,
          scene.width,
          horizontal.position,
        ])
        horizontalGuideRef.current.stroke(
          horizontal.source === 'object' ? '#db2777' : '#0891b2',
        )
        horizontalGuideRef.current.dash(
          horizontal.source === 'grid' ? [5, 4] : [],
        )
      }
    }
  }

  function refreshConnections(
    overrides: TransformUpdates,
    affectedNodeIds: ReadonlySet<string>,
  ) {
    for (const connection of scene.connections) {
      if (
        !affectedNodeIds.has(connection.source.nodeId) &&
        !affectedNodeIds.has(connection.target.nodeId)
      ) {
        continue
      }

      const line = connectionRefs.current.get(connection.id)

      if (!line) {
        continue
      }

      const points = getConnectionRoutePoints(scene, connection, overrides)
      line.visible(Boolean(points) && isConnectionVisible(scene, connection))

      if (points) {
        line.points(points)
      }
    }
  }

  function refreshSelectedConnectionHandles(overrides: TransformUpdates) {
    if (!selectedConnection || reconnectSessionRef.current) {
      return
    }

    const source = getAnchorWorldPosition(
      scene,
      selectedConnection.source,
      overrides,
    )
    const target = getAnchorWorldPosition(
      scene,
      selectedConnection.target,
      overrides,
    )

    if (source) {
      selectedSourceHandleRef.current?.position(source)
    }

    if (target) {
      selectedTargetHandleRef.current?.position(target)
    }
  }

  function refreshPorts(
    overrides: TransformUpdates,
    affectedNodeIds: ReadonlySet<string>,
  ) {
    for (const node of scene.nodes) {
      if (isGroupNode(node) || !affectedNodeIds.has(node.id)) {
        continue
      }

      for (const port of getNodeAnchorDefinitions(node)) {
        const endpoint = { nodeId: node.id, anchorId: port.id }
        const circle = portRefs.current.get(portKey(endpoint))

        if (!circle) {
          continue
        }

        const position = getAnchorWorldPosition(scene, endpoint, overrides)
        const effectiveVisible = isNodeEffectivelyVisible(scene, node)
        const hoverVisible =
          hoveredPortNodeIdRef.current === node.id &&
          !selectedNodeIds.includes(node.id)
        const connectionVisible = Boolean(connectionSessionRef.current)
        const reconnectVisible = Boolean(reconnectSessionRef.current)
        const visible = Boolean(
          position &&
            effectiveVisible &&
            mode === 'editor' &&
            (hoverVisible || connectionVisible || reconnectVisible),
        )

        circle.visible(visible)
        circle.listening(
          visible && !reconnectVisible && (hoverVisible || connectionVisible),
        )

        if (position) {
          circle.position(position)
        }
      }
    }
  }

  function refreshSelection(overrides: TransformUpdates) {
    if (selectedNodeIds.length <= 1) {
      return
    }

    for (const node of selectedNodes) {
      const rect = selectionRectRefs.current.get(node.id)

      if (!rect) {
        continue
      }

      const bounds = getNodeBounds(scene, node, overrides)
      rect.setAttrs({
        x: bounds.left,
        y: bounds.top,
        width: bounds.width,
        height: bounds.height,
      })
    }

    const bounds = getSelectionBounds(scene, selectedNodeIds, overrides)

    if (bounds && selectionBoundsRef.current) {
      selectionBoundsRef.current.setAttrs({
        x: bounds.left,
        y: bounds.top,
        width: bounds.width,
        height: bounds.height,
      })
    }
  }

  function applyPreview(
    updates: TransformUpdates,
    guides: AlignmentGuide[],
    affectedNodeIds: ReadonlySet<string>,
  ) {
    for (const [nodeId, transform] of Object.entries(updates)) {
      nodeRefs.current.get(nodeId)?.position({
        x: transform.x,
        y: transform.y,
      })
    }

    dragPreviewRef.current = updates
    refreshConnections(updates, affectedNodeIds)
    refreshSelectedConnectionHandles(updates)
    refreshPorts(updates, affectedNodeIds)
    refreshSelection(updates)
    updateGuides(guides)
    drawDynamicLayer()
  }

  function clearMarqueeSession() {
    marqueeSessionRef.current = null
    setMarquee(null)
  }

  function hideConnectionPreview() {
    connectionPreviewRef.current?.visible(false)
    drawDynamicLayer()
  }

  function clearConnectionSession() {
    cancelScheduledConnectionPreview()
    connectionSessionRef.current = null
    hoveredPortNodeIdRef.current = null
    const controlScale = 1 / viewportTransformRef.current.scale

    for (const circle of portRefs.current.values()) {
      circle.visible(false)
      circle.listening(false)
      circle.opacity(0)
      circle.radius(5 * controlScale)
      circle.fill('#ffffff')
      circle.stroke('#2563eb')
      circle.strokeWidth(1.5 * controlScale)
    }

    hideConnectionPreview()
  }

  function cancelPointerInteraction() {
    pendingSelectionRef.current = null
    clearMarqueeSession()
    clearConnectionSession()
  }

  function handleNodePointerDown(target: Konva.Node, nativeEvent: Event) {
    if (mode !== 'editor') {
      return
    }

    clearMarqueeSession()
    setHoveredNodePorts(null)
    const nodeId = findSceneNodeId(target)

    if (!nodeId) {
      pendingSelectionRef.current = null
      return
    }

    const nextSelection = nextPointerSelection(
      selectedNodeIds,
      nodeId,
      hasSelectionModifier(nativeEvent),
    )
    pendingSelectionRef.current = nextSelection
    onConnectionSelectionChange(null)
    onSelectionChange(nextSelection)
  }

  // useCallback keeps SceneNodeRenderer memoization effective: an inline
  // resolver identity would re-render every node subtree on each stage render.
  const resolveNodeDragPosition = useCallback(
    function resolveNodeDragPosition(nodeId: string, position: Point) {
    const activeSession =
      dragSessionRef.current?.nodeId === nodeId
        ? dragSessionRef.current
        : null
    const node = getRootNodes(scene).find((candidate) => candidate.id === nodeId)
    const draggedTransform =
      activeSession?.initialTransforms[nodeId] ?? node?.transform
    const nodeIds = activeSession?.nodeIds ?? (node ? [node.id] : [])
    const initialBounds =
      activeSession?.initialBounds ??
      (nodeIds.length > 0 ? getSelectionBounds(scene, nodeIds) : null)

    if (!draggedTransform || !initialBounds || nodeIds.length === 0) {
      return position
    }

    const rawDelta = {
      x: position.x - draggedTransform.x,
      y: position.y - draggedTransform.y,
    }
    const snapResult = computeSnap(
      scene,
      nodeIds,
      initialBounds,
      rawDelta,
      {
        ...snapSettings,
        threshold: snapSettings.threshold / viewportTransformRef.current.scale,
      },
    )
    const boundedDelta = {
      x: Math.min(
        scene.width - initialBounds.right,
        Math.max(-initialBounds.left, snapResult.delta.x),
      ),
      y: Math.min(
        scene.height - initialBounds.bottom,
        Math.max(-initialBounds.top, snapResult.delta.y),
      ),
    }

    return {
      x: draggedTransform.x + boundedDelta.x,
      y: draggedTransform.y + boundedDelta.y,
    }
    },
    [scene, snapSettings],
  )

  function handleDragStart(target: Konva.Node) {
    if (mode !== 'editor') {
      return
    }

    clearMarqueeSession()
    clearConnectionSession()
    setHoveredNodePorts(null)
    setHoveredPort(null)
    const nodeId = findSceneNodeId(target)

    if (!nodeId) {
      return
    }

    let nodeIds = pendingSelectionRef.current ?? selectedNodeIds

    if (!nodeIds.includes(nodeId)) {
      nodeIds = [nodeId]
      onSelectionChange(nodeIds)
    }

    nodeIds = nodeIds.filter((id) => {
      const node = rootNodes.find((candidate) => candidate.id === id)
      return node && !node.locked
    })

    const initialBounds = getSelectionBounds(scene, nodeIds)

    if (!initialBounds) {
      pendingSelectionRef.current = null
      return
    }

    const initialTransforms: TransformUpdates = {}

    for (const id of nodeIds) {
      const node = rootNodes.find((candidate) => candidate.id === id)

      if (node) {
        initialTransforms[id] = { ...node.transform }
      }
    }

    dragSessionRef.current = {
      nodeId,
      nodeIds,
      affectedNodeIds: collectSubtreeIds(scene, nodeIds),
      initialBounds,
      initialTransforms,
    }
    pendingSelectionRef.current = null
    dragPreviewRef.current = {}
    hideGuides()
  }

  function processDragMove(target: Konva.Node) {
    const session = dragSessionRef.current

    if (!session) {
      return
    }

    const draggedTransform = session.initialTransforms[session.nodeId]

    if (!draggedTransform) {
      return
    }

    const authoritativeDelta = {
      x: target.x() - draggedTransform.x,
      y: target.y() - draggedTransform.y,
    }
    const guideSnapResult = computeSnap(
      scene,
      session.nodeIds,
      session.initialBounds,
      authoritativeDelta,
      {
        ...snapSettings,
        threshold: snapSettings.threshold / viewportTransformRef.current.scale,
      },
    )
    const updates: TransformUpdates = {}

    for (const nodeId of session.nodeIds) {
      const transform = session.initialTransforms[nodeId]

      if (!transform) {
        continue
      }

      updates[nodeId] = {
        ...transform,
        x: transform.x + authoritativeDelta.x,
        y: transform.y + authoritativeDelta.y,
      }
    }

    applyPreview(
      updates,
      guideSnapResult.guides,
      session.affectedNodeIds,
    )
  }

  function scheduleDragMove(target: Konva.Node) {
    pendingDragTargetRef.current = target

    if (dragFrameRef.current !== null) {
      return
    }

    dragFrameRef.current = requestAnimationFrame(() => {
      dragFrameRef.current = null
      const pendingTarget = pendingDragTargetRef.current
      pendingDragTargetRef.current = null

      if (pendingTarget) {
        processDragMove(pendingTarget)
      }
    })
  }

  function cancelScheduledDrag() {
    if (dragFrameRef.current !== null) {
      cancelAnimationFrame(dragFrameRef.current)
      dragFrameRef.current = null
    }

    pendingDragTargetRef.current = null
  }

  function flushScheduledDrag(target: Konva.Node) {
    if (dragFrameRef.current !== null) {
      cancelAnimationFrame(dragFrameRef.current)
      dragFrameRef.current = null
    }

    pendingDragTargetRef.current = null
    processDragMove(target)
  }

  function handleDragEnd(target: Konva.Node) {
    flushScheduledDrag(target)
    const session = dragSessionRef.current

    if (!session) {
      dragPreviewRef.current = {}
      hideGuides()
      return
    }

    const draggedTransform = session.initialTransforms[session.nodeId]
    let updates = dragPreviewRef.current

    if (draggedTransform && session.nodeIds.length > 0) {
      const rawDelta = {
        x: target.x() - draggedTransform.x,
        y: target.y() - draggedTransform.y,
      }
      const snapResult = computeSnap(
        scene,
        session.nodeIds,
        session.initialBounds,
        rawDelta,
        {
          ...snapSettings,
          threshold: snapSettings.threshold / viewportTransformRef.current.scale,
        },
      )

      updates = {}
      for (const nodeId of session.nodeIds) {
        const transform = session.initialTransforms[nodeId]

        if (transform) {
          updates[nodeId] = {
            ...transform,
            x: transform.x + snapResult.delta.x,
            y: transform.y + snapResult.delta.y,
          }
        }
      }
    }

    if (Object.keys(updates).length > 0) {
      onTransformNodes(updates)
    }

    pendingSelectionRef.current = null
    dragSessionRef.current = null
    dragPreviewRef.current = {}
    hideGuides()
  }

  function processTransformPreview() {
    if (selectedNodeIds.length !== 1) {
      return
    }

    const nodeId = selectedNodeIds[0]
    const node = nodeId
      ? rootNodes.find((candidate) => candidate.id === nodeId)
      : null
    const group = nodeId ? nodeRefs.current.get(nodeId) : undefined

    if (!node || !group || node.locked) {
      return
    }

    const updates = { [node.id]: getPreviewTransform(node, group) }
    const affectedNodeIds = collectSubtreeIds(scene, [node.id])
    refreshConnections(updates, affectedNodeIds)
    refreshSelectedConnectionHandles(updates)
    refreshPorts(updates, affectedNodeIds)
    drawDynamicLayer()
  }

  function scheduleTransformPreview() {
    if (transformFrameRef.current !== null) {
      return
    }

    transformFrameRef.current = requestAnimationFrame(() => {
      transformFrameRef.current = null
      processTransformPreview()
    })
  }

  function handleTransformEnd() {
    if (transformFrameRef.current !== null) {
      cancelAnimationFrame(transformFrameRef.current)
      transformFrameRef.current = null
    }

    if (selectedNodeIds.length !== 1) {
      return
    }

    const nodeId = selectedNodeIds[0]
    const node = nodeId
      ? rootNodes.find((candidate) => candidate.id === nodeId)
      : null
    const group = nodeId ? nodeRefs.current.get(nodeId) : undefined

    if (!node || !group || node.locked) {
      return
    }

    const preview = getPreviewTransform(node, group)
    const aspectRatio = node.transform.width / node.transform.height
    const componentSize = !isGroupNode(node)
      ? builtInComponentRegistry.get(node.type)?.definition.size
      : null
    const minimumWidth = isGroupNode(node)
      ? Math.max(GROUP_MIN_SIZE, GROUP_MIN_SIZE * aspectRatio)
      : Math.max(
          componentSize?.minWidth ?? 1,
          (componentSize?.minHeight ?? 1) * aspectRatio,
        )
    const nextWidth = Math.max(minimumWidth, preview.width)
    const nextHeight = nextWidth / aspectRatio

    if (isGroupNode(node)) {
      group.scaleX(nextWidth / node.props.designWidth)
      group.scaleY(nextHeight / node.props.designHeight)
    } else {
      group.scaleX(1)
      group.scaleY(1)
    }

    onTransformNodes({
      [node.id]: {
        x: group.x(),
        y: group.y(),
        width: nextWidth,
        height: nextHeight,
        rotation: group.rotation(),
      },
    })
  }

  function beginMarqueeCandidate(stage: Konva.Stage, nativeEvent: Event) {
    if (mode !== 'editor') {
      return
    }

    const mouseEvent = nativeEvent as MouseEvent

    if (mouseEvent.button !== undefined && mouseEvent.button !== 0) {
      return
    }

    const pointer = getScenePointer(stage)

    if (!pointer || !isPointInsideScene(pointer, scene)) {
      return
    }

    pendingSelectionRef.current = null
    clearMarqueeSession()
    marqueeSessionRef.current = {
      start: pointer,
      current: pointer,
      additive: hasSelectionModifier(nativeEvent),
      active: false,
    }
  }

  function updateMarquee(stage: Konva.Stage) {
    const session = marqueeSessionRef.current
    const pointer = getScenePointer(stage)

    if (!session || !pointer) {
      return
    }

    const movedEnough =
      Math.abs(pointer.x - session.start.x) >= MARQUEE_THRESHOLD / viewportTransformRef.current.scale ||
      Math.abs(pointer.y - session.start.y) >= MARQUEE_THRESHOLD / viewportTransformRef.current.scale
    const nextSession: MarqueeSession = {
      ...session,
      current: pointer,
      active: session.active || movedEnough,
    }

    marqueeSessionRef.current = nextSession
    setMarquee(
      nextSession.active
        ? {
            start: nextSession.start,
            current: nextSession.current,
            additive: nextSession.additive,
          }
        : null,
    )
  }

  function finishMarquee() {
    const session = marqueeSessionRef.current

    clearMarqueeSession()
    pendingSelectionRef.current = null

    if (!session) {
      return
    }

    if (!session.active) {
      if (!session.additive) {
        onSelectionChange([])
        onConnectionSelectionChange(null)
      }
      return
    }

    const bounds = normalizeMarquee(session)
    const matchedIds = rootNodes
      .filter(
        (node) =>
          node.visible &&
          !node.locked &&
          boundsIntersect(bounds, getNodeBounds(scene, node)),
      )
      .map((node) => node.id)

    onConnectionSelectionChange(null)
    onSelectionChange(
      session.additive
        ? Array.from(new Set([...selectedNodeIds, ...matchedIds]))
        : matchedIds,
    )
  }

  function beginConnection(endpoint: ConnectionEndpoint) {
    const point = getAnchorWorldPosition(scene, endpoint)

    if (!point) {
      return
    }

    pendingSelectionRef.current = null
    clearMarqueeSession()
    setHoveredPort(null)
    hoveredPortNodeIdRef.current = null
    connectionSessionRef.current = { source: endpoint }
    const controlScale = 1 / viewportTransformRef.current.scale

    for (const [key, circle] of portRefs.current) {
      const candidateEndpoint = endpointFromPortKey(key)
      const node = candidateEndpoint
        ? scene.nodes.find((candidate) => candidate.id === candidateEndpoint.nodeId)
        : null
      const visible = Boolean(
        node && isNodeEffectivelyVisible(scene, node),
      )

      circle.visible(visible)
      circle.listening(visible)
      circle.opacity(visible ? 0.55 : 0)
      circle.radius(5 * controlScale)
      circle.fill('#ffffff')
      circle.stroke('#2563eb')
      circle.strokeWidth(1.5 * controlScale)
    }

    const points = getConnectionPreviewRoutePoints(scene, endpoint, point)
    connectionPreviewRef.current?.points(
      points ?? [point.x, point.y, point.x, point.y],
    )
    connectionPreviewRef.current?.visible(true)
    drawDynamicLayer()
    onSelectionChange([])
    onConnectionSelectionChange(null)
  }

  function processConnectionPreview(point: Point) {
    const session = connectionSessionRef.current

    if (!session) {
      return
    }

    const points = getConnectionPreviewRoutePoints(scene, session.source, point)
    if (!points) {
      return
    }

    connectionPreviewRef.current?.points(points)
    drawDynamicLayer()
  }

  function scheduleConnectionPreview(stage: Konva.Stage) {
    const pointer = getScenePointer(stage)

    if (!pointer) {
      return
    }

    pendingConnectionPointRef.current = pointer

    if (connectionFrameRef.current !== null) {
      return
    }

    connectionFrameRef.current = requestAnimationFrame(() => {
      connectionFrameRef.current = null
      const point = pendingConnectionPointRef.current

      if (point) {
        processConnectionPreview(point)
      }
    })
  }

  function cancelScheduledConnectionPreview() {
    if (connectionFrameRef.current !== null) {
      cancelAnimationFrame(connectionFrameRef.current)
      connectionFrameRef.current = null
    }

    pendingConnectionPointRef.current = null
  }

  function finishConnection(target: Konva.Node) {
    const session = connectionSessionRef.current
    const targetEndpoint = findPortEndpoint(target)
    clearConnectionSession()

    if (!session || !targetEndpoint) {
      return
    }

    const normalized = normalizeVisualConnectionEndpoints(
      scene,
      session.source,
      targetEndpoint,
    )

    if (normalized) {
      onCreateConnection(normalized.source, normalized.target)
    }
  }

  function handleStageMouseUp(target: Konva.Node) {
    if (connectionSessionRef.current) {
      finishConnection(target)
      return
    }

    if (marqueeSessionRef.current) {
      finishMarquee()
      return
    }

    if (!dragSessionRef.current) {
      pendingSelectionRef.current = null
    }
  }

  function handlePortEnter(target: Konva.Circle, endpoint: ConnectionEndpoint) {
    const node = scene.nodes.find((candidate) => candidate.id === endpoint.nodeId)
    const port = node ? getAnchorDefinition(node, endpoint.anchorId) : null
    const position = getAnchorWorldPosition(scene, endpoint)

    if (!port || !position) {
      return
    }

    const connecting = connectionSessionRef.current
    const validTarget = connecting
      ? Boolean(normalizeVisualConnectionEndpoints(scene, connecting.source, endpoint))
      : false
    const accent = connecting
      ? validTarget
        ? '#16a34a'
        : '#dc2626'
      : '#2563eb'

    target.radius(7 / viewportTransformRef.current.scale)
    target.fill(accent)
    target.stroke('#ffffff')
    target.strokeWidth(2 / viewportTransformRef.current.scale)
    target.opacity(1)
    setStageCursor('crosshair')
    setHoveredPort({
      endpoint,
      title: port.title,
      x: position.x,
      y: position.y,
    })
    drawDynamicLayer()
  }

  function handlePortLeave(target: Konva.Circle) {
    if (reconnectSessionRef.current) {
      return
    }

    const controlScale = 1 / viewportTransformRef.current.scale
    const hoverVisible = Boolean(hoveredPortNodeIdRef.current)
    target.radius(5 * controlScale)
    target.fill('#ffffff')
    target.stroke('#2563eb')
    target.strokeWidth(1.5 * controlScale)
    target.opacity(connectionSessionRef.current ? 0.55 : hoverVisible ? 0.82 : 0)
    setStageCursor('default')
    setHoveredPort(null)
    drawDynamicLayer()
  }


  const {
    beginReconnect,
    scheduleReconnectPreview,
    finishReconnect,
    cancelReconnectSession,
    cancelScheduledReconnect,
  } = useConnectionReconnect({
    scene,
    mode,
    selectedConnection,
    viewportTransformRef,
    hoveredPortNodeIdRef,
    connectionRefs,
    portRefs,
    connectionPreviewRef,
    selectedSourceHandleRef,
    selectedTargetHandleRef,
    reconnectSessionRef,
    getScenePointer,
    setHoveredPort,
    setHoveredNodePorts,
    clearMarqueeSession,
    clearConnectionSession,
    setStageCursor,
    drawDynamicLayer,
    onReconnectConnection,
  })

  // Navigator may inspect descendants and locked nodes. Keep transform handles
  // root-scoped, but show their selection through the existing passive overlay.
  const inspectedNodes = scene.nodes.filter((node) => selectedNodeIds.includes(node.id))
  const inspectedNode = inspectedNodes.find((node) => node.id === selectedNodeIds.at(-1))
  const visibleSelection = inspectedNodes.filter((node) => isNodeEffectivelyVisible(scene, node))
  const outlinedNodes = visibleSelection.filter((node) =>
    selectedNodeIds.length > 1 || node.parentId !== null || node.locked,
  )
  const selectionBounds =
    visibleSelection.length > 1
      ? getSelectionBounds(scene, visibleSelection.map((node) => node.id))
      : null
  const marqueeBounds = marquee ? normalizeMarquee(marquee) : null
  const transformNode = selectedNodeIds.length === 1 ? primaryNode : null
  const transformComponentSize =
    transformNode && !isGroupNode(transformNode)
      ? builtInComponentRegistry.get(transformNode.type)?.definition.size
      : null
  const minimumTransformWidth =
    transformNode && isGroupNode(transformNode)
      ? GROUP_MIN_SIZE
      : transformComponentSize?.minWidth ?? 1
  const minimumTransformHeight =
    transformNode && isGroupNode(transformNode)
      ? GROUP_MIN_SIZE
      : transformComponentSize?.minHeight ?? 1

  const gridSize = Math.max(4, snapSettings.gridSize)
  const verticalGridLines = gridVisible
    ? buildGridCoordinates(0, scene.width, gridSize)
    : []
  const horizontalGridLines = gridVisible
    ? buildGridCoordinates(0, scene.height, gridSize)
    : []
  const visualControlScale = 1 / viewportTransform.scale
  const darkBackground = isDarkBackground(scene.background)
  const minorGridStroke = darkBackground
    ? 'rgba(203, 213, 225, 0.16)'
    : 'rgba(100, 116, 139, 0.14)'
  const majorGridStroke = darkBackground
    ? 'rgba(148, 163, 184, 0.28)'
    : 'rgba(71, 85, 105, 0.22)'
  const selectedSourcePosition = selectedConnection
    ? getAnchorWorldPosition(scene, selectedConnection.source)
    : null
  const selectedTargetPosition = selectedConnection
    ? getAnchorWorldPosition(scene, selectedConnection.target)
    : null
  const tooltipText = hoveredPort ? hoveredPort.title : ''
  const tooltipWidth = Math.max(88, tooltipText.length * 12 + 18)

  return (
    <div
      ref={containerRef}
      className="konva-host"
    >
      <Stage
        width={viewport.width}
        height={viewport.height}
        onMouseEnter={() => {
          pointerInsideCanvasRef.current = true
        }}
        onWheel={(event) => {
          const evt = event.evt
          evt.preventDefault()
          const stage = event.target.getStage()
          const current = viewportTransformRef.current

          if (evt.ctrlKey || evt.metaKey) {
            const pointer = stage?.getPointerPosition()

            if (!pointer) {
              return
            }

            const factor = evt.deltaY > 0
              ? 1 / VIEWPORT_ZOOM_FACTOR
              : VIEWPORT_ZOOM_FACTOR
            zoomAtViewportPoint(pointer, current.scale * factor)
          } else {
            applyViewportTransform({
              ...current,
              x: current.x - evt.deltaX,
              y: current.y - evt.deltaY,
            })
            setViewportTransform({ ...viewportTransformRef.current })
          }
        }}
        onMouseDown={(event) => {
          if (shouldStartPan(event.evt) && beginPan(event.evt)) {
            return
          }

          const handleRole = findConnectionHandleRole(event.target)

          if (handleRole) {
            pendingSelectionRef.current = null
            clearMarqueeSession()
            clearConnectionSession()
            return
          }

          if (isInsideTransformer(event.target, transformerRef.current)) {
            cancelPointerInteraction()
            return
          }

          const portEndpoint = findPortEndpoint(event.target)

          if (portEndpoint) {
            beginConnection(portEndpoint)
            return
          }

          const connectionId = findConnectionId(event.target)

          if (connectionId) {
            cancelPointerInteraction()
            onSelectionChange([])
            onConnectionSelectionChange(connectionId)
            return
          }

          const nodeId = findSceneNodeId(event.target)

          if (nodeId) {
            handleNodePointerDown(event.target, event.evt)
          } else {
            const stage = event.target.getStage()

            if (stage) {
              beginMarqueeCandidate(stage, event.evt)
            }
          }
        }}
        onTouchStart={(event) => {
          cancelPointerInteraction()
          const nodeId = findSceneNodeId(event.target)

          if (nodeId) {
            handleNodePointerDown(event.target, event.evt)
          } else if (mode === 'editor') {
            onSelectionChange([])
            onConnectionSelectionChange(null)
          }
        }}
        onMouseMove={(event) => {
          const stage = event.target.getStage()

          if (!stage) {
            return
          }

          updatePointerStatus(stage)

          if (
            panSessionRef.current &&
            updatePan({ x: event.evt.clientX, y: event.evt.clientY })
          ) {
            return
          }

          if (
            !connectionSessionRef.current &&
            !reconnectSessionRef.current &&
            !marqueeSessionRef.current &&
            !dragSessionRef.current
          ) {
            const portEndpoint = findPortEndpoint(event.target)
            setHoveredNodePorts(
              portEndpoint?.nodeId ?? findSceneNodeId(event.target),
            )
          }

          if (connectionSessionRef.current) {
            scheduleConnectionPreview(stage)
          } else {
            updateMarquee(stage)
          }
        }}
        onMouseUp={(event) => {
          if (!finishPan()) {
            handleStageMouseUp(event.target)
          }
        }}
        onMouseLeave={() => {
          pointerInsideCanvasRef.current = false
          if (pointerStatusRef.current) {
            pointerStatusRef.current.textContent = 'X —  Y —'
          }
          if (!panSessionRef.current) {
            setStageCursor('default')
          }
          setHoveredNodePorts(null)
          setHoveredPort(null)
          cancelReconnectSession()
          cancelPointerInteraction()
        }}
        onDragStart={(event) => {
          if (!findConnectionHandleRole(event.target)) {
            handleDragStart(event.target)
          }
        }}
        onDragMove={(event) => {
          if (!findConnectionHandleRole(event.target)) {
            scheduleDragMove(event.target)
          }
        }}
        onDragEnd={(event) => {
          if (!findConnectionHandleRole(event.target)) {
            handleDragEnd(event.target)
          }
        }}
      >
        <Layer ref={staticLayerRef} listening={false}>
          <Rect
            x={0}
            y={0}
            width={viewport.width}
            height={viewport.height}
            fill="#d9dee5"
            listening={false}
          />
          <Group
            ref={staticViewportGroupRef}
            x={viewportTransform.x}
            y={viewportTransform.y}
            scaleX={viewportTransform.scale}
            scaleY={viewportTransform.scale}
          >
            <Rect
              x={0}
              y={0}
              width={scene.width}
              height={scene.height}
              fill={scene.background}
              shadowColor="rgba(15, 23, 42, 0.28)"
              shadowBlur={18 * visualControlScale}
              shadowOffsetX={0}
              shadowOffsetY={5 * visualControlScale}
              listening={false}
            />

            {verticalGridLines.map((x) => {
              const isMajor = Math.round(x / gridSize) % 5 === 0
              return (
                <Line
                  key={`grid-x-${x}`}
                  points={[x, 0, x, scene.height]}
                  stroke={isMajor ? majorGridStroke : minorGridStroke}
                  strokeWidth={(isMajor ? 0.8 : 0.6) * visualControlScale}
                  perfectDrawEnabled={false}
                />
              )
            })}

            {horizontalGridLines.map((y) => {
              const isMajor = Math.round(y / gridSize) % 5 === 0
              return (
                <Line
                  key={`grid-y-${y}`}
                  points={[0, y, scene.width, y]}
                  stroke={isMajor ? majorGridStroke : minorGridStroke}
                  strokeWidth={(isMajor ? 0.8 : 0.6) * visualControlScale}
                  perfectDrawEnabled={false}
                />
              )
            })}
          </Group>
        </Layer>

        <Layer ref={dynamicLayerRef} listening={mode === 'editor'}>
          <Group
            ref={dynamicViewportGroupRef}
            x={viewportTransform.x}
            y={viewportTransform.y}
            scaleX={viewportTransform.scale}
            scaleY={viewportTransform.scale}
          >
            {scene.connections.map((connection) => {
              const points = getConnectionRoutePoints(scene, connection)

              if (!points || !isConnectionVisible(scene, connection)) {
                return null
              }

              const selected = selectedConnectionId === connection.id
              const dash =
                connection.style.dash === 'dashed' ? [10, 7] : undefined

              return (
                <Line
                  key={connection.id}
                  ref={(instance) => {
                    if (instance) {
                      connectionRefs.current.set(connection.id, instance)
                    } else {
                      connectionRefs.current.delete(connection.id)
                    }
                  }}
                  id={`${CONNECTION_PREFIX}${connection.id}`}
                  points={points}
                  stroke={selected ? '#2563eb' : connection.style.stroke}
                  strokeWidth={
                    selected
                      ? connection.style.strokeWidth + 2
                      : connection.style.strokeWidth
                  }
                  dash={dash}
                  lineCap="round"
                  lineJoin="round"
                  hitStrokeWidth={18}
                  perfectDrawEnabled={false}
                  listening={mode === 'editor'}
                />
              )
            })}

            {rootNodes.map((node) => (
              <SceneNodeRenderer
                key={node.id}
                ref={(instance) => {
                  if (instance) {
                    nodeRefs.current.set(node.id, instance)
                  } else {
                    nodeRefs.current.delete(node.id)
                  }
                }}
                scene={scene}
                node={node}
                transform={node.transform}
                editorMode={mode === 'editor'}
                selectable
                resolveDragPosition={resolveNodeDragPosition}
              />
            ))}

            <Transformer
              ref={transformerRef}
              enabledAnchors={[...CORNER_ANCHORS]}
              rotateEnabled
              flipEnabled={false}
              keepRatio
              shiftBehavior="none"
              borderStroke="#2563eb"
              borderStrokeWidth={1.5 * visualControlScale}
              anchorFill="#2563eb"
              anchorStroke="#ffffff"
              anchorSize={9 * visualControlScale}
              rotateAnchorOffset={24 * visualControlScale}
              boundBoxFunc={(oldBox, newBox) => {
                const currentViewport = viewportTransformRef.current
                const minimumBoxWidth =
                  minimumTransformWidth * currentViewport.scale
                const minimumBoxHeight =
                  minimumTransformHeight * currentViewport.scale

                if (
                  Math.abs(newBox.width) < minimumBoxWidth ||
                  Math.abs(newBox.height) < minimumBoxHeight
                ) {
                  return oldBox
                }
                const sceneLeft =
                  (newBox.x - currentViewport.x) / currentViewport.scale
                const sceneTop =
                  (newBox.y - currentViewport.y) / currentViewport.scale
                const sceneWidth = newBox.width / currentViewport.scale
                const sceneHeight = newBox.height / currentViewport.scale

                if (
                  sceneLeft < 0 ||
                  sceneTop < 0 ||
                  sceneLeft + sceneWidth > scene.width ||
                  sceneTop + sceneHeight > scene.height
                ) {
                  return oldBox
                }

                return newBox
              }}
              onTransform={scheduleTransformPreview}
              onTransformEnd={handleTransformEnd}
            />

            {outlinedNodes.map((node) => {
                const bounds = getNodeBounds(scene, node)

                return (
                  <Rect
                    key={node.id}
                    ref={(instance) => {
                      if (instance) {
                        selectionRectRefs.current.set(node.id, instance)
                      } else {
                        selectionRectRefs.current.delete(node.id)
                      }
                    }}
                    x={bounds.left}
                    y={bounds.top}
                    width={bounds.width}
                    height={bounds.height}
                    stroke="#2563eb"
                    strokeWidth={1}
                    dash={[5, 4]}
                    listening={false}
                  />
                )
              })}

            {selectionBounds && (
              <Rect
                ref={selectionBoundsRef}
                x={selectionBounds.left}
                y={selectionBounds.top}
                width={selectionBounds.width}
                height={selectionBounds.height}
                stroke="#0284c7"
                strokeWidth={1.5}
                dash={[9, 5]}
                listening={false}
              />
            )}

            <Line
              ref={verticalGuideRef}
              points={[0, 0, 0, viewport.height]}
              visible={false}
              stroke="#db2777"
              strokeWidth={1}
              perfectDrawEnabled={false}
              listening={false}
            />
            <Line
              ref={horizontalGuideRef}
              points={[0, 0, viewport.width, 0]}
              visible={false}
              stroke="#db2777"
              strokeWidth={1}
              perfectDrawEnabled={false}
              listening={false}
            />

            {marqueeBounds && (
              <Rect
                x={marqueeBounds.left}
                y={marqueeBounds.top}
                width={marqueeBounds.width}
                height={marqueeBounds.height}
                fill="rgba(37, 99, 235, 0.12)"
                stroke="#2563eb"
                strokeWidth={1}
                dash={[6, 4]}
                listening={false}
              />
            )}

            <Line
              ref={connectionPreviewRef}
              points={[0, 0, 0, 0]}
              visible={false}
              stroke="#0f766e"
              strokeWidth={3}
              dash={[8, 6]}
              lineCap="round"
              lineJoin="round"
              perfectDrawEnabled={false}
              listening={false}
            />

            {mode === 'editor' &&
            selectedSourcePosition &&
            selectedTargetPosition && (
              <>
                <Circle
                  ref={selectedSourceHandleRef}
                  id={`${CONNECTION_HANDLE_PREFIX}source`}
                  x={selectedSourcePosition.x}
                  y={selectedSourcePosition.y}
                  radius={7 * visualControlScale}
                  fill="#ffffff"
                  stroke="#2563eb"
                  strokeWidth={2}
                  hitStrokeWidth={12 * visualControlScale}
                  draggable
                  onMouseEnter={() => setStageCursor('grab')}
                  onMouseLeave={() => {
                    if (!reconnectSessionRef.current) {
                      setStageCursor('default')
                    }
                  }}
                  onDragStart={(event) =>
                    beginReconnect('source', event.target as Konva.Circle)
                  }
                  onDragMove={(event) =>
                    scheduleReconnectPreview(event.target as Konva.Circle)
                  }
                  onDragEnd={(event) =>
                    finishReconnect(event.target as Konva.Circle)
                  }
                />
                <Circle
                  ref={selectedTargetHandleRef}
                  id={`${CONNECTION_HANDLE_PREFIX}target`}
                  x={selectedTargetPosition.x}
                  y={selectedTargetPosition.y}
                  radius={7 * visualControlScale}
                  fill="#2563eb"
                  stroke="#ffffff"
                  strokeWidth={2}
                  hitStrokeWidth={12 * visualControlScale}
                  draggable
                  onMouseEnter={() => setStageCursor('grab')}
                  onMouseLeave={() => {
                    if (!reconnectSessionRef.current) {
                      setStageCursor('default')
                    }
                  }}
                  onDragStart={(event) =>
                    beginReconnect('target', event.target as Konva.Circle)
                  }
                  onDragMove={(event) =>
                    scheduleReconnectPreview(event.target as Konva.Circle)
                  }
                  onDragEnd={(event) =>
                    finishReconnect(event.target as Konva.Circle)
                  }
                />
              </>
            )}

            {mode === 'editor' &&
              scene.nodes.filter((node) => !isGroupNode(node)).flatMap((node) => {
                if (!isNodeEffectivelyVisible(scene, node)) {
                  return []
                }

                return getNodeAnchorDefinitions(node).map((port) => {
                  const endpoint = { nodeId: node.id, anchorId: port.id }
                  const position = getAnchorWorldPosition(scene, endpoint)

                  if (!position) {
                    return null
                  }

                  return (
                    <Circle
                      key={portKey(endpoint)}
                      ref={(instance) => {
                        if (instance) {
                          portRefs.current.set(portKey(endpoint), instance)
                        } else {
                          portRefs.current.delete(portKey(endpoint))
                        }
                      }}
                      id={`${PORT_PREFIX}${node.id}::${port.id}`}
                      x={position.x}
                      y={position.y}
                      radius={5 * visualControlScale}
                      fill="#ffffff"
                      stroke="#2563eb"
                      strokeWidth={1.5 * visualControlScale}
                      hitStrokeWidth={10 * visualControlScale}
                      perfectDrawEnabled={false}
                      visible={false}
                      listening={false}
                      opacity={0}
                      onMouseEnter={(event) =>
                        handlePortEnter(event.target as Konva.Circle, endpoint)
                      }
                      onMouseLeave={(event) =>
                        handlePortLeave(event.target as Konva.Circle)
                      }
                    />
                  )
                })
              })}

            {hoveredPort && (
              <Group listening={false}>
                <Rect
                  x={hoveredPort.x + 12}
                  y={hoveredPort.y - 34}
                  width={tooltipWidth}
                  height={26}
                  fill="#0f172a"
                  opacity={0.94}
                  cornerRadius={5}
                />
                <Text
                  x={hoveredPort.x + 20}
                  y={hoveredPort.y - 28}
                  width={tooltipWidth - 16}
                  text={tooltipText}
                  fill="#f8fafc"
                  fontSize={12}
                  listening={false}
                />
              </Group>
            )}
          </Group>
        </Layer>
      </Stage>


      <SceneViewportHud
        scene={scene}
        mode={mode}
        viewportTransform={viewportTransform}
        isConnecting={Boolean(connectionSessionRef.current)}
        selectedConnectionId={selectedConnectionId}
        selectedConnection={selectedConnection}
        selectedNodeIds={selectedNodeIds}
        inspectedNode={inspectedNode ?? null}
        pointerStatusRef={pointerStatusRef}
        onZoomBy={zoomBy}
        onResetViewport={resetViewport}
        onFitScene={fitScene}
      />
    </div>
  )
}
