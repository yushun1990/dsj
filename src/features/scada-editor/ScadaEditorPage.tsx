import '../../styles/editor-legacy.css'
import '../../styles/workbench.css'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from 'react'
import { loadScadaScene, saveScadaSceneAsync } from '../../persistence/scada-works-storage'
import { builtInComponentRegistry } from '../../component-system/builtins'
import { previewRuntime } from '../../runtime'
import { SceneNavigator } from './SceneNavigator'
import { ScenePalette } from './ScenePalette'
import type { BehaviorActionTarget } from './ComponentInteractionsInspector'
import { ScadaEditorToolbar } from './ScadaEditorToolbar'
import {
  ScadaInspectorPanel,
  type ScadaInspectorTab,
} from './ScadaInspectorPanel'
import {
  hasDuplicateConnection,
  reconnectSceneConnection,
  type ConnectionEndpointRole,
} from '../../scene/connection-commands'
import {
  alignNodes,
  distributeNodes,
  getRootNodes,
  type AlignMode,
  type DistributeMode,
  type SnapSettings,
  type TransformUpdates,
} from '../../scene/geometry'
import {
  cloneSceneSubtrees,
  deleteSceneNodes,
  groupSceneNodes,
  ungroupSceneNode,
} from '../../scene/hierarchy'
import {
  createComponentNode,
  createSceneConnection,
  createSceneId,
  isGroupNode,
  type ConnectionEndpoint,
  type NodeTransform,
  type SceneConnection,
  type SceneDocument,
  type SceneNode,
} from '../../scene/model'
import {
  applyTransformsWithinScene,
  constrainSceneNodesToArtboard,
} from '../../scene/scene-bounds'
import {
  getSceneSizePresetId,
  resizeSceneToPreset,
  SCENE_SIZE_PRESETS,
} from '../../scene/scene-size'
import { parseSceneDocument } from '../../scene/validation'
import { useSceneHistory } from '../../scene/use-scene-history'
import { isTextEditingTarget, shouldIgnoreEditorShortcut } from '../../editor/keyboard'
import { EditorLeaveDialog } from '../../editor/EditorLeaveDialog'
import { StudioShell, type StudioMenuCommand } from '../../editor/StudioShell'
import { useEditorLeaveProtection } from '../../editor/use-editor-leave-protection'
import { useEditorSaveState } from '../../editor/use-editor-save-state'
import {
  SceneRenderer,
  type RendererMode,
} from '../../renderer/SceneRenderer'
import {
  Button,
  SegmentedControl,
  Tabs,
  type SegmentedControlItem,
  type StudioTabItem,
} from '../../ui'

type LeftDockTab = 'components' | 'layers'

const MODE_ITEMS: Array<SegmentedControlItem<RendererMode>> = [
  { value: 'editor', label: '设计' },
  { value: 'preview', label: '预览' },
]

const LEFT_DOCK_TABS: Array<StudioTabItem<LeftDockTab>> = [
  { value: 'components', label: '组件' },
  { value: 'layers', label: '图层' },
]

function getInitialSelectedIds(scene: SceneDocument) {
  const firstRoot = getRootNodes(scene)[0]
  return firstRoot ? [firstRoot.id] : []
}

