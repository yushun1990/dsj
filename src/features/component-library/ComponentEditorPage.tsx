import '../../styles/editor-legacy.css'
import '../../styles/workbench.css'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CollapsibleInspectorGroup } from '../../editor/CollapsibleInspectorGroup'
import {
  DesignNibIcon,
  SettingsHorizontalIcon,
  SnapIcon,
} from '../../editor/toolbar-icons'
import {
  createDefaultAttributeValuesFromDefinition,
  createDefaultPropsFromDefinition,
  type ComponentAttributeValues,
  type ComponentDefinition,
  type ComponentProps,
} from '../../component-system/definition'
import type { ComponentVisualDefinition } from '../../component-system/visual'
import { isTextEditingTarget, shouldIgnoreEditorShortcut } from '../../editor/keyboard'
import { commitStudioNavigation } from '../../editor/editor-navigation'
import { EditorLeaveDialog } from '../../editor/EditorLeaveDialog'
import { StudioShell } from '../../editor/StudioShell'
import { useDocumentHistory } from '../../editor/use-document-history'
import { useEditorLeaveProtection } from '../../editor/use-editor-leave-protection'
import { useEditorSaveState } from '../../editor/use-editor-save-state'
import {
  Button,
  Input,
  NumberInput,
  SegmentedControl,
  Select,
  Tabs,
  Textarea,
  ToolbarButton,
  type SegmentedControlItem,
  type StudioTabItem,
} from '../../ui'
import {
  COMPONENT_STATUS_OPTIONS,
  hasComponentPreviewOverrides,
  normalizeComponentPreviewAttributes,
  normalizeComponentPreviewProperties,
  planComponentStatusTransition,
  validateComponentCategoryEdit,
  validateComponentTypeEdit,
} from './contract/component-authoring-lifecycle'
import { ComponentAttributeContractEditor } from './contract/ComponentAttributeContractEditor'
import { ComponentContractEditor } from './contract/ComponentContractEditor'
import { ComponentGroupCommand } from './layers/ComponentLayerCommands'
import { ComponentGeometryToolbarGroup } from './canvas/ComponentGeometryToolbarGroup'
import { ComponentPreviewValues } from './contract/ComponentPreviewValues'
import { ComponentPropertyContractEditor } from './contract/ComponentPropertyContractEditor'
import {
  reconcileVisualPropertyReferences,
  type ContractKeyRename,
} from './inspector/component-property-references'
import {
  inspectPortableUserComponentCapability,
} from '../../packages/portable-user-component-capability'
import {
  ComponentPublicationClientError,
  HttpComponentPublicationClient,
  loadComponentPublicationObservation,
  publishComponentExplicitly,
  type ComponentPublicationObservation,
  type ComponentPublicationSession,
} from '../../persistence/component-publication-client'
import { COMPONENT_SNAP_GRID_SIZE } from './canvas/component-canvas-snap'
import { HttpRemoteComponentRepository } from '../../packages/remote-component-repository'
import { ComponentVisualCanvas } from './canvas/ComponentVisualCanvas'
import { ComponentVisualAnimationEditor } from './inspector/ComponentVisualAnimationEditor'
import { ComponentVisualRuleEditor } from './inspector/ComponentVisualRuleEditor'
import { ComponentVisualStyleInspector } from './inspector/ComponentVisualStyleInspector'
import { ComponentLayerMethodInspector } from './methods/ComponentLayerMethodInspector'
import {
  ComponentVisualLayerInspector,
  ComponentVisualTreeEditor,
  LayerIcon,
  layerKindBadgeText,
  layerKindLabel,
  type ComponentWorkbenchMode,
} from './layers/ComponentVisualTreeEditor'
import { LayerNameInput } from './layers/LayerNameInput'
import { renameComponentVisualLayer } from './layers/component-layer-hierarchy'
import {
  createComponentDraft,
  getComponentDefinition,
  saveComponentDefinitionAsync,
  type ComponentLibraryEntry,
  type ComponentStatus,
} from '../../persistence/component-library-storage'
import './component-editor.css'

type InspectorTab = 'properties' | 'anchors' | 'actions' | 'events'
type LayerInspectorTab = 'properties' | 'rules' | 'animations' | 'behaviors'
type ComponentWorkPage = 'canvas' | 'definition'

const LAYER_INSPECTOR_TABS: Array<StudioTabItem<LayerInspectorTab>> = [
  { value: 'properties', label: '属性' },
  { value: 'rules', label: '规则' },
  { value: 'animations', label: '动画' },
  { value: 'behaviors', label: '图层操作' },
]

const TRUSTED_INSPECTOR_TABS: Array<StudioTabItem<InspectorTab>> = [
  { value: 'properties', label: '属性' },
  { value: 'anchors', label: '连接点' },
  { value: 'actions', label: '操作' },
  { value: 'events', label: '事件' },
]

const PORTABLE_INSPECTOR_TABS: Array<StudioTabItem<InspectorTab>> = [
  { value: 'properties', label: '属性' },
  { value: 'anchors', label: '连接点' },
  { value: 'actions', label: '操作（未开放）' },
  { value: 'events', label: '事件（未开放）' },
]

const MODE_ITEMS: Array<SegmentedControlItem<ComponentWorkbenchMode>> = [
  { value: 'editor', label: '设计' },
  { value: 'preview', label: '预览' },
]

