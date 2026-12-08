import { useRef, type RefObject } from 'react'
import type Konva from 'konva'
import {
  getAnchorWorldPosition,
  getNodeAnchorDefinitions,
  isNodeEffectivelyVisible,
} from '../scene/anchors'
import {
  hasDuplicateConnection,
  resolveReconnectedEndpoints,
  type ConnectionEndpointRole,
} from '../scene/connection-commands'
import {
  getConnectionPreviewRoutePoints,
  getConnectionRoutePoints,
} from '../scene/connection-routing'
import {
  isGroupNode,
  type ConnectionEndpoint,
  type SceneConnection,
  type SceneDocument,
} from '../scene/model'
import type { ViewportTransform } from '../editor/viewport'
import {
  endpointFromPortKey,
  portKey,
  RECONNECT_SNAP_RADIUS,
  reverseFlattenedPoints,
  type HoveredPort,
  type Point,
  type ReconnectCandidate,
  type ReconnectSession,
} from './scene-renderer-helpers'

type UseConnectionReconnectParams = {
  scene: SceneDocument
  mode: 'editor' | 'preview'
  selectedConnection: SceneConnection | null
  viewportTransformRef: RefObject<ViewportTransform>
  hoveredPortNodeIdRef: RefObject<string | null>
  connectionRefs: RefObject<Map<string, Konva.Line>>
  portRefs: RefObject<Map<string, Konva.Circle>>
  connectionPreviewRef: RefObject<Konva.Line | null>
  selectedSourceHandleRef: RefObject<Konva.Circle | null>
  selectedTargetHandleRef: RefObject<Konva.Circle | null>
  reconnectSessionRef: RefObject<ReconnectSession | null>
  getScenePointer: (stage: Konva.Stage) => Point | null
  setHoveredPort: (port: HoveredPort | null) => void
  setHoveredNodePorts: (nodeId: string | null) => void
  clearMarqueeSession: () => void
  clearConnectionSession: () => void
  setStageCursor: (cursor: string) => void
  drawDynamicLayer: () => void
  onReconnectConnection: (
    connectionId: string,
    role: ConnectionEndpointRole,
    endpoint: ConnectionEndpoint,
  ) => boolean
}

