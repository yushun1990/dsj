import { useEffect, useState } from 'react'
import { CollapsibleInspectorGroup } from '../../../editor/CollapsibleInspectorGroup'
import type {
  ComponentAttributeValues,
  ComponentDefinition,
  ComponentProps,
} from '../../../component-system/definition'
import type { ComponentVisualDefinition } from '../../../component-system/visual'
import { Tabs, type StudioTabItem } from '../../../ui'
import { ComponentPreviewValues } from '../contract/ComponentPreviewValues'
import {
  ComponentVisualLayerInspector,
  LayerIcon,
  layerKindBadgeText,
  layerKindLabel,
  type ComponentWorkbenchMode,
} from '../layers/ComponentVisualTreeEditor'
import { LayerNameInput } from '../layers/LayerNameInput'
import { renameComponentVisualLayer } from '../layers/component-layer-hierarchy'
import { ComponentLayerMethodInspector } from '../methods/ComponentLayerMethodInspector'
import { ComponentVisualAnimationEditor } from './ComponentVisualAnimationEditor'
import { ComponentVisualRuleEditor } from './ComponentVisualRuleEditor'
import { ComponentVisualStyleInspector } from './ComponentVisualStyleInspector'

type LayerInspectorTab = 'properties' | 'rules' | 'animations' | 'behaviors'

const LAYER_INSPECTOR_TABS: Array<StudioTabItem<LayerInspectorTab>> = [
  { value: 'properties', label: '属性' },
  { value: 'rules', label: '规则' },
  { value: 'animations', label: '动画' },
  { value: 'behaviors', label: '图层操作' },
]

export type ComponentLayerInspectorPanelProps = {
  definition: ComponentDefinition
  visual: ComponentVisualDefinition
  mode: ComponentWorkbenchMode
  workPage: 'canvas' | 'definition'
  editingDisabled: boolean
  selectedLayerIds: readonly string[]
  singleSelectedLayerId: string | null
  previewAttributes: ComponentAttributeValues
  previewProps: ComponentProps
  previewHasOverrides: boolean
  onPreviewAttributesChange: (values: ComponentAttributeValues) => void
  onPreviewPropsChange: (values: ComponentProps) => void
  onResetPreviewValues: () => void
  onSelectLayer: (layerId: string | null, toggle?: boolean) => void
  onUpdateVisual: (visual: ComponentVisualDefinition) => void
  onNavigateToProperties: () => void
  onAppliedMessage: (message: string) => void
}

