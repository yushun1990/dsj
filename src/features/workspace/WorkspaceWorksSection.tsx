import { useMemo, useState, type ChangeEvent, type RefObject } from 'react'
import { MoreIcon } from '../../editor/toolbar-icons'
import type { ScadaWorkSummary } from '../../persistence/scada-works-storage'
import {
  Button,
  Input,
  MenuItem,
  MenuPopup,
  MenuRoot,
  MenuSeparator,
  MenuTrigger,
  Pressable,
  SearchInput,
  SegmentedControl,
  Select,
  type SegmentedControlItem,
} from '../../ui'
import {
  filterAndSortWorks,
  formatWorkspaceDate,
  type WorksSortMode,
  type WorksViewMode,
} from './workspace-format'
import {
  CardViewIcon,
  SceneSchematicIcon,
  SearchIcon,
  TableViewIcon,
} from './workspace-icons'

const WORKS_VIEW_STORAGE_KEY = 'scada.workspace.worksView'

const WORKS_SORT_OPTIONS = [
  { value: 'updated-desc', label: '最近更新' },
  { value: 'name-asc', label: '名称 A–Z' },
  { value: 'nodes-desc', label: '组件数最多' },
]

const WORKS_VIEW_ITEMS: Array<SegmentedControlItem<WorksViewMode>> = [
  { value: 'table', label: '表格视图', icon: <TableViewIcon /> },
  { value: 'cards', label: '卡片视图', icon: <CardViewIcon /> },
]

function loadSavedWorksView(): WorksViewMode {
  try {
    const saved = window.localStorage.getItem(WORKS_VIEW_STORAGE_KEY)
    if (saved === 'cards' || saved === 'table') return saved
  } catch {
    // Ignore restricted storage contexts.
  }
  return 'table'
}

export type WorkspaceWorksSectionProps = {
  works: readonly ScadaWorkSummary[]
  loading: boolean
  workPackageInputRef: RefObject<HTMLInputElement | null>
  onCreateWork: () => void
  onImportWorkPackage: (event: ChangeEvent<HTMLInputElement>) => void
  onOpenWork: (workId: string) => void
  onExportWork: (work: ScadaWorkSummary) => void
  onDuplicateWork: (work: ScadaWorkSummary) => void
  onRequestDeleteWork: (work: ScadaWorkSummary) => void
}

