import type {
  ComponentDefinition,
  ComponentScalarValue,
} from '../../component-system/definition'
import { DEFAULT_PREVIEW_RUNTIME_VALUE_SOURCES } from '../../runtime'
import {
  isGroupNode,
  type ConnectionRouting,
  type NodeTransform,
  type SceneConnection,
  type SceneDocument,
  type SceneNode,
} from '../../scene/model'
import { CollapsibleInspectorGroup } from '../../editor/CollapsibleInspectorGroup'
import { ColorPickerInput } from '../../editor/ColorPickerInput'
import type { RendererMode } from '../../renderer/SceneRenderer'
import {
  Checkbox,
  Input,
  NumberInput,
  Select,
  Tabs,
  type StudioTabItem,
} from '../../ui'
import {
  ComponentInteractionsInspector,
  type BehaviorActionTarget,
} from './ComponentInteractionsInspector'
import { ComponentPropertiesInspector } from './ComponentPropertiesInspector'

export type ScadaInspectorTab = 'properties' | 'actions' | 'events'

const INSPECTOR_TABS: Array<StudioTabItem<ScadaInspectorTab>> = [
  { value: 'properties', label: '属性' },
  { value: 'actions', label: '操作' },
  { value: 'events', label: '事件' },
]

const CONNECTION_ROUTING_OPTIONS = [
  { value: 'orthogonal', label: '正交折线' },
  { value: 'straight', label: '直线' },
]

const CONNECTION_DASH_OPTIONS = [
  { value: 'solid', label: '实线' },
  { value: 'dashed', label: '虚线' },
]

export type ScadaInspectorPanelProps = {
  scene: SceneDocument
  mode: RendererMode
  designEditingEnabled: boolean
  inspectorTab: ScadaInspectorTab
  onInspectorTabChange: (tab: ScadaInspectorTab) => void
  selectedConnection: SceneConnection | null
  selectedNodes: SceneNode[]
  primaryNode: SceneNode | null
  primaryComponentDefinition: ComponentDefinition | null
  commonVisible: boolean
  commonLocked: boolean
  onUpdateConnection: (
    id: string,
    updater: (connection: SceneConnection) => SceneConnection,
  ) => void
  onUpdateNode: (id: string, updater: (node: SceneNode) => SceneNode) => void
  onCommitScene: () => void
  onUpdateSelectedBaseProperty: (key: 'visible' | 'locked', value: boolean) => void
  onUpdatePrimaryComponentAttribute: (
    key: string,
    value: ComponentScalarValue,
    commitImmediately: boolean,
  ) => void
  onUpdatePrimaryComponentProperty: (
    key: string,
    value: ComponentScalarValue,
    commitImmediately: boolean,
  ) => void
  onUpdatePrimaryComponentBinding: (key: string, runtimeKey: string | null) => void
  onUpdatePrimaryTransformField: (field: keyof NodeTransform, value: number) => void
  onInvokePrimaryAction: (actionName: string) => void
  onUpdatePrimaryEventActionBehavior: (
    eventName: string,
    target: BehaviorActionTarget | null,
  ) => void
}