export function ComponentLayerInspectorPanel({
  definition,
  visual,
  mode,
  workPage,
  editingDisabled,
  selectedLayerIds,
  singleSelectedLayerId,
  previewAttributes,
  previewProps,
  previewHasOverrides,
  onPreviewAttributesChange,
  onPreviewPropsChange,
  onResetPreviewValues,
  onSelectLayer,
  onUpdateVisual,
  onNavigateToProperties,
  onAppliedMessage,
}: ComponentLayerInspectorPanelProps) {
  const [layerInspectorTab, setLayerInspectorTab] = useState<LayerInspectorTab>('properties')
  const [isEditingLayerName, setIsEditingLayerName] = useState(false)

  useEffect(() => {
    setIsEditingLayerName(false)
  }, [singleSelectedLayerId])

  const selectedLayer = singleSelectedLayerId
    ? visual.layers.find((layer) => layer.id === singleSelectedLayerId)
    : null

  return (
    <aside className="property-panel component-property-panel" aria-label="图层检查器">
      <section className="component-layer-inspector-shell">
        <header className="component-layer-inspector-header">
          {selectedLayer ? (
            <>
              <div className="component-layer-header-row">
                <span
                  className="component-layer-type-tag"
                  title={`${layerKindLabel(selectedLayer.kind)} · ${layerKindBadgeText(selectedLayer)}${selectedLayer.parentId !== null ? ' · 组合内' : ''}`}
                >
                  <span className="component-layer-kind-icon">
                    <LayerIcon layer={selectedLayer} />
                  </span>
                  <span className="component-layer-kind-text">
                    {layerKindBadgeText(selectedLayer)}
                  </span>
                  {selectedLayer.parentId !== null && (
                    <span className="component-layer-group-tag">组内</span>
                  )}
                </span>
                <span className="component-layer-header-divider" aria-hidden="true" />
                <div className="component-layer-header-name">
                  {isEditingLayerName ? (
                    <LayerNameInput
                      value={selectedLayer.name}
                      disabled={editingDisabled}
                      existingNames={visual.layers
                        .filter((candidate) => candidate.id !== selectedLayer.id)
                        .map((candidate) => candidate.name)}
                      autoFocus
                      onCommit={(nextName) => {
                        const result = renameComponentVisualLayer(
                          visual,
                          selectedLayer.id,
                          nextName,
                        )
                        if (result.status === 'success') {
                          onUpdateVisual(result.visual)
                          onSelectLayer(result.nextId)
                          setIsEditingLayerName(false)
                        }
                      }}
                      onCancel={() => setIsEditingLayerName(false)}
                    />
                  ) : (
                    <div className="component-layer-name-view">
                      <span
                        className="component-layer-name-text"
                        title={`${selectedLayer.name}（点击编辑名称）`}
                        onClick={() => {
                          if (!editingDisabled) {
                            setIsEditingLayerName(true)
                          }
                        }}
                      >
                        {selectedLayer.name}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <Tabs
                value={layerInspectorTab}
                items={LAYER_INSPECTOR_TABS}
                onValueChange={setLayerInspectorTab}
                ariaLabel="图层检查器"
                className="component-inspector-tabs underline-tabs"
              />
            </>
          ) : (
            <div className="component-layer-header-empty">
              <span>所选图层</span>
              <strong>
                {selectedLayerIds.length > 1
                  ? `已选 ${selectedLayerIds.length} 个图层`
                  : '未选择'}
              </strong>
            </div>
          )}
        </header>

        {mode === 'preview' && workPage === 'canvas' && visual.mode === 'composite' && (
          <div className="component-canvas-preview-panel" aria-label="画布预览调试">
            <CollapsibleInspectorGroup title="预览数据" defaultOpen>
              <ComponentPreviewValues
                definition={definition}
                values={previewProps}
                onChange={onPreviewPropsChange}
                attributeValues={previewAttributes}
                onAttributeChange={onPreviewAttributesChange}
                hasOverrides={previewHasOverrides}
                onReset={onResetPreviewValues}
              />
            </CollapsibleInspectorGroup>
          </div>
        )}

        {selectedLayerIds.length === 0 && (
          <div className="component-layer-selection-empty">
            <strong>选择一个图层</strong>
            <span>从左侧图层树或中央画布选择内部图层。</span>
            <small>组件定义请使用中央的组件工作页切换。</small>
          </div>
        )}

        {selectedLayerIds.length > 1 && (
          <div className="component-layer-selection-empty">
            <strong>已选择 {selectedLayerIds.length} 个图层</strong>
            <span>右侧只显示单个图层属性；组合、对齐和分布请使用中央画布工具栏。</span>
          </div>
        )}

        {singleSelectedLayerId !== null && (
          <>
            {layerInspectorTab === 'properties' && (
              <div className="component-layer-inspector-body">
                <ComponentVisualLayerInspector
                  visual={visual}
                  readOnly={editingDisabled}
                  selectedLayerId={singleSelectedLayerId}
                  onSelectionChange={onSelectLayer}
                  onChange={onUpdateVisual}
                />
                <ComponentVisualStyleInspector
                  visual={visual}
                  readOnly={editingDisabled}
                  selectedLayerId={singleSelectedLayerId}
                  onChange={onUpdateVisual}
                />
              </div>
            )}

            {layerInspectorTab === 'rules' && (
              <div className="component-layer-inspector-body">
                <ComponentVisualRuleEditor
                  definition={definition}
                  visual={visual}
                  layerId={singleSelectedLayerId}
                  readOnly={editingDisabled}
                  onChange={onUpdateVisual}
                  onNavigateToProperties={onNavigateToProperties}
                />
              </div>
            )}

            {layerInspectorTab === 'animations' && (
              <div className="component-layer-inspector-body">
                <ComponentVisualAnimationEditor
                  definition={definition}
                  visual={visual}
                  layerId={singleSelectedLayerId}
                  readOnly={editingDisabled}
                  onChange={onUpdateVisual}
                  onNavigateToProperties={onNavigateToProperties}
                />
              </div>
            )}

            {layerInspectorTab === 'behaviors' && (
              <div className="component-layer-inspector-body">
                <ComponentLayerMethodInspector
                  layer={selectedLayer}
                  visual={visual}
                  readOnly={editingDisabled}
                  onApplied={onAppliedMessage}
                  onUpdateLayer={(updatedLayer) => {
                    const layers = visual.layers.map((l) =>
                      l.id === updatedLayer.id ? updatedLayer : l,
                    )
                    onUpdateVisual({ ...visual, layers })
                  }}
                  onUpdateVisual={onUpdateVisual}
                />
              </div>
            )}
          </>
        )}
      </section>
    </aside>
  )
}
