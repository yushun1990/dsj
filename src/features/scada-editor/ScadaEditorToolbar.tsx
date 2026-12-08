import type { ChangeEvent, RefObject } from 'react'
import type { AlignMode, DistributeMode, SnapSettings } from '../../scene/geometry'
import {
  AlignBottomIcon,
  AlignCenterXIcon,
  AlignCenterYIcon,
  AlignLeftIcon,
  AlignRightIcon,
  AlignTopIcon,
  CopyIcon,
  DistributeHorizontalIcon,
  DistributeVerticalIcon,
  GridIcon,
  GroupIcon,
  RedoIcon,
  SnapIcon,
  TrashIcon,
  UndoIcon,
  UngroupIcon,
} from '../../editor/toolbar-icons'
import {
  Input,
  NumberInput,
  Select,
  ToolbarButton,
  ToolbarGroup,
} from '../../ui'

const ALIGN_BUTTONS: Array<{ mode: AlignMode; title: string; icon: typeof CopyIcon }> = [
  { mode: 'left', title: '左对齐', icon: AlignLeftIcon },
  { mode: 'center-x', title: '水平居中', icon: AlignCenterXIcon },
  { mode: 'right', title: '右对齐', icon: AlignRightIcon },
  { mode: 'top', title: '顶对齐', icon: AlignTopIcon },
  { mode: 'center-y', title: '垂直居中', icon: AlignCenterYIcon },
  { mode: 'bottom', title: '底对齐', icon: AlignBottomIcon },
]

export type ScadaEditorToolbarProps = {
  designEditingEnabled: boolean
  selectedNodesCount: number
  hasSelection: boolean
  hierarchyMode: 'group' | 'ungroup'
  hierarchyTitle: string
  hierarchyEnabled: boolean
  canUndo: boolean
  canRedo: boolean
  snapSettings: SnapSettings
  gridVisible: boolean
  sceneSizePresetId: string
  sceneSizeTriggerLabel: string
  sceneSizeOptions: Array<{ value: string; label: string }>
  importInputRef: RefObject<HTMLInputElement | null>
  onDuplicate: () => void
  onDelete: () => void
  onToggleHierarchy: () => void
  onUndo: () => void
  onRedo: () => void
  onAlign: (mode: AlignMode) => void
  onDistribute: (mode: DistributeMode) => void
  onToggleSnap: () => void
  onToggleGrid: () => void
  onGridSizeChange: (gridSize: number) => void
  onSceneSizeChange: (presetId: string) => void
  onImportScene: (event: ChangeEvent<HTMLInputElement>) => void
}