const WORK_PAGE_ITEMS: Array<SegmentedControlItem<ComponentWorkPage>> = [
  { value: 'canvas', label: '图形化设计', icon: <DesignNibIcon /> },
  { value: 'definition', label: 'Coding 开发', icon: <SettingsHorizontalIcon /> },
]

function reconcileVisualLayerReferences(
  previousVisual: ComponentVisualDefinition,
  nextVisual: ComponentVisualDefinition,
): ComponentVisualDefinition {
  const previousIds = new Set(previousVisual.layers.map((layer) => layer.id))
  const nextIds = new Set(nextVisual.layers.map((layer) => layer.id))
  const removedIds = [...previousIds].filter((id) => !nextIds.has(id))
  const addedIds = [...nextIds].filter((id) => !previousIds.has(id))
  const renamedLayer =
    previousVisual.layers.length === nextVisual.layers.length &&
    removedIds.length === 1 &&
    addedIds.length === 1
      ? { from: removedIds[0], to: addedIds[0] }
      : null

  const reconcileLayerId = (layerId: string) => {
    if (nextIds.has(layerId)) return layerId
    if (renamedLayer && layerId === renamedLayer.from) return renamedLayer.to
    return null
  }

  const rules = (nextVisual.rules ?? []).flatMap((rule) => {
    const layerId = reconcileLayerId(rule.layerId)
    return layerId ? [{ ...rule, layerId }] : []
  })
  const animations = nextVisual.animations.flatMap((animation) => {
    const layerId = reconcileLayerId(animation.layerId)
    return layerId ? [{ ...animation, layerId }] : []
  })

  return { ...nextVisual, rules, animations }
}

function publicationErrorMessage(
  error: unknown,
  observation: ComponentPublicationObservation | null,
) {
  if (
    error instanceof ComponentPublicationClientError
    && error.code === 'publication_conflict'
  ) {
    const base = observation?.revision === null || observation === null
      ? '无 revision'
      : `revision ${observation.revision}`
    const current = error.currentRevision === null
      ? '无 revision'
      : error.currentRevision === undefined
        ? '未知'
        : `revision ${error.currentRevision}`
    return `发布冲突：本地仍以 ${base} 为 baseRevision，远端当前为 ${current}。不会自动覆盖或重试；请先显式刷新远端状态。`
  }

  if (error instanceof ComponentPublicationClientError && error.code === 'unauthorized') {
    return '发布会话已失效，请重新登录发布服务'
  }

  return error instanceof Error ? error.message : '组件发布失败'
}

