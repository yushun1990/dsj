import '../../styles/editor-legacy.css'
import '../../styles/workbench.css'
import { useCallback, useEffect, useMemo, useState } from 'react'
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
  SegmentedControl,
  ToolbarButton,
  type SegmentedControlItem,
} from '../../ui'
import {
  hasComponentPreviewOverrides,
  normalizeComponentPreviewAttributes,
  normalizeComponentPreviewProperties,
  planComponentStatusTransition,
} from './contract/component-authoring-lifecycle'
import {
  ComponentDefinitionPage,
  type ComponentInspectorTab,
} from './contract/ComponentDefinitionPage'
import { ComponentGroupCommand } from './layers/ComponentLayerCommands'
import { ComponentGeometryToolbarGroup } from './canvas/ComponentGeometryToolbarGroup'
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
import { ComponentLayerInspectorPanel } from './inspector/ComponentLayerInspectorPanel'
import {
  ComponentVisualTreeEditor,
  type ComponentWorkbenchMode,
} from './layers/ComponentVisualTreeEditor'
import {
  createComponentDraft,
  getComponentDefinition,
  saveComponentDefinitionAsync,
  type ComponentLibraryEntry,
  type ComponentStatus,
} from '../../persistence/component-library-storage'
import './component-editor.css'

type ComponentWorkPage = 'canvas' | 'definition'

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
  const [inspectorTab, setInspectorTab] = useState<ComponentInspectorTab>('properties')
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
  const previewHasOverrides = useMemo(
    () => hasComponentPreviewOverrides(definition, previewAttributes, previewProps),
    [definition, previewAttributes, previewProps],
  )

  const canPublish = Boolean(
    publicationClient
    && remotePublicationRepository
    && publicationSession?.authenticated
    && publicationReady
    && !publicationBusy,
  )
  const singleSelectedLayerId =
    selectedLayerIds.length === 1 ? primaryLayerId : null
  const selectionLabel = selectedLayerIds.length === 0
    ? definition.title
    : selectedLayerIds.length > 1
      ? `已选 ${selectedLayerIds.length} 个图层`
      : component.visual.layers.find((layer) => layer.id === singleSelectedLayerId)?.name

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
    setMessage(
      plan.status === 'ready'
        ? '已设为“可用”状态，保存后将激活到 SCADA 组件面板并支持导出'
        : '已退回“草稿”状态，保存后将从 SCADA 组件面板隐藏',
    )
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
            <span className={`document-save-status ${saveState.status}`}>
              {saveState.saving
                ? saveState.changedWhileSaving ? '保存中 · 有新修改' : '保存中…'
                : saveState.status === 'error' ? '保存失败'
                : saveState.dirty ? '未保存' : '已保存'}
            </span>
            <Button
              variant={saveState.dirty || saveState.status === 'error' ? 'primary' : 'secondary'}
              disabled={builtInReadOnly || saveState.saving || (!saveState.dirty && saveState.status !== 'error')}
              onClick={() => void save()}
            >
              {saveState.saving ? '保存中…' : '保存'}
            </Button>
            {publicationClient && (
              <Button disabled={!canPublish} onClick={() => void publishRemote()}>
                {publicationBusy ? '处理中…' : '发布'}
              </Button>
            )}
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
              <ComponentDefinitionPage
                component={component}
                mode={mode}
                workPage={workPage}
                builtInReadOnly={builtInReadOnly}
                editingDisabled={editingDisabled}
                portableActivatable={portableCapability.activatable}
                inspectorTab={inspectorTab}
                onInspectorTabChange={setInspectorTab}
                previewAttributes={previewAttributes}
                previewProps={previewProps}
                previewHasOverrides={previewHasOverrides}
                onPreviewAttributesChange={setPreviewAttributes}
                onPreviewPropsChange={setPreviewProps}
                onResetPreviewValues={resetPreviewValues}
                onUpdateStatus={updateStatus}
                onUpdateDefinition={updateDefinition}
                onUpdateDefinitionField={updateDefinitionField}
                onUpdateSize={updateSize}
                onCommitTransaction={commitTransaction}
                onCancelTransaction={cancelTransaction}
              />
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
        rightPanel={(
          <ComponentLayerInspectorPanel
            definition={definition}
            visual={component.visual}
            mode={mode}
            workPage={workPage}
            editingDisabled={editingDisabled}
            selectedLayerIds={selectedLayerIds}
            singleSelectedLayerId={singleSelectedLayerId}
            previewAttributes={previewAttributes}
            previewProps={previewProps}
            previewHasOverrides={previewHasOverrides}
            onPreviewAttributesChange={setPreviewAttributes}
            onPreviewPropsChange={setPreviewProps}
            onResetPreviewValues={resetPreviewValues}
            onSelectLayer={selectLayer}
            onUpdateVisual={(visual) => updatePackage('visual', visual)}
            onNavigateToProperties={() => {
              setWorkPage('definition')
              setInspectorTab('properties')
            }}
            onAppliedMessage={setMessage}
          />
        )}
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
