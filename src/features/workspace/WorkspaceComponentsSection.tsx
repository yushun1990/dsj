import { useMemo, useState, type ChangeEvent, type RefObject } from 'react'
import { MoreIcon } from '../../editor/toolbar-icons'
import type { ComponentLibraryEntry } from '../../persistence/component-library-storage'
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
  filterAndSortComponents,
  type ComponentFilterMode,
  type ComponentSortMode,
} from './workspace-format'
import { BuiltInDeviceIcon, ComponentCubeIcon } from './workspace-icons'

const COMPONENT_SORT_OPTIONS = [
  { value: 'default', label: '自定义优先' },
  { value: 'updated-desc', label: '最近更新' },
  { value: 'name-asc', label: '名称 A–Z' },
]

export type WorkspaceComponentsSectionProps = {
  components: readonly ComponentLibraryEntry[]
  loading: boolean
  componentPackageInputRef: RefObject<HTMLInputElement | null>
  onCreateComponent: () => void
  onImportComponentPackage: (event: ChangeEvent<HTMLInputElement>) => void
  onOpenComponent: (componentId: string) => void
  onExportComponent: (component: ComponentLibraryEntry) => void
  onDuplicateComponent: (component: ComponentLibraryEntry) => void
  onRequestDeleteComponent: (component: ComponentLibraryEntry) => void
}