export function ComponentEditorPage({
  componentId,
  onNavigateWorkspace,
}: {
  componentId: string
  onNavigateWorkspace: () => void
}) {
  const initial = useMemo(() =>
    componentId === 'new'
      ? createComponentDraft()
      : getComponentDefinition(componentId) ?? createComponentDraft(),
  [componentId])
  const publicationBaseUrl = import.meta.env.VITE_PUBLICATION_API_URL?.trim() ?? ''
  const publicationClient = useMemo(
    () => publicationBaseUrl
      ? new HttpComponentPublicationClient(publicationBaseUrl)
      : null,
    [publicationBaseUrl],
  )
  const remotePublicationRepository = useMemo(
    () => publicationBaseUrl
      ? new HttpRemoteComponentRepository(publicationBaseUrl)
      : null,
    [publicationBaseUrl],
  )
  const {
    document: component,
    mutate: mutateComponent,
    beginTransaction,
    commitTransaction,
    cancelTransaction,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useDocumentHistory<ComponentLibraryEntry>(() => initial)
  const persistComponent = useCallback(
    (document: ComponentLibraryEntry) => saveComponentDefinitionAsync(document),
    [],
  )
  const saveState = useEditorSaveState({
    document: component,
    initiallySaved: componentId !== 'new',
    saveDocument: persistComponent,
  })
  const leaveProtection = useEditorLeaveProtection({
    isDirtyNow: saveState.isDirtyNow,
    isSavingNow: saveState.isSavingNow,
    save: saveState.save,
  })
  const [mode, setMode] = useState<ComponentWorkbenchMode>('editor')
  const [workPage, setWorkPage] = useState<ComponentWorkPage>('canvas')
  const [selectedLayerIds, setSelectedLayerIds] = useState<readonly string[]>([])
  const [primaryLayerId, setPrimaryLayerId] = useState<string | null>(null)
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('properties')
  const [layerInspectorTab, setLayerInspectorTab] = useState<LayerInspectorTab>('properties')
  const [previewAttributes, setPreviewAttributes] = useState<ComponentAttributeValues>(() =>
    createDefaultAttributeValuesFromDefinition(initial.definition),
  )
  const [previewProps, setPreviewProps] = useState<ComponentProps>(() =>
    createDefaultPropsFromDefinition(initial.definition),
  )
  const [snapEnabled, setSnapEnabled] = useState(true)
  const [componentEditToolbarHost, setComponentEditToolbarHost] = useState<HTMLElement | null>(null)
  const [componentViewToolbarHost, setComponentViewToolbarHost] = useState<HTMLElement | null>(null)
  const [componentArtboard, setComponentArtboard] = useState<HTMLDivElement | null>(null)
  const [message, setMessage] = useState('')
  const [publicationSession, setPublicationSession] =
    useState<ComponentPublicationSession | null>(null)
  const [publicationObservation, setPublicationObservation] =
    useState<ComponentPublicationObservation | null>(null)
  const [publicationBusy, setPublicationBusy] = useState(false)
  const builtInReadOnly = component.builtIn
  const editingDisabled = builtInReadOnly || mode === 'preview'
  const componentCanvasEditable =
    component.visual.mode === 'composite' && mode === 'editor' && !builtInReadOnly
  const snapStatus = !componentCanvasEditable
    ? '当前画布只读'
    : snapEnabled
      ? `松开时吸附 · 网格 ${COMPONENT_SNAP_GRID_SIZE}`
      : `自由定位 · 网格 ${COMPONENT_SNAP_GRID_SIZE}`
  const { definition } = component
  const portableCapability = inspectPortableUserComponentCapability(definition)
  const publicationReady =
    !builtInReadOnly && portableCapability.activatable
  const [isEditingTitle, setIsEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState(definition.title)
  const [isEditingDesc, setIsEditingDesc] = useState(false)
  const [descDraft, setDescDraft] = useState(definition.description ?? '')
  const [categoryDraft, setCategoryDraft] = useState(definition.category)
  const [typeDraft, setTypeDraft] = useState(definition.type)
  const [metaError, setMetaError] = useState('')
  const metaCancelRef = useRef<'category' | 'type' | null>(null)
  const titleInputRef = useRef<HTMLInputElement>(null)
  const descInputRef = useRef<HTMLTextAreaElement>(null)
  const statusOptions = useMemo(
    () =>
      COMPONENT_STATUS_OPTIONS.map((option) => ({
        ...option,
        disabled:
          option.value === 'ready' &&
          !builtInReadOnly &&
          !portableCapability.activatable,
      })),
    [builtInReadOnly, portableCapability.activatable],
  )
  const previewHasOverrides = useMemo(
    () => hasComponentPreviewOverrides(definition, previewAttributes, previewProps),
    [definition, previewAttributes, previewProps],
  )

  useEffect(() => {
    setTitleDraft(definition.title)
  }, [definition.title])

  useEffect(() => {
    setDescDraft(definition.description ?? '')
  }, [definition.description])

  useEffect(() => {
    setCategoryDraft(definition.category)
    setMetaError('')
  }, [definition.category])

  useEffect(() => {
    setTypeDraft(definition.type)
    setMetaError('')
  }, [definition.type])

  useEffect(() => {
    if (isEditingTitle && titleInputRef.current) {
      titleInputRef.current.focus()
      titleInputRef.current.select()
    }
  }, [isEditingTitle])

  useEffect(() => {
    if (isEditingDesc && descInputRef.current) {
      descInputRef.current.focus()
      descInputRef.current.select()
    }
  }, [isEditingDesc])

  const canPublish = Boolean(
    publicationClient
    && remotePublicationRepository
    && publicationSession?.authenticated
    && publicationReady
    && !publicationBusy,
  )
  const singleSelectedLayerId =
    selectedLayerIds.length === 1 ? primaryLayerId : null
  const [isEditingLayerName, setIsEditingLayerName] = useState(false)
  const selectionLabel = selectedLayerIds.length === 0
    ? definition.title
    : selectedLayerIds.length > 1
      ? `已选 ${selectedLayerIds.length} 个图层`
      : component.visual.layers.find((layer) => layer.id === singleSelectedLayerId)?.name

  useEffect(() => {
    setIsEditingLayerName(false)
  }, [singleSelectedLayerId])

  useEffect(() => {
    setPreviewAttributes((current) =>
      normalizeComponentPreviewAttributes(definition, current),
    )
    setPreviewProps((current) =>
      normalizeComponentPreviewProperties(definition, current),
    )
  }, [definition])

  useEffect(() => {
    const availableIds = new Set(component.visual.layers.map((layer) => layer.id))
    const nextSelectedLayerIds = selectedLayerIds.filter((id) => availableIds.has(id))

    if (nextSelectedLayerIds.length === selectedLayerIds.length) {
      return
    }

    setSelectedLayerIds(nextSelectedLayerIds)
    setPrimaryLayerId((current) =>
      current && availableIds.has(current)
        ? current
        : nextSelectedLayerIds[nextSelectedLayerIds.length - 1] ?? null,
    )
  }, [component.visual.layers, selectedLayerIds])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.key === 'Escape' &&
        !event.isComposing &&
        isTextEditingTarget(event.target)
      ) {
        event.preventDefault()
        cancelTransaction()
        if (event.target instanceof HTMLElement) {
          event.target.blur()
        }
        return
      }

      if (editingDisabled || shouldIgnoreEditorShortcut(event)) {
        return
      }

      const modifier = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()
      const isUndo = modifier && !event.shiftKey && key === 'z'
      const isRedo = modifier && (key === 'y' || (event.shiftKey && key === 'z'))

      if (isUndo && canUndo) {
        event.preventDefault()
        undo()
      } else if (isRedo && canRedo) {
        event.preventDefault()
        redo()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [cancelTransaction, canRedo, canUndo, editingDisabled, redo, undo])

  useEffect(() => {
    if (!publicationClient) {
      setPublicationSession({ authenticated: false })
      return
    }

    let active = true
    void publicationClient.getSession()
      .then((session) => {
        if (active) setPublicationSession(session)
      })
      .catch((error) => {
        if (!active) return
        setPublicationSession({ authenticated: false })
        setMessage(publicationErrorMessage(error, publicationObservation))
      })

    return () => {
      active = false
    }
  }, [publicationClient])

  useEffect(() => {
    if (!publicationBaseUrl || builtInReadOnly) {
      setPublicationObservation(null)
      return
    }

    let active = true
    void loadComponentPublicationObservation(definition.type)
      .then((observation) => {
        if (active) setPublicationObservation(observation)
      })
      .catch((error) => {
        if (active) setMessage(publicationErrorMessage(error, publicationObservation))
      })

    return () => {
      active = false
    }
  }, [publicationBaseUrl, builtInReadOnly, definition.type])

  function updatePackage<K extends keyof ComponentLibraryEntry>(
    key: K,
    value: ComponentLibraryEntry[K],
  ) {
    mutateComponent((current) => {
      if (key === 'visual') {
        return {
          ...current,
          visual: reconcileVisualLayerReferences(
            current.visual,
            value as ComponentVisualDefinition,
          ),
        }
      }

      return { ...current, [key]: value }
    })
    setMessage('')
  }

  function updateStatus(nextStatus: ComponentStatus) {
    const plan = planComponentStatusTransition(component, nextStatus)
    if (!plan.ok) {
      if (plan.focusTab) {
        setWorkPage('definition')
        setInspectorTab(plan.focusTab)
      }
      setMessage(plan.reason)
      return
    }

    if (!plan.changed) return

    updatePackage('status', plan.status)
    setMetaError('')
    setMessage(
      plan.status === 'ready'
        ? '已设为“可用”状态，保存后将激活到 SCADA 组件面板并支持导出'
        : '已退回“草稿”状态，保存后将从 SCADA 组件面板隐藏',
    )
  }

  function commitCategory() {
    if (metaCancelRef.current === 'category') {
      metaCancelRef.current = null
      return
    }
    const validation = validateComponentCategoryEdit(component, categoryDraft)
    if (!validation.ok) {
      setCategoryDraft(definition.category)
      setMetaError(validation.reason)
      return
    }
    setMetaError('')
    setCategoryDraft(validation.category)
    if (validation.changed) {
      updateDefinitionField('category', validation.category)
    }
  }

  function commitType() {
    if (metaCancelRef.current === 'type') {
      metaCancelRef.current = null
      return
    }
    const validation = validateComponentTypeEdit(component, typeDraft)
    if (!validation.ok) {
      setTypeDraft(definition.type)
      setMetaError(validation.reason)
      return
    }
    setMetaError('')
    setTypeDraft(validation.type)
    if (validation.changed) {
      updateDefinitionField('type', validation.type)
    }
  }

  function resetPreviewValues() {
    setPreviewAttributes(createDefaultAttributeValuesFromDefinition(definition))
    setPreviewProps(createDefaultPropsFromDefinition(definition))
  }

  function updateDefinition(nextDefinition: ComponentDefinition, rename?: ContractKeyRename) {
    mutateComponent((current) => ({
      ...current,
      definition: nextDefinition,
      visual: reconcileVisualPropertyReferences(
        current.definition,
        nextDefinition,
        current.visual,
        rename,
      ),
    }))
    setMessage('')
  }

  function updateDefinitionField<K extends keyof ComponentDefinition>(
    key: K,
    value: ComponentDefinition[K],
  ) {
    updateDefinition({ ...definition, [key]: value })
  }

  const commitTitle = useCallback(() => {
    const trimmed = titleDraft.trim()
    if (trimmed && trimmed !== definition.title) {
      updateDefinitionField('title', trimmed)
    } else {
      setTitleDraft(definition.title)
    }
    commitTransaction()
    setIsEditingTitle(false)
  }, [commitTransaction, definition.title, titleDraft])

  const commitDesc = useCallback(() => {
    const trimmed = descDraft.trim()
    if (trimmed !== (definition.description ?? '')) {
      updateDefinitionField('description', trimmed)
    } else {
      setDescDraft(definition.description ?? '')
    }
    commitTransaction()
    setIsEditingDesc(false)
  }, [commitTransaction, definition.description, descDraft])

  function updateSize(
    key: keyof ComponentDefinition['size'],
    value: number,
  ) {
    updateDefinition({
      ...definition,
      size: { ...definition.size, [key]: value },
    })
  }

  function replaceLayerSelection(layerIds: readonly string[]) {
    const nextLayerIds = [...layerIds]

    setSelectedLayerIds(nextLayerIds)
    setPrimaryLayerId(nextLayerIds[nextLayerIds.length - 1] ?? null)
  }

  function selectLayer(layerId: string | null, toggle = false) {
    if (layerId === null) {
      replaceLayerSelection([])
      return
    }

    if (!toggle) {
      replaceLayerSelection([layerId])
      return
    }

    if (selectedLayerIds.includes(layerId)) {
      const nextSelectedLayerIds = selectedLayerIds.filter((id) => id !== layerId)
      setSelectedLayerIds(nextSelectedLayerIds)
      setPrimaryLayerId((current) =>
        current === layerId
          ? nextSelectedLayerIds[nextSelectedLayerIds.length - 1] ?? null
          : current,
      )
    } else {
      setSelectedLayerIds([...selectedLayerIds, layerId])
      setPrimaryLayerId(layerId)
    }

  }

  async function save() {
    const outcome = await saveState.save()
    if (!outcome.ok) {
      setMessage(outcome.error.message || '组件保存失败')
      return
    }

    setMessage(
      outcome.currentAtCompletion
        ? '组件已保存'
        : '已保存当前快照，仍有未保存修改',
    )
    if (componentId === 'new' && outcome.currentAtCompletion) {
      commitStudioNavigation(
        `#/components/${encodeURIComponent(outcome.result.id)}`,
      )
    }
  }


  async function publishRemote() {
    if (!publicationClient || !remotePublicationRepository || !canPublish) return
    setPublicationBusy(true)
    try {
      const result = await publishComponentExplicitly(component, {
        client: publicationClient,
        remoteRepository: remotePublicationRepository,
      })
      setPublicationObservation(result.observation)
      updatePackage('status', 'ready')
      setMessage(`组件已发布：revision ${result.revision.revision}`)
    } catch (error) {
      if (
        error instanceof ComponentPublicationClientError
        && error.code === 'unauthorized'
      ) {
        setPublicationSession({ authenticated: false })
      }
      setMessage(publicationErrorMessage(error, publicationObservation))
    } finally {
      setPublicationBusy(false)
    }
  }

  function renderLayerInspector() {
    const selectedLayer = singleSelectedLayerId
      ? component.visual.layers.find((layer) => layer.id === singleSelectedLayerId)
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
                        existingNames={component.visual.layers
                          .filter((candidate) => candidate.id !== selectedLayer.id)
                          .map((candidate) => candidate.name)}
                        autoFocus
                        onCommit={(nextName) => {
                          const result = renameComponentVisualLayer(
                            component.visual,
                            selectedLayer.id,
                            nextName,
                          )
                          if (result.status === 'success') {
                            updatePackage('visual', result.visual)
                            selectLayer(result.nextId)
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

          {mode === 'preview' && workPage === 'canvas' && component.visual.mode === 'composite' && (
            <div className="component-canvas-preview-panel" aria-label="画布预览调试">
              <CollapsibleInspectorGroup title="预览数据" defaultOpen>
                <ComponentPreviewValues
                  definition={definition}
                  values={previewProps}
                  onChange={setPreviewProps}
                  attributeValues={previewAttributes}
                  onAttributeChange={setPreviewAttributes}
                  hasOverrides={previewHasOverrides}
                  onReset={resetPreviewValues}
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
                    visual={component.visual}
                    readOnly={editingDisabled}
                    selectedLayerId={singleSelectedLayerId}
                    onSelectionChange={selectLayer}
                    onChange={(visual) => updatePackage('visual', visual)}
                  />
                  <ComponentVisualStyleInspector
                    visual={component.visual}
                    readOnly={editingDisabled}
                    selectedLayerId={singleSelectedLayerId}
                    onChange={(visual) => updatePackage('visual', visual)}
                  />
                </div>
              )}

              {layerInspectorTab === 'rules' && (
                <div className="component-layer-inspector-body">
                  <ComponentVisualRuleEditor
                    definition={definition}
                    visual={component.visual}
                    layerId={singleSelectedLayerId}
                    readOnly={editingDisabled}
                    onChange={(visual) => updatePackage('visual', visual)}
                    onNavigateToProperties={() => {
                      setWorkPage('definition')
                      setInspectorTab('properties')
                    }}
                  />
                </div>
              )}

              {layerInspectorTab === 'animations' && (
                <div className="component-layer-inspector-body">
                  <ComponentVisualAnimationEditor
                    definition={definition}
                    visual={component.visual}
                    layerId={singleSelectedLayerId}
                    readOnly={editingDisabled}
                    onChange={(visual) => updatePackage('visual', visual)}
                    onNavigateToProperties={() => {
                      setWorkPage('definition')
                      setInspectorTab('properties')
                    }}
                  />
                </div>
              )}

              {layerInspectorTab === 'behaviors' && (
                <div className="component-layer-inspector-body">
                  <ComponentLayerMethodInspector
                    layer={selectedLayer}
                    visual={component.visual}
                    readOnly={editingDisabled}
                    onApplied={setMessage}
                    onUpdateLayer={(updatedLayer) => {
                      const layers = component.visual.layers.map((l) =>
                        l.id === updatedLayer.id ? updatedLayer : l,
                      )
                      updatePackage('visual', { ...component.visual, layers })
                    }}
                    onUpdateVisual={(nextVisual) => updatePackage('visual', nextVisual)}
                  />
                </div>
              )}
            </>
          )}
        </section>
      </aside>
    )
  }

  function renderComponentDefinitionPage() {
    return (
      <section className="component-definition-page component-semantic-inspector" aria-label="组件定义工作页">
        <div className="component-root-inspector">
          <header className="component-definition-header">
            <div className="component-definition-header-title-row">
              {isEditingTitle ? (
                <div className="component-definition-title-edit-form">
                  <Input
                    ref={titleInputRef}
                    autoFocus
                    value={titleDraft}
                    disabled={editingDisabled}
                    aria-label="组件名称"
                    placeholder="输入组件名称"
                    className="component-definition-title-input"
                    onChange={(event) => setTitleDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        commitTitle()
                      } else if (event.key === 'Escape') {
                        event.preventDefault()
                        setTitleDraft(definition.title)
                        cancelTransaction()
                        setIsEditingTitle(false)
                      }
                    }}
                    onBlur={commitTitle}
                  />
                </div>
              ) : (
                <div className="component-definition-title-display">
                  <span
                    className="component-definition-title-text"
                    title={editingDisabled ? undefined : `${definition.title || '未命名组件'}（点击编辑名称）`}
                    onClick={() => {
                      if (!editingDisabled) {
                        setTitleDraft(definition.title)
                        setIsEditingTitle(true)
                      }
                    }}
                  >
                    {definition.title || '未命名组件'}
                  </span>               </div>
              )}

              <div className="component-definition-status-wrapper">
                {builtInReadOnly ? (
                  <span
                    className="component-status-badge status-ready"
                    title="内置只读组件"
                  >
                    内置
                  </span>
                ) : (
                  <Select
                    value={component.status}
                    disabled={editingDisabled}
                    ariaLabel="组件状态"
                    className={`component-status-select status-${component.status}`}
                    options={statusOptions}
                    onValueChange={(nextValue) => updateStatus(nextValue as ComponentStatus)}
                  />
                )}
              </div>
            </div>

            <div className="component-definition-desc-row">
              {isEditingDesc ? (
                <div className="component-definition-desc-edit-form">
                  <Textarea
                    ref={descInputRef}
                    autoFocus
                    rows={3}
                    value={descDraft}
                    disabled={editingDisabled}
                    aria-label="组件说明"
                    placeholder="输入组件说明"
                    className="component-definition-desc-textarea"
                    onChange={(event) => setDescDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                        event.preventDefault()
                        commitDesc()
                      } else if (event.key === 'Escape') {
                        event.preventDefault()
                        setDescDraft(definition.description ?? '')
                        cancelTransaction()
                        setIsEditingDesc(false)
                      }
                    }}
                    onBlur={commitDesc}
                  />
                </div>
              ) : (
                <div
                  className="component-definition-desc-display"
                  onClick={() => {
                    if (!editingDisabled) {
                      setDescDraft(definition.description ?? '')
                      setIsEditingDesc(true)
                    }
                  }}
                >
                  <p
                    className={`component-definition-desc-text ${!definition.description?.trim() ? 'is-empty' : ''}`}
                    title={editingDisabled ? undefined : definition.description?.trim() ? `${definition.description}（点击编辑说明）` : '点击编辑说明'}
                  >
                    {definition.description?.trim() || '\u00A0'}
                  </p>
                </div>
              )}
            </div>

            <div className="component-definition-meta-row" aria-label="组件标识与分类">
              <label className="component-definition-meta-field">
                <span>分类</span>
                {builtInReadOnly ? (
                  <span className="component-definition-meta-readonly">{definition.category}</span>
                ) : (
                  <Input
                    value={categoryDraft}
                    disabled={editingDisabled}
                    aria-label="组件分类"
                    placeholder="例如：阀门 / 泵 / 自定义"
                    className="component-definition-meta-input"
                    onChange={(event) => {
                      setCategoryDraft(event.target.value)
                      if (metaError) setMetaError('')
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        commitCategory()
                        event.currentTarget.blur()
                      } else if (event.key === 'Escape') {
                        event.preventDefault()
                        event.stopPropagation()
                        metaCancelRef.current = 'category'
                        setCategoryDraft(definition.category)
                        setMetaError('')
                        cancelTransaction()
                        event.currentTarget.blur()
                      }
                    }}
                    onBlur={commitCategory}
                  />
                )}
              </label>

              <label className="component-definition-meta-field component-definition-meta-field-type">
                <span>类型</span>
                {!editingDisabled && component.status === 'draft' ? (
                  <Input
                    value={typeDraft}
                    aria-label="组件类型"
                    placeholder="custom.my-component"
                    className="component-definition-meta-input component-definition-meta-type-input"
                    onChange={(event) => {
                      setTypeDraft(event.target.value)
                      if (metaError) setMetaError('')
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        commitType()
                        event.currentTarget.blur()
                      } else if (event.key === 'Escape') {
                        event.preventDefault()
                        event.stopPropagation()
                        metaCancelRef.current = 'type'
                        setTypeDraft(definition.type)
                        setMetaError('')
                        cancelTransaction()
                        event.currentTarget.blur()
                      }
                    }}
                    onBlur={commitType}
                  />
                ) : (
                  <code
                    className="component-definition-meta-code"
                    title={
                      builtInReadOnly
                        ? '内置组件类型标识为只读'
                        : component.status === 'ready'
                          ? '组件处于可用状态时锁定类型标识；如需修改请先退回草稿'
                          : definition.type
                    }
                  >
                    {definition.type}
                  </code>
                )}
              </label>
            </div>
            {metaError && (
              <p className="component-definition-meta-error" role="alert">
                {metaError}
              </p>
            )}

            {builtInReadOnly && (
              <div className="component-readonly-note">
                内置组件可查看配置与预览，不能在这里修改内部图形。
              </div>
            )}

            {!builtInReadOnly && !portableCapability.activatable && (
              <p className="component-inspector-help" role="status">
                当前含有旧 Action/Event 声明，不能激活、导出或发布。请在“操作（未开放）”或“事件（未开放）”页删除这些声明。
              </p>
            )}
          </header>

          <div className="component-definition-page-tabs">
            <Tabs
              value={inspectorTab}
              items={builtInReadOnly ? TRUSTED_INSPECTOR_TABS : PORTABLE_INSPECTOR_TABS}
              onValueChange={setInspectorTab}
              ariaLabel="组件定义配置"
              className="component-inspector-tabs underline-tabs"
            />
          </div>

          {inspectorTab === 'properties' && (
            <div className="property-section-list component-root-inspector-body">
              {mode === 'preview' && workPage === 'definition' && component.visual.mode === 'composite' && (
                <CollapsibleInspectorGroup title="预览数据">
                  <ComponentPreviewValues
                    definition={definition}
                    values={previewProps}
                    onChange={setPreviewProps}
                    attributeValues={previewAttributes}
                    onAttributeChange={setPreviewAttributes}
                    hasOverrides={previewHasOverrides}
                    onReset={resetPreviewValues}
                  />
                </CollapsibleInspectorGroup>
              )}

              <CollapsibleInspectorGroup title="静态属性" className="component-root-public-attributes">
                <p className="component-inspector-help">
                  放入组态画布后可配置的固定参数，例如运行色、报警色和显示精度。
                </p>
                <div className="component-static-size-block">
                  <div className="property-grid component-definition-size-grid">
                    {([
                      ['defaultWidth', 'W', '默认宽 (Default Width)'],
                      ['defaultHeight', 'H', '默认高 (Default Height)'],
                      ['minWidth', 'Min W', '最小宽 (Min Width)'],
                      ['minHeight', 'Min H', '最小高 (Min Height)'],
                    ] as Array<[keyof ComponentDefinition['size'], string, string]>).map(([field, label, title]) => (
                      <label key={field} className="property-field compact" title={title}>
                        <span>{label}</span>
                        <NumberInput
                          min="1"
                          value={definition.size[field]}
                          disabled={editingDisabled}
                          onChange={(event) => updateSize(field, Number(event.target.value))}
                        />
                      </label>
                    ))}
                  </div>
                </div>

                <ComponentAttributeContractEditor
                  definition={definition}
                  readOnly={editingDisabled}
                  onChange={updateDefinition}
                />
              </CollapsibleInspectorGroup>

              <CollapsibleInspectorGroup title="运行属性" className="component-root-public-properties">
                <p className="component-inspector-help">
                  可绑定设备数据的运行值，例如开关状态、温度和液位。未绑定时使用配置的默认值。
                </p>
                <ComponentPropertyContractEditor
                  definition={definition}
                  readOnly={editingDisabled}
                  onChange={updateDefinition}
                />
              </CollapsibleInspectorGroup>
            </div>
          )}

          {inspectorTab === 'anchors' && (
            <ComponentContractEditor
              definition={definition}
              readOnly={editingDisabled}
              portableUser={!builtInReadOnly}
              tab="anchors"
              onChange={updateDefinition}
            />
          )}

          {inspectorTab === 'actions' && (
            <ComponentContractEditor
              definition={definition}
              readOnly={editingDisabled}
              portableUser={!builtInReadOnly}
              tab="actions"
              onChange={updateDefinition}
            />
          )}

          {inspectorTab === 'events' && (
            <ComponentContractEditor
              definition={definition}
              readOnly={editingDisabled}
              portableUser={!builtInReadOnly}
              tab="events"
              onChange={updateDefinition}
            />
          )}
        </div>
      </section>
    )
  }

  return (
    <>
      <StudioShell
        className="component-studio-shell"
        toolbarPlacement="canvas"
        documentTitle={definition.title}
        documentType="组件"
        dirty={saveState.dirty}
        workspaceNavigationLabel="返回组件库工作台"
        onNavigateWorkspace={onNavigateWorkspace}
        onFocusCapture={(event) => {
          if (!editingDisabled && isTextEditingTarget(event.target)) beginTransaction()
        }}
        onBlurCapture={(event) => {
          if (!editingDisabled && isTextEditingTarget(event.target)) commitTransaction()
        }}
        documentActions={(
          <>
            <Button
              variant="primary"
              disabled={builtInReadOnly || saveState.saving || (!saveState.dirty && saveState.status !== 'error')}
              onClick={() => void save()}
            >
              {saveState.saving ? '保存中…' : '保存'}
            </Button>
            <span className={`document-save-status ${saveState.status}`}>
              {saveState.saving
                ? saveState.changedWhileSaving ? '保存中 · 有新修改' : '保存中…'
                : saveState.status === 'error' ? '保存失败'
                : saveState.dirty ? '未保存' : '已保存'}
            </span>
            <Button disabled={!canPublish} onClick={() => void publishRemote()}>
              {publicationBusy ? '处理中…' : '发布'}
            </Button>
          </>
        )}
        mainToolbar={(
          <div
            className="component-canvas-commands-rail"
            title={workPage !== 'canvas' ? '点击切换到设计画布' : undefined}
            onClick={workPage !== 'canvas' ? () => setWorkPage('canvas') : undefined}
          >
            <div
              className="component-canvas-commands"
              data-active={workPage === 'canvas'}
              inert={workPage !== 'canvas'}
              aria-hidden={workPage !== 'canvas'}
            >
              <div className="component-edit-tool-group" role="group" aria-label="编辑">
                <div ref={setComponentEditToolbarHost} className="component-edit-command-host" />
                <ComponentGroupCommand
                  visual={component.visual}
                  selectedLayerIds={selectedLayerIds}
                  disabled={!componentCanvasEditable}
                  onChange={(visual) => updatePackage('visual', visual)}
                  onSelectionReplace={replaceLayerSelection}
                  onApplied={setMessage}
                />
              </div>
              <ComponentGeometryToolbarGroup
                visual={component.visual}
                selectedLayerIds={selectedLayerIds}
                disabled={!componentCanvasEditable}
                onChange={(visual) => updatePackage('visual', visual)}
                onApplied={setMessage}
              />
              <div ref={setComponentViewToolbarHost} className="canvas-tool-group component-view-command-host" role="group" aria-label="画布辅助">
                <ToolbarButton
                  iconOnly
                  className={`icon-button toggle-button component-snap-toggle${snapEnabled ? ' active' : ''}`}
                  title={snapEnabled ? '关闭吸附' : '开启吸附'}
                  aria-label="吸附"
                  aria-pressed={snapEnabled}
                  disabled={!componentCanvasEditable}
                  onClick={() => setSnapEnabled((current) => !current)}
                >
                  <SnapIcon />
                </ToolbarButton>
              </div>
            </div>
          </div>
        )}
        toolbarAside={(
          <div className="component-workpage-navigation" aria-label="中央工作区导航">
            <SegmentedControl<ComponentWorkPage>
              value={workPage}
              items={WORK_PAGE_ITEMS}
              iconOnly
              expandActive
              onValueChange={setWorkPage}
              ariaLabel="组件工作页"
              className="component-workpage-switch"
            />
          </div>
        )}
        modeControl={(
          <SegmentedControl
            value={mode}
            items={MODE_ITEMS}
            onValueChange={setMode}
            ariaLabel="组件工作模式"
            className="mode-switch"
          />
        )}
        leftPanel={(
        <aside className="component-panel component-layer-panel" aria-label="组件内部图层">
          <ComponentVisualTreeEditor
            visual={component.visual}
            readOnly={editingDisabled}
            dropTarget={componentArtboard}
            selectedLayerIds={selectedLayerIds}
            primaryLayerId={primaryLayerId}
            onSelectionReplace={replaceLayerSelection}
            onApplied={setMessage}
            onSelectionChange={selectLayer}
            onChange={(visual) => updatePackage('visual', visual)}
          />
        </aside>
        )}
        center={(
        <div className={`component-workspace component-workspace-${workPage}`}>
          <section
            id="component-canvas-page"
            className="component-work-page component-canvas-area"
            data-active={workPage === 'canvas'}
            aria-label="组件设计画布"
            title={workPage !== 'canvas' ? '点击切换到设计画布' : undefined}
            onClick={workPage !== 'canvas' ? () => setWorkPage('canvas') : undefined}
          >
            <div
              className="component-work-page-content component-canvas-page-content"
              inert={workPage !== 'canvas'}
              aria-hidden={workPage !== 'canvas'}
            >
              {message && (
                <div className="canvas-toast component-canvas-toast" role="status" aria-live="polite">
                  {message}
                </div>
              )}

              <ComponentVisualCanvas
                visual={component.visual}
                anchors={definition.anchors}
                attributeValues={previewAttributes}
                propertyValues={previewProps}
                componentTitle={definition.title}
                designWidth={definition.size.defaultWidth}
                designHeight={definition.size.defaultHeight}
                selectedLayerIds={selectedLayerIds}
                primaryLayerId={primaryLayerId}
                mode={mode}
                readOnly={builtInReadOnly}
                snapEnabled={snapEnabled}
                canUndo={canUndo}
                canRedo={canRedo}
                editToolbarHost={componentEditToolbarHost}
                viewToolbarHost={componentViewToolbarHost}
                onArtboardElementChange={setComponentArtboard}
                onUndo={undo}
                onRedo={redo}
                onSelectionChange={selectLayer}
                onSelectionReplace={replaceLayerSelection}
                onChange={(visual) => updatePackage('visual', visual)}
                onAnchorsChange={(anchors) => updateDefinitionField('anchors', anchors)}
              />
            </div>
            {workPage !== 'canvas' && (
              <div className="component-work-page-collapsed-hint" aria-hidden="true">
                <div className="component-collapsed-pill">
                  <DesignNibIcon />
                  <span className="component-collapsed-pill-label">图形画布</span>
                  <span className="component-collapsed-pill-arrow">›</span>
                </div>
              </div>
            )}
          </section>
          <section
            id="component-definition-page"
            className="component-work-page component-definition-page-host"
            data-active={workPage === 'definition'}
            aria-label="组件定义工作页"
            title={workPage !== 'definition' ? '点击切换到组件开发' : undefined}
            onClick={workPage !== 'definition' ? () => setWorkPage('definition') : undefined}
          >
            <div
              className="component-work-page-content component-definition-page-content"
              inert={workPage !== 'definition'}
              aria-hidden={workPage !== 'definition'}
            >
              {renderComponentDefinitionPage()}
            </div>
            {workPage !== 'definition' && (
              <div className="component-work-page-collapsed-hint" aria-hidden="true">
                <div className="component-collapsed-pill">
                  <SettingsHorizontalIcon />
                  <span className="component-collapsed-pill-label">Coding 开发</span>
                  <span className="component-collapsed-pill-arrow">‹</span>
                </div>
              </div>
            )}
          </section>
        </div>
        )}
        rightPanel={renderLayerInspector()}
        status={(
          <>
            <span className="studio-status-cluster studio-status-mode">
              <strong>{mode === 'preview' ? '预览' : '设计'}</strong>
              <span>{selectionLabel}</span>
            </span>
            <span className="studio-status-cluster">
              <code>{definition.size.defaultWidth} × {definition.size.defaultHeight}</code>
              <span>{snapStatus}</span>
            </span>
          </>
        )}
      />

      <EditorLeaveDialog
        open={leaveProtection.pendingTargetHash !== null}
        saveStatus={saveState.status}
        saving={saveState.saving}
        busy={leaveProtection.leavingBusy}
        errorMessage={saveState.error?.message}
        onSaveAndLeave={() => void leaveProtection.saveAndLeave()}
        onDiscardAndLeave={leaveProtection.discardAndLeave}
        onCancel={leaveProtection.cancelLeave}
      />
    </>
  )
}
