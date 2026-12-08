import { ComponentInteractionSchema } from '../../editor/ComponentInteractionSchema'
import { builtInComponentRegistry } from '../../component-system/builtins'
import type { ComponentDefinition } from '../../component-system/definition'
import {
  isGroupNode,
  type ComponentSceneNode,
  type SceneDocument,
} from '../../scene/model'
import { Button, Select } from '../../ui'

export type BehaviorActionTarget = {
  nodeId: string
  action: string
}

type ComponentInteractionsInspectorProps = {
  tab: 'actions' | 'events'
  scene: SceneDocument
  node: ComponentSceneNode
  definition: ComponentDefinition
  previewActive: boolean
  onInvokeAction: (actionName: string) => void
  onBehaviorChange: (
    eventName: string,
    target: BehaviorActionTarget | null,
  ) => void
}

function encodeActionTarget(target: BehaviorActionTarget) {
  return JSON.stringify([target.nodeId, target.action])
}

function decodeActionTarget(value: string): BehaviorActionTarget | null {
  if (!value) {
    return null
  }

  try {
    const parsed: unknown = JSON.parse(value)

    if (
      Array.isArray(parsed) &&
      parsed.length === 2 &&
      typeof parsed[0] === 'string' &&
      typeof parsed[1] === 'string'
    ) {
      return {
        nodeId: parsed[0],
        action: parsed[1],
      }
    }
  } catch {
    return null
  }

  return null
}

function getActionTargets(scene: SceneDocument) {
  return scene.nodes.flatMap((candidate) => {
    if (isGroupNode(candidate)) {
      return []
    }

    const registration = builtInComponentRegistry.get(candidate.type)

    if (!registration) {
      return []
    }

    return Object.entries(registration.definition.actions).flatMap(
      ([actionName, action]) =>
        registration.actions?.[actionName]
          ? [{
              nodeId: candidate.id,
              nodeName: candidate.name,
              action: actionName,
              actionTitle: action.title,
            }]
          : [],
    )
  })
}

export function ComponentInteractionsInspector({
  tab,
  scene,
  node,
  definition,
  previewActive,
  onInvokeAction,
  onBehaviorChange,
}: ComponentInteractionsInspectorProps) {
  if (tab === 'actions') {
    const registration = builtInComponentRegistry.get(node.type)
    const actions = Object.entries(definition.actions)

    if (actions.length === 0) {
      return (
        <div className="inspector-placeholder">
          <strong>无公开操作</strong>
          <span>该组件没有向组态场景暴露 Action。</span>
        </div>
      )
    }

    return (
      <div className="property-section-list">
        <fieldset className="inspector-group">
          <legend>组件操作</legend>
          {actions.map(([actionName, action]) => {
            const executable = Boolean(registration?.actions?.[actionName])

            return (
              <div key={actionName} className="property-field">
                <span>{action.title}</span>
                <Button
                  size="small"
                  disabled={!previewActive || !executable}
                  onClick={() => onInvokeAction(actionName)}
                >
                  {executable ? '请求操作' : '未实现'}
                </Button>
                {action.description && <small>{action.description}</small>}
                <ComponentInteractionSchema kind="action" definition={action} />
              </div>
            )
          })}
          {!previewActive && (
            <small>进入预览后可请求当前 Runtime 已实现的公开操作。此入口使用无参数调用，不提供参数编辑。</small>
          )}
        </fieldset>
      </div>
    )
  }

  const events = Object.entries(definition.events)

  if (events.length === 0) {
    return (
      <div className="inspector-placeholder">
        <strong>无公开事件</strong>
        <span>该组件没有向组态场景暴露 Event。</span>
      </div>
    )
  }

  const actionTargets = getActionTargets(scene)

  return (
    <div className="property-section-list">
      <fieldset className="inspector-group">
        <legend>事件行为</legend>
        {events.map(([eventName, event]) => {
          const behavior = node.behaviors.find(
            (candidate) => candidate.trigger.event === eventName,
          )
          const selectedTarget = behavior
            ? encodeActionTarget({
                nodeId: behavior.effect.targetNodeId,
                action: behavior.effect.action,
              })
            : ''
          const knownTarget = behavior
            ? actionTargets.some(
                (target) =>
                  target.nodeId === behavior.effect.targetNodeId &&
                  target.action === behavior.effect.action,
              )
            : true
          const options = [
            { value: '', label: '不请求操作' },
            ...(behavior && !knownTarget
              ? [{
                  value: selectedTarget,
                  label: `${behavior.effect.targetNodeId} · ${behavior.effect.action}`,
                }]
              : []),
            ...actionTargets.map((target) => ({
              value: encodeActionTarget(target),
              label: `${target.nodeName} · ${target.actionTitle}`,
            })),
          ]

          return (
            <div key={eventName} className="property-field">
              <span>{event.title}</span>
              <Select
                value={selectedTarget}
                disabled={previewActive}
                ariaLabel={`${event.title} 事件行为`}
                options={options}
                onValueChange={(value) =>
                  onBehaviorChange(eventName, decodeActionTarget(value))
                }
              />
              {event.description && <small>{event.description}</small>}
              <ComponentInteractionSchema kind="event" definition={event} />
            </div>
          )
        })}
        <small>响应配置独立于事件定义；当前兼容路由使用无参数操作调用，不映射事件载荷。</small>
        {previewActive && <small>返回设计模式后可修改事件行为。</small>}
      </fieldset>
    </div>
  )
}
