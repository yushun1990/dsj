import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { VisualAnchorDefinition } from '../../../component-system/definition'
import { Pressable } from '../../../ui'
import {
  inferAnchorOutwardVector,
  moveAnchorById,
  nudgeAnchorById,
  pixelToNormalizedAnchorPosition,
  type AnchorPoint,
} from './component-anchors'

type DragSession = {
  anchorId: string
  pointerId: number
  currentPosition: AnchorPoint
  currentOutward: AnchorPoint
  moved: boolean
}

type ComponentAnchorOverlayProps = {
  anchors: readonly VisualAnchorDefinition[]
  artboardWidth: number
  artboardHeight: number
  snapEnabled: boolean
  readOnly: boolean
  onAnchorsChange?: (anchors: VisualAnchorDefinition[]) => void
}

function outwardAngleDeg(outward: AnchorPoint): number {
  if (outward.x === 0 && outward.y === 0) return 0
  return (Math.atan2(outward.y, outward.x) * 180) / Math.PI
}

/**
 * Interactive 2D visual anchor overlay rendered over `.component-artboard`.
 *
 * Uses a positioned DOM layer so edge anchors at normalized 0 or 1 never clip
 * at the Konva stage border and never pollute rendered canvas pixels.
 * One committed drag gesture emits exactly one `onAnchorsChange` update.
 */
export function ComponentAnchorOverlay({
  anchors,
  artboardWidth,
  artboardHeight,
  snapEnabled,
  readOnly,
  onAnchorsChange,
}: ComponentAnchorOverlayProps) {
  const overlayRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<DragSession | null>(null)
  const [dragState, setDragState] = useState<DragSession | null>(null)

  useEffect(() => {
    if (!dragState) return

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      dragRef.current = null
      setDragState(null)
    }

    window.addEventListener('keydown', handleKeyDown, { capture: true })
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true })
  }, [dragState])

  if (anchors.length === 0) {
    return null
  }

  function pointerToNormalized(clientX: number, clientY: number, shiftKey: boolean): AnchorPoint {
    const rect = overlayRef.current?.getBoundingClientRect()
    const width = rect?.width || artboardWidth || 1
    const height = rect?.height || artboardHeight || 1
    const localX = rect ? clientX - rect.left : 0
    const localY = rect ? clientY - rect.top : 0

    return pixelToNormalizedAnchorPosition(
      { x: localX, y: localY },
      { width, height },
      { snapStep: snapEnabled && !shiftKey ? 0.05 : undefined },
    )
  }

  function beginDrag(anchor: VisualAnchorDefinition, event: PointerEvent<HTMLButtonElement>) {
    if (readOnly || !onAnchorsChange || event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)

    const session: DragSession = {
      anchorId: anchor.id,
      pointerId: event.pointerId,
      currentPosition: { ...anchor.position },
      currentOutward: { ...anchor.outward },
      moved: false,
    }
    dragRef.current = session
    setDragState(session)
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const session = dragRef.current
    if (!session || session.pointerId !== event.pointerId) return
    event.stopPropagation()

    const nextPosition = pointerToNormalized(event.clientX, event.clientY, event.shiftKey)
    const nextOutward = inferAnchorOutwardVector(nextPosition)
    const nextSession: DragSession = {
      ...session,
      currentPosition: nextPosition,
      currentOutward: nextOutward,
      moved: true,
    }
    dragRef.current = nextSession
    setDragState(nextSession)
  }

  function endDrag(event: PointerEvent<HTMLButtonElement>) {
    const session = dragRef.current
    if (!session || session.pointerId !== event.pointerId) return
    event.stopPropagation()

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }

    dragRef.current = null
    setDragState(null)

    if (!session.moved || !onAnchorsChange) return

    const outcome = moveAnchorById(anchors, session.anchorId, session.currentPosition, {
      autoOutward: true,
    })
    if (outcome.changed) {
      onAnchorsChange(outcome.anchors)
    }
  }

  function cancelDrag(event: PointerEvent<HTMLButtonElement>) {
    const session = dragRef.current
    if (!session || session.pointerId !== event.pointerId) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    dragRef.current = null
    setDragState(null)
  }

  function handleHandleKeyDown(anchor: VisualAnchorDefinition, event: KeyboardEvent<HTMLButtonElement>) {
    if (readOnly || !onAnchorsChange) return
    const step = event.shiftKey ? 0.05 : 0.01
    let dx = 0
    let dy = 0

    if (event.key === 'ArrowLeft') dx = -step
    else if (event.key === 'ArrowRight') dx = step
    else if (event.key === 'ArrowUp') dy = -step
    else if (event.key === 'ArrowDown') dy = step
    else return

    event.preventDefault()
    event.stopPropagation()
    const outcome = nudgeAnchorById(anchors, anchor.id, dx, dy)
    if (outcome.changed) {
      onAnchorsChange(outcome.anchors)
    }
  }

  return (
    <div
      ref={overlayRef}
      className="component-anchor-overlay"
      aria-label="组件连接点画布叠加层"
    >
      {anchors.map((anchor) => {
        const dragging = dragState?.anchorId === anchor.id
        const position = dragging ? dragState.currentPosition : anchor.position
        const outward = dragging ? dragState.currentOutward : anchor.outward
        const angle = outwardAngleDeg(outward)
        const role = anchor.role ?? 'neutral'
        const label = anchor.title || anchor.id

        return (
          <div
            key={anchor.id}
            className={`component-anchor-pin role-${role}${dragging ? ' is-dragging' : ''}${readOnly ? ' is-readonly' : ''}`}
            data-anchor-id={anchor.id}
            style={{
              left: `${position.x * 100}%`,
              top: `${position.y * 100}%`,
            }}
          >
            <span
              className="component-anchor-outward"
              style={{ transform: `translate(0, -50%) rotate(${angle}deg)` }}
              aria-hidden="true"
            />
            <Pressable
              className="component-anchor-handle"
              aria-label={`连接点 ${label}`}
              title={
                readOnly
                  ? `${label} (${position.x}, ${position.y})`
                  : `${label} (${position.x}, ${position.y}) · 拖拽移动（按住 Shift 取消吸附），方向键微调，Esc 取消`
              }
              disabled={readOnly}
              onPointerDown={(event) => beginDrag(anchor, event)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={cancelDrag}
              onKeyDown={(event) => handleHandleKeyDown(anchor, event)}
            >
              <span className="component-anchor-dot" aria-hidden="true" />
            </Pressable>
            {dragging && (
              <span className="component-anchor-drag-badge" aria-live="polite">
                {label} · {position.x.toFixed(2)}, {position.y.toFixed(2)}
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}