export function ScadaInspectorPanel({
  scene,
  mode,
  designEditingEnabled,
  inspectorTab,
  onInspectorTabChange,
  selectedConnection,
  selectedNodes,
  primaryNode,
  primaryComponentDefinition,
  commonVisible,
  commonLocked,
  onUpdateConnection,
  onUpdateNode,
  onCommitScene,
  onUpdateSelectedBaseProperty,
  onUpdatePrimaryComponentAttribute,
  onUpdatePrimaryComponentProperty,
  onUpdatePrimaryComponentBinding,
  onUpdatePrimaryTransformField,
  onInvokePrimaryAction,
  onUpdatePrimaryEventActionBehavior,
}: ScadaInspectorPanelProps) {
  return (
    <aside className="property-panel">
      <section className="semantic-inspector" aria-label="对象配置">
        <Tabs
          value={inspectorTab}
          items={INSPECTOR_TABS}
          onValueChange={onInspectorTabChange}
          ariaLabel="对象配置检查器"
          className="inspector-tabs"
        />

        {inspectorTab === 'properties' && selectedConnection && (
          <div className="property-section-list">
            <CollapsibleInspectorGroup title="标识与路径">
              <label className="property-field">
                <span>名称</span>
                <Input
                  value={selectedConnection.name}
                  disabled={!designEditingEnabled}
                  onChange={(event) => {
                    const name = event.target.value
                    onUpdateConnection(selectedConnection.id, (connection) => ({
                      ...connection,
                      name,
                    }))
                  }}
                  onBlur={onCommitScene}
                />
              </label>
              <label className="property-field">
                <span>路由</span>
                <Select
                  value={selectedConnection.routing}
                  disabled={!designEditingEnabled}
                  ariaLabel="连线路由"
                  options={CONNECTION_ROUTING_OPTIONS}
                  onValueChange={(value) => {
                    const routing = value as ConnectionRouting
                    onUpdateConnection(selectedConnection.id, (connection) => ({
                      ...connection,
                      routing,
                    }))
                    onCommitScene()
                  }}
                />
              </label>
            </CollapsibleInspectorGroup>

            <CollapsibleInspectorGroup title="样式">
              <div className="property-grid">
                <label className="property-field compact">
                  <span>颜色</span>
                  <ColorPickerInput
                    value={selectedConnection.style.stroke}
                    disabled={!designEditingEnabled}
                    ariaLabel="连接线颜色"
                    placeholder="#2563eb"
                    clearValue="transparent"
                    onChange={(stroke) => {
                      onUpdateConnection(selectedConnection.id, (connection) => ({
                        ...connection,
                        style: { ...connection.style, stroke },
                      }))
                      onCommitScene()
                    }}
                  />
                </label>
                <label className="property-field compact">
                  <span>线宽</span>
                  <NumberInput
                    min="1"
                    max="24"
                    value={selectedConnection.style.strokeWidth}
                    disabled={!designEditingEnabled}
                    onChange={(event) => {
                      const strokeWidth = Number(event.target.value)

                      if (Number.isFinite(strokeWidth) && strokeWidth > 0) {
                        onUpdateConnection(selectedConnection.id, (connection) => ({
                          ...connection,
                          style: { ...connection.style, strokeWidth },
                        }))
                      }
                    }}
                    onBlur={onCommitScene}
                  />
                </label>
              </div>
              <label className="property-field">
                <span>线型</span>
                <Select
                  value={selectedConnection.style.dash}
                  disabled={!designEditingEnabled}
                  ariaLabel="连线路由"
                  options={CONNECTION_DASH_OPTIONS}
                  onValueChange={(value) => {
                    const dash = value as 'solid' | 'dashed'
                    onUpdateConnection(selectedConnection.id, (connection) => ({
                      ...connection,
                      style: { ...connection.style, dash },
                    }))
                    onCommitScene()
                  }}
                />
              </label>
            </CollapsibleInspectorGroup>

            <CollapsibleInspectorGroup title="端点">
              <div className="property-summary compact-summary">
                <div>
                  <span>起点</span>
                  <code>{selectedConnection.source.nodeId} / {selectedConnection.source.anchorId}</code>
                </div>
                <div>
                  <span>终点</span>
                  <code>{selectedConnection.target.nodeId} / {selectedConnection.target.anchorId}</code>
                </div>
              </div>
            </CollapsibleInspectorGroup>
          </div>
        )}

        {inspectorTab === 'properties' && !selectedConnection && selectedNodes.length === 0 && (
          <div className="property-section-list">
            <CollapsibleInspectorGroup title="场景">
              <div className="scene-inspector-summary">
                <div><span>名称</span><code>{scene.name}</code></div>
                <div><span>尺寸</span><code>{scene.width} × {scene.height}</code></div>
                <div><span>背景</span><code>{scene.background}</code></div>
                <div><span>边界</span><code>固定画板 · 组件不可越界</code></div>
              </div>
            </CollapsibleInspectorGroup>
          </div>
        )}

        {inspectorTab === 'properties' && !selectedConnection && selectedNodes.length > 1 && (
          <div className="property-section-list">
            <CollapsibleInspectorGroup title="批量属性" className="inspector-toggle-group">
              <div className="selection-summary">
                已选择 <strong>{selectedNodes.length}</strong> 个节点。
              </div>
              <Checkbox
                className="checkbox-field property-toggle"
                disabled={!designEditingEnabled}
                checked={commonVisible}
                label="全部可见"
                onCheckedChange={(checked) => onUpdateSelectedBaseProperty('visible', checked)}
              />
              <Checkbox
                className="checkbox-field property-toggle"
                disabled={!designEditingEnabled}
                checked={commonLocked}
                label="全部锁定"
                onCheckedChange={(checked) => onUpdateSelectedBaseProperty('locked', checked)}
              />
            </CollapsibleInspectorGroup>
          </div>
        )}

        {inspectorTab === 'properties' &&
          !selectedConnection &&
          selectedNodes.length === 1 &&
          primaryNode && (
          <div className="property-section-list">
            <CollapsibleInspectorGroup title="标识">
              <label className="property-field">
                <span>名称</span>
                <Input
                  value={primaryNode.name}
                  disabled={!designEditingEnabled}
                  onChange={(event) => {
                    const name = event.target.value
                    onUpdateNode(primaryNode.id, (node) => ({ ...node, name }))
                  }}
                  onBlur={onCommitScene}
                />
              </label>
              <div className="property-summary compact-summary">
                <div><span>类型</span><code>{primaryNode.type}</code></div>
                <div><span>父级</span><code>{primaryNode.parentId ?? 'scene-root'}</code></div>
              </div>
            </CollapsibleInspectorGroup>

            {primaryComponentDefinition && !isGroupNode(primaryNode) && (
              <ComponentPropertiesInspector
                definition={primaryComponentDefinition}
                attributes={primaryNode.attributes}
                propertyFallbacks={primaryNode.propertyFallbacks}
                bindings={primaryNode.bindings}
                runtimeSources={DEFAULT_PREVIEW_RUNTIME_VALUE_SOURCES}
                readOnly={!designEditingEnabled}
                onAttributeChange={onUpdatePrimaryComponentAttribute}
                onPropertyChange={onUpdatePrimaryComponentProperty}
                onBindingChange={onUpdatePrimaryComponentBinding}
              />
            )}

            <CollapsibleInspectorGroup title="几何">
              <div className="property-grid">
                {(['x', 'y', 'width', 'height', 'rotation'] as const).map(
                  (field) => (
                    <label key={field} className="property-field compact">
                      <span>{field.toUpperCase()}</span>
                      <NumberInput
                        value={Math.round(primaryNode.transform[field] * 100) / 100}
                        disabled={!designEditingEnabled}
                        onChange={(event) =>
                          onUpdatePrimaryTransformField(field, Number(event.target.value))
                        }
                      />
                    </label>
                  ),
                )}
              </div>
            </CollapsibleInspectorGroup>

            <CollapsibleInspectorGroup title="显示" className="inspector-toggle-group">
              <Checkbox
                className="checkbox-field property-toggle"
                disabled={!designEditingEnabled}
                checked={primaryNode.visible}
                label="可见"
                onCheckedChange={(checked) => onUpdateSelectedBaseProperty('visible', checked)}
              />
              <Checkbox
                className="checkbox-field property-toggle"
                disabled={!designEditingEnabled}
                checked={primaryNode.locked}
                label="锁定"
                onCheckedChange={(checked) => onUpdateSelectedBaseProperty('locked', checked)}
              />
            </CollapsibleInspectorGroup>
          </div>
        )}

        {(inspectorTab === 'actions' || inspectorTab === 'events') &&
          !selectedConnection &&
          selectedNodes.length === 1 &&
          primaryNode &&
          !isGroupNode(primaryNode) &&
          primaryComponentDefinition && (
            <ComponentInteractionsInspector
              tab={inspectorTab}
              scene={scene}
              node={primaryNode}
              definition={primaryComponentDefinition}
              previewActive={mode === 'preview'}
              onInvokeAction={onInvokePrimaryAction}
              onBehaviorChange={onUpdatePrimaryEventActionBehavior}
            />
          )}

        {(inspectorTab === 'actions' || inspectorTab === 'events') &&
          (selectedConnection ||
            selectedNodes.length !== 1 ||
            !primaryNode ||
            isGroupNode(primaryNode) ||
            !primaryComponentDefinition) && (
            <div className="inspector-placeholder">
              <strong>请选择一个组件</strong>
              <span>操作和事件只针对单个组件的公开契约。</span>
            </div>
          )}
      </section>
    </aside>
  )
}