export function ScadaEditorToolbar({
  designEditingEnabled,
  selectedNodesCount,
  hasSelection,
  hierarchyMode,
  hierarchyTitle,
  hierarchyEnabled,
  canUndo,
  canRedo,
  snapSettings,
  gridVisible,
  sceneSizePresetId,
  sceneSizeTriggerLabel,
  sceneSizeOptions,
  importInputRef,
  onDuplicate,
  onDelete,
  onToggleHierarchy,
  onUndo,
  onRedo,
  onAlign,
  onDistribute,
  onToggleSnap,
  onToggleGrid,
  onGridSizeChange,
  onSceneSizeChange,
  onImportScene,
}: ScadaEditorToolbarProps) {
  return (
    <>
      <ToolbarGroup className="canvas-tool-group">
        <ToolbarButton
          iconOnly
          className="icon-button"
          title="复制选中对象"
          aria-label="复制选中对象"
          disabled={!designEditingEnabled || selectedNodesCount === 0}
          onClick={onDuplicate}
        >
          <CopyIcon />
        </ToolbarButton>
        <ToolbarButton
          iconOnly
          className="icon-button"
          title="删除选中对象"
          aria-label="删除选中对象"
          disabled={!designEditingEnabled || !hasSelection}
          onClick={onDelete}
        >
          <TrashIcon />
        </ToolbarButton>
        <ToolbarButton
          iconOnly
          className="icon-button"
          title={hierarchyTitle}
          aria-label={hierarchyTitle}
          disabled={!designEditingEnabled || !hierarchyEnabled}
          onClick={onToggleHierarchy}
        >
          {hierarchyMode === 'ungroup' ? <UngroupIcon /> : <GroupIcon />}
        </ToolbarButton>
        <ToolbarButton
          iconOnly
          className="icon-button"
          title="撤销 (Ctrl+Z)"
          aria-label="撤销"
          disabled={!designEditingEnabled || !canUndo}
          onClick={onUndo}
        >
          <UndoIcon />
        </ToolbarButton>
        <ToolbarButton
          iconOnly
          className="icon-button"
          title="重做 (Ctrl+Shift+Z)"
          aria-label="重做"
          disabled={!designEditingEnabled || !canRedo}
          onClick={onRedo}
        >
          <RedoIcon />
        </ToolbarButton>
      </ToolbarGroup>

      <ToolbarGroup className="canvas-tool-group scada-geometry-tool-group">
        {ALIGN_BUTTONS.map((item) => {
          const Icon = item.icon
          return (
            <ToolbarButton
              key={item.mode}
              iconOnly
              className="icon-button"
              title={item.title}
              aria-label={item.title}
              disabled={!designEditingEnabled || selectedNodesCount < 2}
              onClick={() => onAlign(item.mode)}
            >
              <Icon />
            </ToolbarButton>
          )
        })}
        <ToolbarButton
          iconOnly
          className="icon-button"
          title="水平等距分布"
          aria-label="水平等距分布"
          disabled={!designEditingEnabled || selectedNodesCount < 3}
          onClick={() => onDistribute('horizontal')}
        >
          <DistributeHorizontalIcon />
        </ToolbarButton>
        <ToolbarButton
          iconOnly
          className="icon-button"
          title="垂直等距分布"
          aria-label="垂直等距分布"
          disabled={!designEditingEnabled || selectedNodesCount < 3}
          onClick={() => onDistribute('vertical')}
        >
          <DistributeVerticalIcon />
        </ToolbarButton>
      </ToolbarGroup>

      <ToolbarGroup className="canvas-tool-group view-tool-group">
        <ToolbarButton
          iconOnly
          className={`icon-button toggle-button${snapSettings.gridEnabled ? ' active' : ''}`}
          title={snapSettings.gridEnabled ? '关闭吸附' : '开启吸附'}
          aria-label="吸附到网格"
          aria-pressed={snapSettings.gridEnabled}
          onClick={onToggleSnap}
        >
          <SnapIcon />
        </ToolbarButton>
        <div className="grid-control" title="网格显示与间距">
          <ToolbarButton
            iconOnly
            className={`icon-button toggle-button${gridVisible ? ' active' : ''}`}
            title={gridVisible ? '隐藏格线' : '显示格线'}
            aria-label="显示格线"
            aria-pressed={gridVisible}
            onClick={onToggleGrid}
          >
            <GridIcon />
          </ToolbarButton>
          {gridVisible && (
            <NumberInput
              className="grid-size-input"
              min="4"
              max="128"
              title="网格间距"
              aria-label="网格间距"
              value={snapSettings.gridSize}
              onChange={(event) => {
                const gridSize = Number(event.target.value)

                if (Number.isFinite(gridSize) && gridSize > 0) {
                  onGridSizeChange(gridSize)
                }
              }}
            />
          )}
        </div>
        <div className="scene-size-control" title="固定画板尺寸">
          <Select
            ariaLabel="画板尺寸"
            value={sceneSizePresetId}
            disabled={!designEditingEnabled}
            triggerLabel={sceneSizeTriggerLabel}
            options={sceneSizeOptions}
            onValueChange={onSceneSizeChange}
          />
        </div>
      </ToolbarGroup>
      <Input
        ref={importInputRef}
        className="hidden-input"
        type="file"
        accept="application/json,.json"
        disabled={!designEditingEnabled}
        onChange={onImportScene}
      />
    </>
  )
}
