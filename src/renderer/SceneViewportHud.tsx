import type { RefObject } from 'react'
import { isGroupNode, type SceneConnection, type SceneDocument, type SceneNode } from '../scene/model'
import { VIEWPORT_ZOOM_FACTOR, type ViewportTransform } from '../editor/viewport'
import { Button, IconButton } from '../ui'
import type { RendererMode } from './SceneRenderer'

type SceneViewportHudProps = {
  scene: SceneDocument
  mode: RendererMode
  viewportTransform: ViewportTransform
  isConnecting: boolean
  selectedConnectionId: string | null
  selectedConnection: SceneConnection | null
  selectedNodeIds: readonly string[]
  inspectedNode: SceneNode | null
  pointerStatusRef: RefObject<HTMLSpanElement | null>
  onZoomBy: (factor: number) => void
  onResetViewport: () => void
  onFitScene: () => void
}

export function SceneViewportHud({
  scene,
  mode,
  viewportTransform,
  isConnecting,
  selectedConnectionId,
  selectedConnection,
  selectedNodeIds,
  inspectedNode,
  pointerStatusRef,
  onZoomBy,
  onResetViewport,
  onFitScene,
}: SceneViewportHudProps) {
  const zoomPercent = Math.round(viewportTransform.scale * 100)

  return (
    <>
      <div className="viewport-controls" aria-label="视口缩放">
        <IconButton
          aria-label="缩小"
          title="缩小"
          onClick={() => onZoomBy(1 / VIEWPORT_ZOOM_FACTOR)}
        >
          −
        </IconButton>
        <Button
          variant="ghost"
          size="small"
          className="zoom-value"
          onClick={onResetViewport}
          title="恢复 100%"
        >
          {zoomPercent}%
        </Button>
        <IconButton
          aria-label="放大"
          title="放大"
          onClick={() => onZoomBy(VIEWPORT_ZOOM_FACTOR)}
        >
          +
        </IconButton>
        <Button variant="ghost" size="small" onClick={onFitScene} title="适应场景">
          适应
        </Button>
      </div>

      <div className="canvas-status">
        <span className="canvas-status-group">
          <span className="status-mode">
            {mode === 'preview'
              ? '预览'
              : isConnecting
                ? '连线'
                : '选择'}
          </span>
          <span className="status-selection">
            {selectedConnectionId ? (
              <>
                <strong>{selectedConnection?.name ?? '连线'}</strong>
                <code>{selectedConnection?.routing ?? 'connection'}</code>
                <span className="status-hint">端点可重连</span>
              </>
            ) : selectedNodeIds.length > 1 ? (
              <>
                <strong>已选 {selectedNodeIds.length} 个对象</strong>
              </>
            ) : inspectedNode ? (
              <>
                <strong>{inspectedNode.name}</strong>
                <code>{inspectedNode.type}</code>
                <span>
                  {Math.round(inspectedNode.transform.width)} ×{' '}
                  {Math.round(inspectedNode.transform.height)}
                </span>
                <span className="status-hint">
                  @ {Math.round(inspectedNode.transform.x)}, {Math.round(inspectedNode.transform.y)}
                  {isGroupNode(inspectedNode) ? ' · 组合' : ''}
                </span>
              </>
            ) : (
              <span className="status-hint">未选择对象</span>
            )}
          </span>
          <span ref={pointerStatusRef} className="pointer-position">X —  Y —</span>
        </span>
        <span className="canvas-status-group scene-status-summary">
          <span className="zoom-status">{zoomPercent}%</span>
          <strong>{scene.name}</strong>
          <span>{scene.width} × {scene.height}</span>
          <span>{scene.nodes.length} 个组件</span>
          <span>{scene.connections.length} 条连线</span>
        </span>
      </div>
    </>
  )
}