export function WorkspaceWorksSection({
  works,
  loading,
  workPackageInputRef,
  onCreateWork,
  onImportWorkPackage,
  onOpenWork,
  onExportWork,
  onDuplicateWork,
  onRequestDeleteWork,
}: WorkspaceWorksSectionProps) {
  const [query, setQuery] = useState('')
  const [sortMode, setSortMode] = useState<WorksSortMode>('updated-desc')
  const [viewMode, setViewMode] = useState<WorksViewMode>(loadSavedWorksView)

  const visibleWorks = useMemo(
    () => filterAndSortWorks(works, query, sortMode),
    [query, sortMode, works],
  )

  function handleViewModeChange(nextMode: WorksViewMode) {
    setViewMode(nextMode)
    try {
      window.localStorage.setItem(WORKS_VIEW_STORAGE_KEY, nextMode)
    } catch {
      // Ignore restricted storage contexts.
    }
  }

  function renderMoreMenu(work: ScadaWorkSummary) {
    return (
      <MenuRoot>
        <MenuTrigger
          className="workspace-more-trigger"
          aria-label={`更多操作 ${work.name}`}
          title="更多操作"
        >
          <MoreIcon />
        </MenuTrigger>
        <MenuPopup align="end">
          <MenuItem onClick={() => onDuplicateWork(work)}>复制副本</MenuItem>
          <MenuSeparator />
          <MenuItem destructive onClick={() => onRequestDeleteWork(work)}>
            删除作品
          </MenuItem>
        </MenuPopup>
      </MenuRoot>
    )
  }

  return (
    <section className="workspace-section" aria-label="SCADA 作品列表">
      <header className="workspace-section-header">
        <div className="workspace-section-heading">
          <span className="workspace-eyebrow">SCADA WORKS</span>
          <h1>SCADA 作品</h1>
          <p>
            每个作品拥有独立场景存储；导出的完整作品包（.scada-work.json）会显式携带运行所需的可移植组件依赖。
          </p>
        </div>
        <div className="workspace-header-actions">
          <Button
            variant="secondary"
            disabled={loading}
            onClick={() => workPackageInputRef.current?.click()}
          >
            导入作品
          </Button>
          <Button variant="primary" disabled={loading} onClick={onCreateWork}>
            + 新建作品
          </Button>
          <Input
            ref={workPackageInputRef}
            className="hidden-input"
            type="file"
            accept="application/json,.json,.scada-work.json"
            aria-label="选择 SCADA 作品包文件"
            onChange={onImportWorkPackage}
          />
        </div>
      </header>

      <div className="workspace-toolbar" aria-label="作品筛选与视图切换">
        <div className="workspace-toolbar-left">
          <div className="workspace-toolbar-search">
            <span className="workspace-toolbar-search-icon" aria-hidden="true">
              <SearchIcon />
            </span>
            <SearchInput
              value={query}
              onValueChange={setQuery}
              placeholder="搜索作品名称或画板规格…"
              aria-label="搜索 SCADA 作品"
            />
          </div>
          <span className="workspace-toolbar-count">
            {query.trim()
              ? `匹配 ${visibleWorks.length} / ${works.length} 个作品`
              : `共 ${works.length} 个作品`}
          </span>
        </div>

        <div className="workspace-toolbar-right">
          <div className="workspace-sort-control">
            <Select
              ariaLabel="作品排序"
              value={sortMode}
              options={WORKS_SORT_OPTIONS}
              onValueChange={(value) => setSortMode(value as WorksSortMode)}
            />
          </div>
          <SegmentedControl
            value={viewMode}
            items={WORKS_VIEW_ITEMS}
            iconOnly
            onValueChange={handleViewModeChange}
            ariaLabel="作品列表视图"
            className="workspace-view-segments"
          />
        </div>
      </div>

      {!loading && works.length === 0 ? (
        <div className="workspace-empty-state">
          <span className="workspace-empty-icon" aria-hidden="true">
            <SceneSchematicIcon />
          </span>
          <strong>暂无 SCADA 作品</strong>
          <p>
            新建一个空白组态画布开始设计，或导入已有的完整作品包（.scada-work.json）。
          </p>
          <div className="workspace-empty-actions">
            <Button
              variant="secondary"
              onClick={() => workPackageInputRef.current?.click()}
            >
              导入作品
            </Button>
            <Button variant="primary" onClick={onCreateWork}>
              + 新建作品
            </Button>
          </div>
        </div>
      ) : !loading && visibleWorks.length === 0 ? (
        <div className="workspace-empty-state">
          <strong>未找到匹配的作品</strong>
          <p>当前搜索条件“{query}”没有匹配的 SCADA 作品。</p>
          <div className="workspace-empty-actions">
            <Button variant="secondary" onClick={() => setQuery('')}>
              清除搜索
            </Button>
          </div>
        </div>
      ) : viewMode === 'table' ? (
        <div
          className="workspace-table"
          role="table"
          aria-label="SCADA 作品表格"
          aria-busy={loading}
        >
          <div className="workspace-table-row workspace-table-head" role="row">
            <span>作品名称</span>
            <span>画板规格</span>
            <span>规模</span>
            <span>更新时间</span>
            <span>操作</span>
          </div>
          {visibleWorks.map((work) => (
            <div className="workspace-table-row" role="row" key={work.id}>
              <div className="workspace-name-cell">
                <span className="workspace-doc-icon" aria-hidden="true">
                  <SceneSchematicIcon />
                </span>
                <div className="workspace-name-copy">
                  <Pressable
                    className="workspace-row-title-link"
                    onClick={() => onOpenWork(work.id)}
                  >
                    <span title={work.name}>{work.name}</span>
                  </Pressable>
                  <small>{work.id}</small>
                </div>
              </div>
              <span className="workspace-mono">{work.width} × {work.height}</span>
              <span className="workspace-mono">
                {work.nodeCount} 组件 · {work.connectionCount} 连线
              </span>
              <span className="workspace-mono">{formatWorkspaceDate(work.updatedAt)}</span>
              <div className="workspace-row-actions">
                <Button
                  variant="ghost"
                  size="small"
                  aria-label={`导出作品 ${work.name}`}
                  onClick={() => onExportWork(work)}
                >
                  导出
                </Button>
                <Button
                  variant="soft"
                  size="small"
                  onClick={() => onOpenWork(work.id)}
                >
                  编辑
                </Button>
                {renderMoreMenu(work)}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="workspace-card-grid" aria-busy={loading}>
          {visibleWorks.map((work) => (
            <article className="workspace-card" key={work.id}>
              <Pressable
                className="work-card-schematic"
                aria-label={`打开作品 ${work.name}`}
                onClick={() => onOpenWork(work.id)}
              >
                <div className="work-card-schematic-frame">
                  <SceneSchematicIcon />
                  <span className="work-card-schematic-res">
                    {work.width} × {work.height}
                  </span>
                </div>
              </Pressable>
              <div className="workspace-card-body">
                <div className="workspace-card-title-row">
                  <Pressable
                    className="workspace-row-title-link"
                    onClick={() => onOpenWork(work.id)}
                  >
                    <span title={work.name}>{work.name}</span>
                  </Pressable>
                  <span className="workspace-badge tag">SCADA</span>
                </div>
                <div className="workspace-card-meta">
                  <span>{work.nodeCount} 个组件</span>
                  <span>{work.connectionCount} 条连线</span>
                  <span>更新 {formatWorkspaceDate(work.updatedAt)}</span>
                </div>
              </div>
              <div className="workspace-card-footer">
                <div className="workspace-card-footer-actions">
                  <Button
                    variant="soft"
                    size="small"
                    onClick={() => onOpenWork(work.id)}
                  >
                    编辑
                  </Button>
                  <Button
                    variant="ghost"
                    size="small"
                    aria-label={`导出作品 ${work.name}`}
                    onClick={() => onExportWork(work)}
                  >
                    导出
                  </Button>
                </div>
                {renderMoreMenu(work)}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