export function ScadaEditorPage({
  workId,
  onNavigateWorkspace,
}: {
  workId: string
  onNavigateWorkspace: () => void
}) {
  const [mode, setMode] = useState<RendererMode>('editor')
  const designEditingEnabled = mode === 'editor'
  const {
    scene,
    selectedNodeIds,
    selectedConnectionId,
    setScene,
    setSelectedNodeIds,
    setSelectedConnectionId,
    commit,
    cancelPending,
    undo,
    redo,
    canUndo,
    canRedo,
    reset: resetHistory,
  } = useSceneHistory(() => {
    const initialScene = loadScadaScene(workId)
    return {
      scene: initialScene,
      selectedNodeIds: getInitialSelectedIds(initialScene),
      selectedConnectionId: null,
    }
  })
  const [leftDockTab, setLeftDockTab] = useState<LeftDockTab>('components')
  const [message, setMessage] = useState('')
  const [inspectorTab, setInspectorTab] = useState<ScadaInspectorTab>('properties')
  const [gridVisible, setGridVisible] = useState(true)
  const [snapSettings, setSnapSettings] = useState<SnapSettings>({
    enabled: true,
    gridEnabled: true,
    gridSize: 24,
    objectEnabled: true,
    threshold: 7,
  })
  const importInputRef = useRef<HTMLInputElement>(null)
  const persistScene = useCallback(
    (document: SceneDocument) => saveScadaSceneAsync(workId, document),
    [workId],
  )
  const saveState = useEditorSaveState({
    document: scene,
    initiallySaved: true,
    saveDocument: persistScene,
  })
  const leaveProtection = useEditorLeaveProtection({
    isDirtyNow: saveState.isDirtyNow,
    isSavingNow: saveState.isSavingNow,
    save: saveState.save,
  })

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.key === 'Escape' &&
        !event.isComposing &&
        isTextEditingTarget(event.target)
      ) {
        event.preventDefault()
        cancelPending()
        if (event.target instanceof HTMLElement) {
          event.target.blur()
        }
        return
      }

      if (shouldIgnoreEditorShortcut(event) || !designEditingEnabled) {
        return
      }

      const isUndo =
        (event.ctrlKey || event.metaKey) &&
        !event.shiftKey &&
        event.key.toLowerCase() === 'z'
      const isRedo =
        (event.ctrlKey || event.metaKey) &&
        (event.key.toLowerCase() === 'y' ||
          (event.shiftKey && event.key.toLowerCase() === 'z'))

      if (isUndo) {
        event.preventDefault()
        undo()
      } else if (isRedo) {
        event.preventDefault()
        redo()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [cancelPending, designEditingEnabled, undo, redo])

  useEffect(() => {
    if (mode !== 'preview') {
      return
    }

    return previewRuntime.subscribeEvents((event) => {
      const sourceNode = scene.nodes.find((node) => node.id === event.nodeId)
      const eventTitle =
        builtInComponentRegistry
          .get(event.componentType)
          ?.definition.events[event.eventName]?.title ?? event.eventName
      setMessage(`${sourceNode?.name ?? event.nodeId} · ${eventTitle}`)
    })
  }, [mode, scene.nodes])

  const rootNodes = getRootNodes(scene)
  const selectedNodes = selectedNodeIds
    .map((nodeId) => scene.nodes.find((node) => node.id === nodeId))
    .filter((node): node is SceneNode => Boolean(node))
  const primaryNode = selectedNodes[selectedNodes.length - 1] ?? null
  const selectedConnection = scene.connections.find(
    (connection) => connection.id === selectedConnectionId,
  ) ?? null
  const primaryComponentRegistration =
    primaryNode && !isGroupNode(primaryNode)
      ? builtInComponentRegistry.get(primaryNode.type)
      : null

  const canGroup =
    selectedNodeIds.length >= 2 &&
    selectedNodes.length === selectedNodeIds.length &&
    selectedNodes.every(
      (node) => node.parentId === selectedNodes[0]?.parentId,
    )
  const canUngroup =
    selectedNodes.length === 1 &&
    Boolean(primaryNode && isGroupNode(primaryNode))
  const hasSelection = selectedNodes.length > 0 || Boolean(selectedConnection)

  function selectNodes(nodeIds: string[]) {
    setSelectedNodeIds(nodeIds)

    if (nodeIds.length > 0) {
      setSelectedConnectionId(null)
    }
  }

  function selectConnection(connectionId: string | null) {
    setSelectedConnectionId(connectionId)

    if (connectionId) {
      setSelectedNodeIds([])
    }
  }

  function updateNode(
    nodeId: string,
    updater: (node: SceneNode) => SceneNode,
  ) {
    if (!designEditingEnabled) return

    setScene((current) => ({
      ...current,
      nodes: current.nodes.map((node) =>
        node.id === nodeId ? updater(node) : node,
      ),
    }))
  }

  function updateConnection(
    connectionId: string,
    updater: (connection: SceneConnection) => SceneConnection,
  ) {
    if (!designEditingEnabled) return

    setScene((current) => ({
      ...current,
      connections: current.connections.map((connection) =>
        connection.id === connectionId ? updater(connection) : connection,
      ),
    }))
  }

  const commitScene = useCallback(() => {
    if (!designEditingEnabled) return
    commit()
  }, [commit, designEditingEnabled])

  function updateNodeTransforms(updates: TransformUpdates) {
    if (!designEditingEnabled || Object.keys(updates).length === 0) {
      return
    }

    commit((current) => applyTransformsWithinScene(current, updates))
  }

  function updateNodeTransform(nodeId: string, transform: NodeTransform) {
    updateNodeTransforms({ [nodeId]: transform })
  }

  function addComponent(componentType: string) {
    if (!designEditingEnabled) return

    const registration = builtInComponentRegistry.require(componentType)
    const existingCount = scene.nodes.filter(
      (node) => !isGroupNode(node) && node.type === componentType,
    ).length
    const node = createComponentNode(
      componentType,
      existingCount + 1,
      Math.min(rootNodes.length * 18, 120),
    )

    commit(
      (current) => ({
        ...current,
        nodes: [...current.nodes, node],
      }),
      { selectedNodeIds: [node.id], selectedConnectionId: null },
    )
    setMessage(`已添加 ${registration.definition.title}`)
  }

  function duplicateSelectedNodes() {
    if (!designEditingEnabled || selectedNodes.length === 0) {
      return
    }

    const result = cloneSceneSubtrees(scene, selectedNodeIds)
    commit(constrainSceneNodesToArtboard(result.scene), {
      selectedNodeIds: result.rootIds,
      selectedConnectionId: null,
    })
    setMessage(`已复制 ${result.rootIds.length} 个根节点及其内部连线`)
  }

  function deleteSelection() {
    if (!designEditingEnabled) return

    if (selectedConnection) {
      commit(
        (current) => ({
          ...current,
          connections: current.connections.filter(
            (connection) => connection.id !== selectedConnection.id,
          ),
        }),
        { selectedConnectionId: null },
      )
      setMessage(`已删除连线 ${selectedConnection.name}`)
      return
    }

    if (selectedNodes.length === 0) {
      return
    }

    commit(deleteSceneNodes(scene, selectedNodeIds), { selectedNodeIds: [] })
    setMessage(`已删除 ${selectedNodes.length} 个选中节点及关联连线`)
  }

  function groupSelectedNodes() {
    if (!designEditingEnabled || !canGroup) {
      return
    }

    const result = groupSceneNodes(scene, selectedNodeIds)

    if (!result.groupId) {
      setMessage('当前选择无法组合')
      return
    }

    commit(result.scene, {
      selectedNodeIds: [result.groupId],
      selectedConnectionId: null,
    })
    setMessage('已组合节点，现有连线端点保持附着')
  }

  function ungroupSelectedNode() {
    if (!designEditingEnabled || !primaryNode || !isGroupNode(primaryNode)) {
      return
    }

    const result = ungroupSceneNode(scene, primaryNode.id)
    commit(result.scene, {
      selectedNodeIds: result.childIds,
      selectedConnectionId: null,
    })
    setMessage(`已拆分组合，连线仍引用原始子组件锚点`)
  }

  function createConnection(
    source: ConnectionEndpoint,
    target: ConnectionEndpoint,
  ) {
    if (!designEditingEnabled) return

    if (hasDuplicateConnection(scene, source, target)) {
      setMessage('这两个锚点之间已经存在连接')
      return
    }

    const connection = createSceneConnection(
      scene.connections.length + 1,
      source,
      target,
    )

    commit(
      (current) => ({
        ...current,
        connections: [...current.connections, connection],
      }),
      { selectedNodeIds: [], selectedConnectionId: connection.id },
    )
    setMessage(`已创建 ${connection.name}`)
  }

  function reconnectConnection(
    connectionId: string,
    role: ConnectionEndpointRole,
    endpoint: ConnectionEndpoint,
  ) {
    if (!designEditingEnabled) return false

    const result = reconnectSceneConnection(
      scene,
      connectionId,
      role,
      endpoint,
    )

    if (result.status === 'updated') {
      commit(result.scene, { selectedConnectionId: connectionId })
      setMessage(role === 'source' ? '已重新连接起点' : '已重新连接终点')
      return true
    }

    if (result.status === 'unchanged') {
      setMessage('端点位置未改变')
      return true
    }

    if (result.status === 'duplicate') {
      setMessage('目标锚点之间已经存在另一条连接')
      return false
    }

    if (result.status === 'incompatible') {
      setMessage('目标视觉锚点不可连接')
      return false
    }

    setMessage('待重连的连线已不存在')
    return false
  }

  function updateSelectedBaseProperty(
    property: 'visible' | 'locked',
    value: boolean,
  ) {
    if (!designEditingEnabled) return

    const selectedIdSet = new Set(selectedNodeIds)
    commit((current) => ({
      ...current,
      nodes: current.nodes.map((node) =>
        selectedIdSet.has(node.id)
          ? { ...node, [property]: value }
          : node,
      ),
    }))
  }

  function updatePrimaryComponentAttribute(
    key: string,
    value: string | number | boolean | null,
    commitImmediately: boolean,
  ) {
    if (!designEditingEnabled || !primaryNode || isGroupNode(primaryNode)) {
      return
    }

    const updateScene = (current: SceneDocument): SceneDocument => ({
      ...current,
      nodes: current.nodes.map((node) =>
        node.id === primaryNode.id && !isGroupNode(node)
          ? {
              ...node,
              attributes: {
                ...node.attributes,
                [key]: value,
              },
            }
          : node,
      ),
    })

    if (commitImmediately) {
      commit(updateScene)
    } else {
      setScene(updateScene)
    }
  }

  function updatePrimaryComponentProperty(
    key: string,
    value: string | number | boolean | null,
    commitImmediately: boolean,
  ) {
    if (!designEditingEnabled || !primaryNode || isGroupNode(primaryNode)) {
      return
    }

    const updateScene = (current: SceneDocument): SceneDocument => ({
      ...current,
      nodes: current.nodes.map((node) =>
        node.id === primaryNode.id && !isGroupNode(node)
          ? {
              ...node,
              propertyFallbacks: {
                ...node.propertyFallbacks,
                [key]: value,
              },
            }
          : node,
      ),
    })

    if (commitImmediately) {
      commit(updateScene)
    } else {
      setScene(updateScene)
    }
  }

  function updatePrimaryComponentBinding(
    key: string,
    runtimeKey: string | null,
  ) {
    if (
      !designEditingEnabled ||
      !primaryNode ||
      isGroupNode(primaryNode) ||
      !primaryComponentRegistration?.definition.properties[key]?.bindable
    ) {
      return
    }

    const existingBinding = primaryNode.bindings.find(
      (binding) => binding.property === key,
    )

    if ((existingBinding?.source.key ?? null) === runtimeKey) {
      return
    }

    const bindingId = existingBinding?.id ?? createSceneId('binding')

    commit((current) => ({
      ...current,
      nodes: current.nodes.map((node) => {
        if (node.id !== primaryNode.id || isGroupNode(node)) {
          return node
        }

        const bindings = node.bindings.filter(
          (binding) => binding.property !== key,
        )

        if (runtimeKey) {
          bindings.push({
            id: bindingId,
            property: key,
            source: {
              kind: 'runtime-value',
              key: runtimeKey,
            },
          })
        }

        return {
          ...node,
          bindings,
        }
      }),
    }))

    setMessage(
      runtimeKey
        ? `已绑定 ${key} → ${runtimeKey}`
        : `已取消 ${key} 的数据绑定`,
    )
  }

  function invokePrimaryAction(actionName: string) {
    if (!primaryNode || isGroupNode(primaryNode) || mode !== 'preview') {
      return
    }

    try {
      const result = previewRuntime.invokeAction(primaryNode.id, actionName)
      void Promise.resolve(result).catch((error: unknown) => {
        setMessage(error instanceof Error ? error.message : '操作请求失败')
      })
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '操作请求失败')
    }
  }

  function updatePrimaryEventActionBehavior(
    eventName: string,
    target: BehaviorActionTarget | null,
  ) {
    if (
      !designEditingEnabled ||
      !primaryNode ||
      isGroupNode(primaryNode) ||
      !primaryComponentRegistration?.definition.events[eventName]
    ) {
      return
    }

    if (target) {
      const targetNode = scene.nodes.find((node) => node.id === target.nodeId)
      const targetRegistration =
        targetNode && !isGroupNode(targetNode)
          ? builtInComponentRegistry.get(targetNode.type)
          : null

      if (!targetRegistration?.definition.actions[target.action]) {
        setMessage('目标组件操作不存在')
        return
      }
    }

    const existingBehavior = primaryNode.behaviors.find(
      (behavior) => behavior.trigger.event === eventName,
    )
    const behaviorId = existingBehavior?.id ?? createSceneId('behavior')

    commit((current) => ({
      ...current,
      nodes: current.nodes.map((node) => {
        if (node.id !== primaryNode.id || isGroupNode(node)) {
          return node
        }

        const behaviors = node.behaviors.filter(
          (behavior) => behavior.trigger.event !== eventName,
        )

        if (target) {
          behaviors.push({
            id: behaviorId,
            trigger: {
              kind: 'event',
              event: eventName,
            },
            effect: {
              kind: 'action',
              targetNodeId: target.nodeId,
              action: target.action,
            },
          })
        }

        return {
          ...node,
          behaviors,
        }
      }),
    }))

    setMessage(
      target
        ? `已配置 ${eventName} → ${target.action}`
        : `已取消 ${eventName} 的行为`,
    )
  }

  function updatePrimaryTransformField(
    field: keyof NodeTransform,
    value: number,
  ) {
    if (!designEditingEnabled || !primaryNode || !Number.isFinite(value)) {
      return
    }

    const transform = primaryNode.transform
    const aspectRatio = transform.width / transform.height
    let nextTransform: NodeTransform = {
      ...transform,
      [field]: value,
    }

    if (field === 'width') {
      const width = Math.max(1, value)
      nextTransform = {
        ...nextTransform,
        width,
        height: width / aspectRatio,
      }
    }

    if (field === 'height') {
      const height = Math.max(1, value)
      nextTransform = {
        ...nextTransform,
        width: height * aspectRatio,
        height,
      }
    }

    updateNodeTransform(primaryNode.id, nextTransform)
  }

  function applyAlignment(alignMode: AlignMode) {
    if (!designEditingEnabled) return

    const updates = alignNodes(scene, selectedNodeIds, alignMode)
    updateNodeTransforms(updates)

    if (Object.keys(updates).length > 0) {
      setMessage('已完成节点对齐')
    }
  }

  function applyDistribution(distributionMode: DistributeMode) {
    if (!designEditingEnabled) return

    const updates = distributeNodes(scene, selectedNodeIds, distributionMode)
    updateNodeTransforms(updates)

    if (Object.keys(updates).length > 0) {
      setMessage(
        distributionMode === 'horizontal'
          ? '已水平等距分布'
          : '已垂直等距分布',
      )
    }
  }

  function changeSceneSize(presetId: string) {
    if (!designEditingEnabled) return

    const preset = SCENE_SIZE_PRESETS.find((item) => item.id === presetId)

    if (!preset) {
      return
    }

    const resized = resizeSceneToPreset(scene, preset)

    if (!resized) {
      setMessage('当前组件超出目标尺寸，无法缩小画板')
      return
    }

    commit(resized)
    setMessage(`画板已切换为 ${preset.width} × ${preset.height}`)
  }

  async function saveScene() {
    const outcome = await saveState.save()
    if (outcome.ok) {
      setMessage(
        outcome.currentAtCompletion
          ? '场景已保存'
          : '已保存当前快照，仍有未保存修改',
      )
    } else {
      setMessage(outcome.error.message || '场景保存失败')
    }
  }

  function exportScene() {
    const blob = new Blob([JSON.stringify(scene, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${scene.name}.scene.json`
    anchor.click()
    URL.revokeObjectURL(url)
    setMessage('场景 JSON 已导出')
  }

  async function importScene(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''

    if (!designEditingEnabled || !file) {
      return
    }

    try {
      const importedScene = parseSceneDocument(await file.text())
      resetHistory({
        scene: importedScene,
        selectedNodeIds: getInitialSelectedIds(importedScene),
        selectedConnectionId: null,
      })
      setMode('editor')
      setMessage(`已导入 ${file.name}`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '场景导入失败')
    }
  }

  const commonVisible =
    selectedNodes.length > 0 && selectedNodes.every((node) => node.visible)
  const commonLocked =
    selectedNodes.length > 0 && selectedNodes.every((node) => node.locked)
  const sceneSizePresetId = getSceneSizePresetId(scene) ?? ''
  const sceneSizeTriggerLabel = sceneSizePresetId === 'uhd'
    ? '4K'
    : sceneSizePresetId
      ? sceneSizePresetId.toUpperCase()
      : '自定义'
  const sceneSizeOptions = [
    ...(!sceneSizePresetId
      ? [{ value: '', label: `自定义 · ${scene.width} × ${scene.height}` }]
      : []),
    ...SCENE_SIZE_PRESETS.map((preset) => ({ value: preset.id, label: preset.label })),
  ]
  const hierarchyMode = canUngroup ? 'ungroup' : 'group'
  const hierarchyTitle = hierarchyMode === 'ungroup'
    ? '拆分组合'
    : '组合选中对象'
  const hierarchyEnabled = canUngroup || canGroup

  const documentCommands: StudioMenuCommand[] = [
    {
      id: 'import',
      label: '导入场景结构（高级）',
      disabled: !designEditingEnabled,
      onSelect: () => importInputRef.current?.click(),
    },
    { id: 'export', label: '导出场景结构（高级）', onSelect: exportScene },
  ]

  return (
    <>
      <StudioShell
        className="scada-studio-shell"
        documentTitle={scene.name}
        documentType="组态"
        dirty={saveState.dirty}
        documentCommands={documentCommands}
        workspaceNavigationLabel="返回 SCADA 作品工作台"
        onNavigateWorkspace={onNavigateWorkspace}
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
              disabled={saveState.saving || (!saveState.dirty && saveState.status !== 'error')}
              onClick={() => void saveScene()}
            >
              {saveState.saving ? '保存中…' : '保存'}
            </Button>
          </>
        )}
        mainToolbar={(
          <ScadaEditorToolbar
            designEditingEnabled={designEditingEnabled}
            selectedNodesCount={selectedNodes.length}
            hasSelection={hasSelection}
            hierarchyMode={hierarchyMode}
            hierarchyTitle={hierarchyTitle}
            hierarchyEnabled={hierarchyEnabled}
            canUndo={canUndo}
            canRedo={canRedo}
            snapSettings={snapSettings}
            gridVisible={gridVisible}
            sceneSizePresetId={sceneSizePresetId}
            sceneSizeTriggerLabel={sceneSizeTriggerLabel}
            sceneSizeOptions={sceneSizeOptions}
            importInputRef={importInputRef}
            onDuplicate={duplicateSelectedNodes}
            onDelete={deleteSelection}
            onToggleHierarchy={hierarchyMode === 'ungroup' ? ungroupSelectedNode : groupSelectedNodes}
            onUndo={undo}
            onRedo={redo}
            onAlign={applyAlignment}
            onDistribute={applyDistribution}
            onToggleSnap={() =>
              setSnapSettings((current) => ({
                ...current,
                gridEnabled: !current.gridEnabled,
              }))
            }
            onToggleGrid={() => setGridVisible((current) => !current)}
            onGridSizeChange={(gridSize) =>
              setSnapSettings((current) => ({ ...current, gridSize }))
            }
            onSceneSizeChange={changeSceneSize}
            onImportScene={(event) => void importScene(event)}
          />
        )}
        modeControl={(
          <SegmentedControl
            value={mode}
            items={MODE_ITEMS}
            onValueChange={setMode}
            ariaLabel="工作模式"
            className="mode-switch"
          />
        )}
        leftPanel={(
        <aside className="component-panel">
          <Tabs
            value={leftDockTab}
            items={LEFT_DOCK_TABS}
            onValueChange={setLeftDockTab}
            ariaLabel="左侧工作区"
            className="dock-tabs scada-navigation-tabs"
          />

          {leftDockTab === 'components' && (
            <ScenePalette readOnly={!designEditingEnabled} onAdd={addComponent} />
          )}
          {leftDockTab === 'layers' && (
            <SceneNavigator
              nodes={scene.nodes}
              selectedNodeIds={selectedNodeIds}
              readOnly={!designEditingEnabled}
              onSelectionChange={selectNodes}
              onNodeStateChange={(id, patch) => {
                if (!designEditingEnabled) return
                commit((current) => ({
                  ...current,
                  nodes: current.nodes.map((node) => node.id === id ? { ...node, ...patch } : node),
                }))
              }}
            />
          )}
        </aside>
        )}
        center={(
        <section className="canvas-area" aria-label="SCADA 编辑画布">
          {message && (
            <div className="canvas-toast" role="status" aria-live="polite">
              {message}
            </div>
          )}

          <SceneRenderer
            scene={scene}
            mode={mode}
            selectedNodeIds={selectedNodeIds}
            selectedConnectionId={selectedConnectionId}
            snapSettings={snapSettings}
            gridVisible={gridVisible}
            onSelectionChange={selectNodes}
            onConnectionSelectionChange={selectConnection}
            onCreateConnection={createConnection}
            onReconnectConnection={reconnectConnection}
            onTransformNodes={updateNodeTransforms}
          />
        </section>
        )}
        rightPanel={(
          <ScadaInspectorPanel
            scene={scene}
            mode={mode}
            designEditingEnabled={designEditingEnabled}
            inspectorTab={inspectorTab}
            onInspectorTabChange={setInspectorTab}
            selectedConnection={selectedConnection}
            selectedNodes={selectedNodes}
            primaryNode={primaryNode}
            primaryComponentDefinition={primaryComponentRegistration?.definition ?? null}
            commonVisible={commonVisible}
            commonLocked={commonLocked}
            onUpdateConnection={updateConnection}
            onUpdateNode={updateNode}
            onCommitScene={commitScene}
            onUpdateSelectedBaseProperty={updateSelectedBaseProperty}
            onUpdatePrimaryComponentAttribute={updatePrimaryComponentAttribute}
            onUpdatePrimaryComponentProperty={updatePrimaryComponentProperty}
            onUpdatePrimaryComponentBinding={updatePrimaryComponentBinding}
            onUpdatePrimaryTransformField={updatePrimaryTransformField}
            onInvokePrimaryAction={invokePrimaryAction}
            onUpdatePrimaryEventActionBehavior={updatePrimaryEventActionBehavior}
          />
        )}
        status={(
          <>
            <span className="studio-status-cluster studio-status-mode">
              <strong>{mode === 'preview' ? '预览' : '设计'}</strong>
              <span>{selectedConnection ? selectedConnection.name : selectedNodes.length > 1 ? `已选 ${selectedNodes.length} 个对象` : primaryNode?.name ?? '未选择对象'}</span>
            </span>
            <span className="studio-status-cluster">
              <code>{scene.width} × {scene.height}</code>
              <span>{scene.nodes.length} 个组件 · {scene.connections.length} 条连线</span>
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