export function useConnectionReconnect({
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
}: UseConnectionReconnectParams) {
  const reconnectFrameRef = useRef<number | null>(null)
  const pendingReconnectHandleRef = useRef<Konva.Circle | null>(null)
  const reconnectCandidateKeyRef = useRef<string | null>(null)

  function isReconnectEndpointValid(
    session: ReconnectSession,
    endpoint: ConnectionEndpoint,
  ) {
    const resolved = resolveReconnectedEndpoints(
      scene,
      session.connection,
      session.role,
      endpoint,
    )

    return Boolean(
      resolved &&
        !hasDuplicateConnection(
          scene,
          resolved.source,
          resolved.target,
          session.connection.id,
        ),
    )
  }

  function styleReconnectPort(
    session: ReconnectSession,
    endpoint: ConnectionEndpoint,
    circle: Konva.Circle,
  ) {
    const valid = isReconnectEndpointValid(session, endpoint)
    circle.opacity(valid ? 1 : 0.18)
    circle.radius(5 / viewportTransformRef.current.scale)
    circle.fill('#ffffff')
    circle.stroke(valid ? '#16a34a' : '#94a3b8')
    circle.strokeWidth(1.5 / viewportTransformRef.current.scale)
    circle.listening(false)
  }

  function showReconnectPorts(session: ReconnectSession) {
    hoveredPortNodeIdRef.current = null

    for (const [key, circle] of portRefs.current) {
      const endpoint = endpointFromPortKey(key)

      if (!endpoint) {
        continue
      }

      const node = scene.nodes.find(
        (candidate) => candidate.id === endpoint.nodeId,
      )
      circle.visible(
        Boolean(node && isNodeEffectivelyVisible(scene, node)),
      )
      styleReconnectPort(session, endpoint, circle)
    }
  }

  function restorePortPresentation() {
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
  }

  function updateReconnectCandidateHighlight(
    session: ReconnectSession,
    candidate: ReconnectCandidate | null,
  ) {
    const previousKey = reconnectCandidateKeyRef.current

    if (previousKey) {
      const previousCircle = portRefs.current.get(previousKey)
      const previousEndpoint = endpointFromPortKey(previousKey)

      if (previousCircle && previousEndpoint) {
        styleReconnectPort(session, previousEndpoint, previousCircle)
      }
    }

    reconnectCandidateKeyRef.current = candidate
      ? portKey(candidate.endpoint)
      : null

    if (candidate) {
      const circle = portRefs.current.get(portKey(candidate.endpoint))

      if (circle) {
        circle.opacity(1)
        circle.radius(8 / viewportTransformRef.current.scale)
        circle.fill('#16a34a')
        circle.stroke('#ffffff')
        circle.strokeWidth(2 / viewportTransformRef.current.scale)
      }
    }
  }

  function findReconnectCandidate(
    session: ReconnectSession,
    point: Point,
  ): ReconnectCandidate | null {
    let nearest: ReconnectCandidate | null = null
    let nearestDistanceSquared = (RECONNECT_SNAP_RADIUS / viewportTransformRef.current.scale) ** 2

    for (const node of scene.nodes) {
      if (isGroupNode(node) || !isNodeEffectivelyVisible(scene, node)) {
        continue
      }

      for (const port of getNodeAnchorDefinitions(node)) {
        const endpoint = { nodeId: node.id, anchorId: port.id }
        const position = getAnchorWorldPosition(scene, endpoint)

        if (!position) {
          continue
        }

        const deltaX = point.x - position.x
        const deltaY = point.y - position.y
        const distanceSquared = deltaX * deltaX + deltaY * deltaY

        if (distanceSquared > nearestDistanceSquared) {
          continue
        }

        const resolved = resolveReconnectedEndpoints(
          scene,
          session.connection,
          session.role,
          endpoint,
        )

        if (
          !resolved ||
          hasDuplicateConnection(
            scene,
            resolved.source,
            resolved.target,
            session.connection.id,
          )
        ) {
          continue
        }

        nearestDistanceSquared = distanceSquared
        nearest = {
          endpoint,
          position,
          connection: {
            ...session.connection,
            source: resolved.source,
            target: resolved.target,
          },
        }
      }
    }

    return nearest
  }

  function getFloatingReconnectPoints(
    session: ReconnectSession,
    point: Point,
  ) {
    const fixedEndpoint =
      session.role === 'source'
        ? session.connection.target
        : session.connection.source
    const points = getConnectionPreviewRoutePoints(
      scene,
      fixedEndpoint,
      point,
    )

    if (!points) {
      return null
    }

    return session.role === 'source'
      ? reverseFlattenedPoints(points)
      : points
  }

  function beginReconnect(
    role: ConnectionEndpointRole,
    handle: Konva.Circle,
  ) {
    if (!selectedConnection || mode !== 'editor') {
      return
    }

    clearMarqueeSession()
    clearConnectionSession()
    setHoveredNodePorts(null)
    setHoveredPort(null)
    const session: ReconnectSession = {
      connection: selectedConnection,
      role,
      handle,
      candidate: null,
    }
    reconnectSessionRef.current = session
    reconnectCandidateKeyRef.current = null
    handle.moveToTop()
    connectionRefs.current.get(selectedConnection.id)?.opacity(0.2)
    connectionPreviewRef.current?.stroke('#2563eb')
    connectionPreviewRef.current?.visible(true)
    showReconnectPorts(session)
    setStageCursor('grabbing')
    processReconnectPreview(handle)
  }

  function processReconnectPreview(handle: Konva.Circle) {
    const session = reconnectSessionRef.current

    if (!session) {
      return
    }

    const stage = handle.getStage()
    const pointer = stage ? getScenePointer(stage) ?? handle.position() : handle.position()
    const candidate = findReconnectCandidate(session, pointer)
    const displayPoint = candidate?.position ?? pointer
    const points = candidate
      ? getConnectionRoutePoints(scene, candidate.connection)
      : getFloatingReconnectPoints(session, displayPoint)

    session.candidate = candidate
    handle.position(displayPoint)
    handle.stroke(candidate ? '#16a34a' : '#2563eb')
    handle.strokeWidth(3)
    updateReconnectCandidateHighlight(session, candidate)

    if (points) {
      connectionPreviewRef.current?.points(points)
      connectionPreviewRef.current?.stroke(
        candidate ? '#16a34a' : '#2563eb',
      )
      connectionPreviewRef.current?.visible(true)
    }

    drawDynamicLayer()
  }

  function scheduleReconnectPreview(handle: Konva.Circle) {
    pendingReconnectHandleRef.current = handle

    if (reconnectFrameRef.current !== null) {
      return
    }

    reconnectFrameRef.current = requestAnimationFrame(() => {
      reconnectFrameRef.current = null
      const latestHandle = pendingReconnectHandleRef.current

      if (latestHandle) {
        processReconnectPreview(latestHandle)
      }
    })
  }

  function cancelScheduledReconnect() {
    if (reconnectFrameRef.current !== null) {
      cancelAnimationFrame(reconnectFrameRef.current)
      reconnectFrameRef.current = null
    }

    pendingReconnectHandleRef.current = null
  }

  function flushScheduledReconnect(handle: Konva.Circle) {
    cancelScheduledReconnect()
    processReconnectPreview(handle)
  }

  function restoreConnectionFromSession(session: ReconnectSession) {
    const line = connectionRefs.current.get(session.connection.id)
    const points = getConnectionRoutePoints(scene, session.connection)

    if (line) {
      line.opacity(1)

      if (points) {
        line.points(points)
      }
    }

    const sourcePosition = getAnchorWorldPosition(
      scene,
      session.connection.source,
    )
    const targetPosition = getAnchorWorldPosition(
      scene,
      session.connection.target,
    )

    if (sourcePosition) {
      selectedSourceHandleRef.current?.position(sourcePosition)
    }

    if (targetPosition) {
      selectedTargetHandleRef.current?.position(targetPosition)
    }
  }

  function clearReconnectSession(accepted = false) {
    cancelScheduledReconnect()
    const session = reconnectSessionRef.current

    if (!session) {
      return
    }

    if (!accepted) {
      restoreConnectionFromSession(session)
    } else {
      connectionRefs.current.get(session.connection.id)?.opacity(1)
    }

    reconnectSessionRef.current = null
    reconnectCandidateKeyRef.current = null
    restorePortPresentation()
    connectionPreviewRef.current?.visible(false)
    setStageCursor('default')
    drawDynamicLayer()
  }

  function cancelReconnectSession() {
    clearReconnectSession(false)
  }

  function finishReconnect(handle: Konva.Circle) {
    flushScheduledReconnect(handle)
    const session = reconnectSessionRef.current

    if (!session) {
      return
    }

    const candidate = session.candidate
    const accepted = candidate
      ? onReconnectConnection(
          session.connection.id,
          session.role,
          candidate.endpoint,
        )
      : false

    if (accepted && candidate) {
      const line = connectionRefs.current.get(session.connection.id)
      const points = getConnectionRoutePoints(scene, candidate.connection)

      if (line && points) {
        line.points(points)
        line.opacity(1)
      }
    }

    clearReconnectSession(accepted)
  }

  return {
    beginReconnect,
    scheduleReconnectPreview,
    finishReconnect,
    cancelReconnectSession,
    cancelScheduledReconnect,
  }
}