export function WorkspaceComponentsSection({
  components,
  loading,
  componentPackageInputRef,
  onCreateComponent,
  onImportComponentPackage,
  onOpenComponent,
  onExportComponent,
  onDuplicateComponent,
  onRequestDeleteComponent,
}: WorkspaceComponentsSectionProps) {
  const [query, setQuery] = useState('')
  const [filterMode, setFilterMode] = useState<ComponentFilterMode>('all')
  const [sortMode, setSortMode] = useState<ComponentSortMode>('default')

  const counts = useMemo(() => {
    let custom = 0
    let builtin = 0
    let ready = 0
    let draft = 0
    for (const entry of components) {
      if (entry.builtIn) {
        builtin += 1
      } else {
        custom += 1
        if (entry.status === 'ready') ready += 1
        else draft += 1
      }
    }
    return { all: components.length, custom, builtin, ready, draft }
  }, [components])

  const filterItems = useMemo<Array<SegmentedControlItem<ComponentFilterMode>>>(
    () => [
      { value: 'all', label: `全部 ${counts.all}` },
      { value: 'custom', label: `自定义 ${counts.custom}` },
      { value: 'builtin', label: `内置 ${counts.builtin}` },
      { value: 'ready', label: `可用 ${counts.ready}` },
      { value: 'draft', label: `草稿 ${counts.draft}` },
    ],
    [counts],
  )

  const visibleComponents = useMemo(
    () => filterAndSortComponents(components, query, filterMode, sortMode),
    [components, filterMode, query, sortMode],
  )

  const hasActiveFilter = query.trim().length > 0 || filterMode !== 'all'

  return (
    <section className="workspace-section" aria-label="组件库列表">
      <header className="workspace-section-header">
        <div className="workspace-section-heading">
          <span className="workspace-eyebrow">COMPONENT LIBRARY</span>
          <h1>组件库开发</h1>
          <p>
            维护可复用组件的公开契约与私有实现；自定义组件标记“可用”后可激活至 SCADA 组件面板并导出组件包（.scada-component.json）。
          </p>
        </div>
        <div className="workspace-header-actions">
          <Button
            variant="secondary"
            disabled={loading}
            onClick={() => componentPackageInputRef.current?.click()}
          >
            导入组件
          </Button>
          <Button variant="primary" disabled={loading} onClick={onCreateComponent}>
            + 新建组件
          </Button>
          <Input
            ref={componentPackageInputRef}
            className="hidden-input"
            type="file"
            accept="application/json,.json,.scada-component.json"
            aria-label="选择组件包文件"
            onChange={onImportComponentPackage}
          />
        </div>
      </header>

      <div className="workspace-toolbar" aria-label="组件筛选与排序">
        <div className="workspace-toolbar-left">
          <div className="workspace-toolbar-search">
            <SearchInput
              value={query}
              onValueChange={setQuery}
              placeholder="搜索组件名称、类型标识或分类…"
              aria-label="搜索组件"
            />
          </div>
          <SegmentedControl
            value={filterMode}
            items={filterItems}
            onValueChange={setFilterMode}
            ariaLabel="按来源和状态筛选组件"
            className="workspace-filter-segments"
          />
        </div>

        <div className="workspace-toolbar-right">
          <span className="workspace-toolbar-count">
            显示 {visibleComponents.length} / {components.length}
          </span>
          <div className="workspace-sort-control">
            <Select
              ariaLabel="组件排序"
              value={sortMode}
              options={COMPONENT_SORT_OPTIONS}
              onValueChange={(value) => setSortMode(value as ComponentSortMode)}
            />
          </div>
        </div>
      </div>

      {!loading && visibleComponents.length === 0 ? (
        <div className="workspace-empty-state">
          <span className="workspace-empty-icon" aria-hidden="true">
            <ComponentCubeIcon />
          </span>
          <strong>{hasActiveFilter ? '未找到匹配的组件' : '暂无组件'}</strong>
          <p>
            {hasActiveFilter
              ? '请调整筛选条件或清空搜索关键词。'
              : '点击“新建组件”从画布创建自定义组件，或导入已导出的组件包。'}
          </p>
          <div className="workspace-empty-actions">
            {hasActiveFilter ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setQuery('')
                  setFilterMode('all')
                }}
              >
                清除筛选
              </Button>
            ) : (
              <Button variant="primary" onClick={onCreateComponent}>
                + 新建组件
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div
          className="component-table"
          role="table"
          aria-label="组件列表"
          aria-busy={loading}
        >
          <div className="component-table-row component-table-head" role="row">
            <span>组件</span>
            <span>类型标识</span>
            <span>分类</span>
            <span>状态</span>
            <span>操作</span>
          </div>
          {visibleComponents.map((component) => {
            const { definition } = component
            const canExport = !component.builtIn && component.status === 'ready'
            const badgeClass = component.builtIn
              ? 'builtin'
              : component.status === 'ready'
                ? 'ready'
                : 'draft'
            const iconClass = component.builtIn
              ? ''
              : component.status === 'ready'
                ? 'is-custom'
                : 'is-draft'

            return (
              <div className="component-table-row" role="row" key={component.id}>
                <div className="component-name-cell">
                  <span className={`workspace-doc-icon ${iconClass}`} aria-hidden="true">
                    {component.builtIn ? <BuiltInDeviceIcon /> : <ComponentCubeIcon />}
                  </span>
                  <div className="component-name-copy">
                    <Pressable
                      className="workspace-row-title-link"
                      onClick={() => onOpenComponent(component.id)}
                    >
                      <span title={definition.description || definition.title}>
                        {definition.title}
                      </span>
                    </Pressable>
                    <small>
                      {definition.size.defaultWidth} × {definition.size.defaultHeight}
                    </small>
                  </div>
                </div>

                <div>
                  <code className="component-type-code" title={definition.type}>
                    {definition.type}
                  </code>
                </div>

                <span>{definition.category}</span>

                <span>
                  <span className={`workspace-badge ${badgeClass}`}>
                    {component.builtIn
                      ? '内置'
                      : component.status === 'ready'
                        ? '可用'
                        : '草稿'}
                  </span>
                </span>

                <div className="component-row-actions">
                  {canExport && (
                    <Button
                      variant="ghost"
                      size="small"
                      aria-label={`导出组件 ${definition.title}`}
                      onClick={() => onExportComponent(component)}
                    >
                      导出
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="small"
                    onClick={() => onOpenComponent(component.id)}
                  >
                    {component.builtIn ? '查看' : '编辑'}
                  </Button>
                  {!component.builtIn && (
                    <MenuRoot>
                      <MenuTrigger
                        className="workspace-more-trigger"
                        aria-label={`更多操作 ${definition.title}`}
                        title="更多操作"
                      >
                        <MoreIcon />
                      </MenuTrigger>
                      <MenuPopup align="end">
                        <MenuItem onClick={() => onDuplicateComponent(component)}>
                          复制为草稿
                        </MenuItem>
                        <MenuSeparator />
                        <MenuItem
                          destructive
                          onClick={() => onRequestDeleteComponent(component)}
                        >
                          删除组件
                        </MenuItem>
                      </MenuPopup>
                    </MenuRoot>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
