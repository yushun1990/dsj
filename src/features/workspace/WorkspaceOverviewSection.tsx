import type { ComponentLibraryEntry } from '../../persistence/component-library-storage'
import type { ScadaWorkSummary } from '../../persistence/scada-works-storage'
import { Button, Pressable } from '../../ui'
import { formatWorkspaceDate } from './workspace-format'
import {
  ArrowRightIcon,
  BuiltInDeviceIcon,
  ComponentCubeIcon,
  DatabaseIcon,
  RuntimePlayIcon,
  SceneSchematicIcon,
  WorksCanvasIcon,
} from './workspace-icons'

export type WorkspaceOverviewSectionProps = {
  works: readonly ScadaWorkSummary[]
  components: readonly ComponentLibraryEntry[]
  loading: boolean
  onNavigate: (hash: string) => void
  onCreateWork: () => void
  onOpenWork: (workId: string) => void
  onExportWork: (work: ScadaWorkSummary) => void
  onCreateComponent: () => void
  onOpenComponent: (componentId: string) => void
  onOpenStorageDialog: () => void
}

export function WorkspaceOverviewSection({
  works,
  components,
  loading,
  onNavigate,
  onCreateWork,
  onOpenWork,
  onExportWork,
  onCreateComponent,
  onOpenComponent,
  onOpenStorageDialog,
}: WorkspaceOverviewSectionProps) {
  const customComponents = components.filter((entry) => !entry.builtIn)
  const builtInCount = components.length - customComponents.length
  const readyCustomCount = customComponents.filter((entry) => entry.status === 'ready').length
  const draftCustomCount = customComponents.length - readyCustomCount
  const totalNodes = works.reduce((sum, work) => sum + work.nodeCount, 0)
  const totalConnections = works.reduce((sum, work) => sum + work.connectionCount, 0)

  const recentWorks = [...works]
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .slice(0, 5)
  const recentCustomComponents = [...customComponents]
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .slice(0, 4)

  return (
    <section className="workspace-section" aria-label="工作台概览">
      <header className="workspace-section-header">
        <div className="workspace-section-heading">
          <span className="workspace-eyebrow">SCADA STUDIO · WORKSPACE</span>
          <h1>工作台概览</h1>
          <p>
            集中管理本地 SCADA 组态作品、可复用组件库与独立运行验证入口，所有工程数据均保存在当前浏览器 IndexedDB。
          </p>
        </div>
        <div className="workspace-header-actions">
          <Button variant="secondary" disabled={loading} onClick={() => onNavigate('#/runtime')}>
            <RuntimePlayIcon />
            <span>独立运行器</span>
          </Button>
          <Button variant="secondary" disabled={loading} onClick={onCreateComponent}>
            + 新建组件
          </Button>
          <Button variant="primary" disabled={loading} onClick={onCreateWork}>
            + 新建作品
          </Button>
        </div>
      </header>

      <div className="workspace-kpi-grid" aria-busy={loading}>
        <Pressable className="workspace-kpi-card" onClick={() => onNavigate('#/works')}>
          <div className="workspace-kpi-top">
            <span>SCADA 作品</span>
            <span className="workspace-kpi-icon">
              <WorksCanvasIcon />
            </span>
          </div>
          <div className="workspace-kpi-value">{loading ? '—' : works.length}</div>
          <div className="workspace-kpi-sub">
            共 {totalNodes} 个组件实例 · {totalConnections} 条连线
          </div>
        </Pressable>

        <Pressable className="workspace-kpi-card" onClick={() => onNavigate('#/components')}>
          <div className="workspace-kpi-top">
            <span>自定义组件</span>
            <span className="workspace-kpi-icon">
              <ComponentCubeIcon />
            </span>
          </div>
          <div className="workspace-kpi-value">{loading ? '—' : customComponents.length}</div>
          <div className="workspace-kpi-sub">
            {readyCustomCount} 个可用 · {draftCustomCount} 个草稿
          </div>
        </Pressable>

        <Pressable className="workspace-kpi-card" onClick={() => onNavigate('#/components')}>
          <div className="workspace-kpi-top">
            <span>内置工业组件</span>
            <span className="workspace-kpi-icon">
              <BuiltInDeviceIcon />
            </span>
          </div>
          <div className="workspace-kpi-value">{loading ? '—' : builtInCount}</div>
          <div className="workspace-kpi-sub">只读内置基线 · 组态画布即开即用</div>
        </Pressable>

        <Pressable className="workspace-kpi-card" onClick={onOpenStorageDialog}>
          <div className="workspace-kpi-top">
            <span>本地存储</span>
            <span className="workspace-kpi-icon">
              <DatabaseIcon />
            </span>
          </div>
          <div className="workspace-kpi-value">IndexedDB</div>
          <div className="workspace-kpi-sub">点击查看存储诊断、整库备份与重置</div>
        </Pressable>
      </div>

      <div className="workspace-overview-grid">
        <div className="workspace-panel">
          <div className="workspace-panel-header">
            <h2>最近 SCADA 作品</h2>
            <Button variant="ghost" size="small" onClick={() => onNavigate('#/works')}>
              <span>查看全部</span>
              <ArrowRightIcon />
            </Button>
          </div>
          {recentWorks.length === 0 ? (
            <div className="workspace-panel-empty">
              <span>当前暂无本地 SCADA 作品。</span>
              <Button variant="primary" size="small" onClick={onCreateWork}>
                + 新建作品
              </Button>
            </div>
          ) : (
            <div className="workspace-overview-list">
              {recentWorks.map((work) => (
                <div className="workspace-overview-row" key={work.id}>
                  <div className="workspace-overview-row-main">
                    <span className="workspace-doc-icon" aria-hidden="true">
                      <SceneSchematicIcon />
                    </span>
                    <div className="workspace-overview-row-copy">
                      <Pressable
                        className="workspace-row-title-link"
                        onClick={() => onOpenWork(work.id)}
                      >
                        <span title={work.name}>{work.name}</span>
                      </Pressable>
                      <div className="workspace-overview-row-meta">
                        <code>{work.width} × {work.height}</code>
                        <span>{work.nodeCount} 组件 · {work.connectionCount} 连线</span>
                        <span className="workspace-mono">更新 {formatWorkspaceDate(work.updatedAt)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="workspace-overview-row-actions">
                    <Button
                      variant="ghost"
                      size="small"
                      aria-label={`导出作品 ${work.name}`}
                      onClick={() => onExportWork(work)}
                    >
                      导出
                    </Button>
                    <Button
                      variant="secondary"
                      size="small"
                      onClick={() => onOpenWork(work.id)}
                    >
                      编辑
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="workspace-overview-column">
          <div className="workspace-panel">
            <div className="workspace-panel-header">
              <h2>自定义组件</h2>
              <Button variant="ghost" size="small" onClick={() => onNavigate('#/components')}>
                <span>组件库</span>
                <ArrowRightIcon />
              </Button>
            </div>
            {recentCustomComponents.length === 0 ? (
              <div className="workspace-panel-empty">
                <span>还没有自定义组件，可在组件工作台创建。</span>
                <Button variant="secondary" size="small" onClick={onCreateComponent}>
                  + 新建组件
                </Button>
              </div>
            ) : (
              <div className="workspace-overview-list">
                {recentCustomComponents.map((entry) => (
                  <div className="workspace-overview-row" key={entry.id}>
                    <div className="workspace-overview-row-main">
                      <span
                        className={`workspace-doc-icon ${entry.status === 'ready' ? 'is-custom' : 'is-draft'}`}
                        aria-hidden="true"
                      >
                        <ComponentCubeIcon />
                      </span>
                      <div className="workspace-overview-row-copy">
                        <Pressable
                          className="workspace-row-title-link"
                          onClick={() => onOpenComponent(entry.id)}
                        >
                          <span title={entry.definition.title}>{entry.definition.title}</span>
                        </Pressable>
                        <div className="workspace-overview-row-meta">
                          <code>{entry.definition.type}</code>
                          <span className={`workspace-badge ${entry.status}`}>
                            {entry.status === 'ready' ? '可用' : '草稿'}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="workspace-overview-row-actions">
                      <Button
                        variant="secondary"
                        size="small"
                        onClick={() => onOpenComponent(entry.id)}
                      >
                        编辑
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="workspace-panel">
            <div className="workspace-panel-header">
              <h2>工程流转与交付</h2>
            </div>
            <div className="workspace-workflow-steps">
              <div className="workspace-workflow-step">
                <span className="workspace-workflow-index">1</span>
                <div className="workspace-workflow-copy">
                  <strong>开发与封装可复用组件</strong>
                  <p>
                    在组件库设计图形、连接点与视觉规则，标记“可用”后可导出 <code>.scada-component.json</code>。
                  </p>
                </div>
              </div>
              <div className="workspace-workflow-step">
                <span className="workspace-workflow-index">2</span>
                <div className="workspace-workflow-copy">
                  <strong>编排 SCADA 组态场景</strong>
                  <p>
                    在组态画布放置组件、建立连线与数据绑定，导出自带依赖闭包的完整作品包 <code>.scada-work.json</code>。
                  </p>
                </div>
              </div>
              <div className="workspace-workflow-step">
                <span className="workspace-workflow-index">3</span>
                <div className="workspace-workflow-copy">
                  <strong>独立运行器交付验证</strong>
                  <p>
                    打开独立运行器直接加载完整作品包，在无编辑壳、无本地数据库的干净环境下验证运行态表现。
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
