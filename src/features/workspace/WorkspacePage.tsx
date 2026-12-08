import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from 'react'
import { Button, Pressable } from '../../ui'
import {
  exportBrowserDebugSnapshot,
  importBrowserDebugSnapshot,
  resetBrowserPersistence,
} from '../../persistence/browser-persistence'
import {
  createDistributableComponentPackage,
  parseDistributableComponentPackageDocumentWithDiagnostics,
  serializeDistributableComponentPackage,
} from '../../packages/distributable-component-package'
import {
  deleteComponentDefinition,
  duplicateComponentDefinition,
  importDistributableComponentPackage,
  inspectDistributableComponentImport,
  listComponentDefinitions,
  type ComponentLibraryEntry,
} from '../../persistence/component-library-storage'
import {
  createScadaWork,
  deleteScadaWork,
  duplicateScadaWork,
  exportScadaWorkPackageDocument,
  importScadaWorkPackage,
  inspectScadaWorkPackageImportDocument,
  listScadaWorks,
  type ScadaWorkSummary,
} from '../../persistence/scada-works-storage'
import { WorkspaceComponentsSection } from './WorkspaceComponentsSection'
import { WorkspaceConfirmDialog } from './WorkspaceConfirmDialog'
import { WorkspaceOverviewSection } from './WorkspaceOverviewSection'
import { WorkspaceStorageDialog } from './WorkspaceStorageDialog'
import { WorkspaceWorksSection } from './WorkspaceWorksSection'
import {
  ComponentCubeIcon,
  DatabaseIcon,
  ExternalArrowIcon,
  OverviewGridIcon,
  RuntimePlayIcon,
  StudioBrandMarkIcon,
  WorksCanvasIcon,
} from './workspace-icons'
import './workspace.css'

export type WorkspaceModule = 'overview' | 'works' | 'components'

type WorkspacePageProps = {
  module: WorkspaceModule
}

type StatusMessage = {
  text: string
  tone: 'info' | 'error'
}

type PendingDeletion =
  | { kind: 'work'; work: ScadaWorkSummary }
  | { kind: 'component'; component: ComponentLibraryEntry }

function navigate(path: string) {
  window.location.hash = path
}

function portableComponentFileName(componentType: string) {
  const safeType =
    componentType
      .trim()
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'component'
  return `${safeType}.scada-component.json`
}

function portableWorkFileName(name: string) {
  const safeName =
    name
      .trim()
      .replace(/[^a-zA-Z0-9._\u4e00-\u9fff-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'scada-work'
  return `${safeName}.scada-work.json`
}

function downloadTextFile(contents: string, fileName: string) {
  const blob = new Blob([contents], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.click()
  URL.revokeObjectURL(url)
}

export function WorkspacePage({ module }: WorkspacePageProps) {
  const [works, setWorks] = useState<ScadaWorkSummary[]>([])
  const [components, setComponents] = useState<ComponentLibraryEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [statusMessage, setStatusMessage] = useState<StatusMessage | null>(null)
  const [storageDialogOpen, setStorageDialogOpen] = useState(false)
  const [pendingDeletion, setPendingDeletion] = useState<PendingDeletion | null>(null)
  const [deletingBusy, setDeletingBusy] = useState(false)

  const snapshotInputRef = useRef<HTMLInputElement>(null)
  const componentPackageInputRef = useRef<HTMLInputElement>(null)
  const workPackageInputRef = useRef<HTMLInputElement>(null)

  const setInfo = (text: string) => setStatusMessage({ text, tone: 'info' })
  const setError = (text: string) => setStatusMessage({ text, tone: 'error' })

  const refresh = useCallback(async (clearMessage = false) => {
    try {
      const [nextWorks, nextComponents] = await Promise.all([
        listScadaWorks(),
        listComponentDefinitions(),
      ])
      setWorks(nextWorks)
      setComponents(nextComponents)
      if (clearMessage) setStatusMessage(null)
    } catch (error) {
      setStatusMessage({
        text: error instanceof Error ? error.message : '本地数据加载失败',
        tone: 'error',
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh(false)
    const handleFocus = () => void refresh(false)
    window.addEventListener('focus', handleFocus)
    return () => window.removeEventListener('focus', handleFocus)
  }, [refresh])

  function openWork(workId: string) {
    navigate(`#/scada/${encodeURIComponent(workId)}`)
  }

  async function createWork() {
    try {
      const work = await createScadaWork()
      await refresh(true)
      openWork(work.id)
    } catch (error) {
      setError(error instanceof Error ? error.message : '创建作品失败')
    }
  }

  async function duplicateWork(work: ScadaWorkSummary) {
    try {
      const duplicated = await duplicateScadaWork(work.id)
      await refresh(false)
      setInfo(`已创建作品副本 ${duplicated.name}`)
    } catch (error) {
      setError(error instanceof Error ? error.message : '复制作品失败')
    }
  }

  async function exportWorkPackage(work: ScadaWorkSummary) {
    try {
      const exported = await exportScadaWorkPackageDocument(work.id)
      downloadTextFile(
        exported.document,
        portableWorkFileName(exported.workPackage.scene.name),
      )
      setInfo(`已导出作品 ${exported.workPackage.scene.name}`)
    } catch (error) {
      setError(error instanceof Error ? error.message : '作品导出失败')
    }
  }

  async function importWorkPackage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    try {
      const inspected = await inspectScadaWorkPackageImportDocument(await file.text())
      if (inspected.plan.kind === 'collision') {
        setError(inspected.plan.message)
        return
      }

      const importedCount = inspected.plan.dependenciesToImport.length
      const reusedCount = inspected.plan.reusedDependencies.length
      const confirmed = window.confirm(
        `确认导入作品“${inspected.plan.sceneName}”？\n\n组件依赖：${inspected.workPackage.dependencies.length} 个\n新增本地依赖：${importedCount} 个\n复用已有依赖：${reusedCount} 个\n\n确认后会一次性保存作品与缺失依赖。`,
      )
      if (!confirmed) {
        setInfo(`已取消导入 ${file.name}`)
        return
      }

      const imported = await importScadaWorkPackage(inspected.workPackage)
      await refresh(false)
      setInfo(`已导入作品 ${imported.name}`)
      openWork(imported.id)
    } catch (error) {
      setError(error instanceof Error ? error.message : '作品导入失败')
    }
  }

  function openComponent(componentId: string) {
    navigate(`#/components/${encodeURIComponent(componentId)}`)
  }

  function createComponent() {
    navigate('#/components/new')
  }

  async function duplicateComponent(component: ComponentLibraryEntry) {
    try {
      const duplicated = await duplicateComponentDefinition(component.id)
      await refresh(false)
      setInfo(`已复制组件草稿 ${duplicated.definition.title} (${duplicated.definition.type})`)
    } catch (error) {
      setError(error instanceof Error ? error.message : '复制组件失败')
    }
  }

  function exportComponentPackage(component: ComponentLibraryEntry) {
    try {
      const componentPackage = createDistributableComponentPackage(component)
      downloadTextFile(
        serializeDistributableComponentPackage(componentPackage),
        portableComponentFileName(component.definition.type),
      )
      setInfo(`已导出组件 ${component.definition.title}`)
    } catch (error) {
      setError(error instanceof Error ? error.message : '组件导出失败')
    }
  }

  async function importComponentPackage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    try {
      const parsed = parseDistributableComponentPackageDocumentWithDiagnostics(
        await file.text(),
      )
      if (!parsed) {
        throw new Error('组件包无效或版本不受支持')
      }
      const { componentPackage, diagnostics } = parsed

      const plan = await inspectDistributableComponentImport(componentPackage)
      if (plan.kind === 'collision') {
        setError(plan.message)
        return
      }

      const migrationNotice =
        diagnostics.length > 0
          ? `\n\n安全迁移：已移除 ${diagnostics.length} 个旧 Action implementation 源码（${diagnostics.map((diagnostic) => diagnostic.actionKey).join('、')}）。公开签名保留，但源码不会执行。`
          : ''
      const activationNotice =
        plan.importStatus === 'ready'
          ? '\n\n该组件符合当前声明式运行契约，导入后将进入正常激活流程。'
          : '\n\n该旧组件仍声明 Action/Event，将以草稿导入且不会激活；请在组件工作台删除不受支持的声明后再标记为可用。'
      const confirmed = window.confirm(
        `确认导入组件“${plan.title}”？\n\n类型：${plan.componentType}${migrationNotice}${activationNotice}`,
      )
      if (!confirmed) {
        setInfo(`已取消导入 ${file.name}`)
        return
      }

      const imported = await importDistributableComponentPackage(componentPackage)
      await refresh(false)
      setInfo(
        imported.status === 'ready'
          ? diagnostics.length > 0
            ? `已导入组件 ${imported.definition.title}；旧 Action 源码已安全移除`
            : `已导入组件 ${imported.definition.title}`
          : `已将 ${imported.definition.title} 作为草稿导入；清理 Action/Event 声明后才能激活`,
      )
      openComponent(imported.id)
    } catch (error) {
      setError(error instanceof Error ? error.message : '组件导入失败')
    }
  }

  async function confirmPendingDeletion() {
    if (!pendingDeletion) return
    setDeletingBusy(true)
    try {
      if (pendingDeletion.kind === 'work') {
        const deleted = await deleteScadaWork(pendingDeletion.work.id)
        await refresh(false)
        if (deleted) {
          setInfo(`已删除作品 ${pendingDeletion.work.name}`)
        }
      } else {
        const deleted = await deleteComponentDefinition(pendingDeletion.component.id)
        await refresh(false)
        if (deleted) {
          setInfo(`已删除自定义组件 ${pendingDeletion.component.definition.title}`)
        }
      }
      setPendingDeletion(null)
    } catch (error) {
      setError(error instanceof Error ? error.message : '删除失败')
    } finally {
      setDeletingBusy(false)
    }
  }

  async function exportDebugSnapshot() {
    try {
      const snapshot = await exportBrowserDebugSnapshot()
      downloadTextFile(
        JSON.stringify(snapshot, null, 2),
        `scada-debug-snapshot-${new Date().toISOString().replace(/[:.]/g, '-')}.json`,
      )
      setInfo('本地调试快照已导出')
    } catch (error) {
      setError(error instanceof Error ? error.message : '调试快照导出失败')
    }
  }

  async function importDebugSnapshot(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    try {
      await importBrowserDebugSnapshot(JSON.parse(await file.text()))
      await refresh(false)
      setInfo(`已导入调试快照 ${file.name}`)
    } catch (error) {
      setError(error instanceof Error ? error.message : '调试快照导入失败')
    }
  }

  async function resetStorage() {
    try {
      await resetBrowserPersistence()
      await refresh(false)
      setInfo('本地数据库已重置为初始状态')
    } catch (error) {
      setError(error instanceof Error ? error.message : '本地数据库重置失败')
    }
  }

  const customComponentCount = components.filter((entry) => !entry.builtIn).length

  return (
    <div className="workspace-shell">
      <aside className="workspace-sidebar">
        <Pressable
          className="workspace-brand-button"
          aria-label="返回 SCADA Studio 工作台概览"
          onClick={() => navigate('#/')}
        >
          <span className="workspace-brand-mark" aria-hidden="true">
            <StudioBrandMarkIcon width={18} height={18} />
          </span>
          <span className="workspace-brand-copy">
            <strong>SCADA Studio</strong>
            <span>工业组态工作台</span>
          </span>
        </Pressable>

        <div className="workspace-sidebar-body">
          <div className="workspace-nav-group">
            <span className="workspace-nav-group-label">工作空间</span>
            <nav className="workspace-nav" aria-label="主模块">
              <Pressable
                className={`workspace-nav-item${module === 'overview' ? ' active' : ''}`}
                aria-current={module === 'overview' ? 'page' : undefined}
                onClick={() => navigate('#/')}
              >
                <span className="workspace-nav-icon">
                  <OverviewGridIcon />
                </span>
                <span className="workspace-nav-label">工作台概览</span>
              </Pressable>

              <Pressable
                className={`workspace-nav-item${module === 'works' ? ' active' : ''}`}
                aria-current={module === 'works' ? 'page' : undefined}
                onClick={() => navigate('#/works')}
              >
                <span className="workspace-nav-icon">
                  <WorksCanvasIcon />
                </span>
                <span className="workspace-nav-label">SCADA 作品</span>
                <span className="workspace-nav-count">{works.length}</span>
              </Pressable>

              <Pressable
                className={`workspace-nav-item${module === 'components' ? ' active' : ''}`}
                aria-current={module === 'components' ? 'page' : undefined}
                onClick={() => navigate('#/components')}
              >
                <span className="workspace-nav-icon">
                  <ComponentCubeIcon />
                </span>
                <span className="workspace-nav-label">组件库开发</span>
                <span className="workspace-nav-count">{components.length}</span>
              </Pressable>
            </nav>
          </div>

          <div className="workspace-nav-group">
            <span className="workspace-nav-group-label">运行与验证</span>
            <nav className="workspace-nav" aria-label="运行工具">
              <Pressable
                className="workspace-nav-item"
                onClick={() => navigate('#/runtime')}
              >
                <span className="workspace-nav-icon">
                  <RuntimePlayIcon />
                </span>
                <span className="workspace-nav-label">独立运行器</span>
                <span className="workspace-nav-external">
                  <ExternalArrowIcon />
                </span>
              </Pressable>
            </nav>
          </div>
        </div>

        <div className="workspace-sidebar-footer">
          <Pressable
            className="workspace-storage-trigger"
            aria-label="打开本地数据管理"
            onClick={() => setStorageDialogOpen(true)}
          >
            <span className="workspace-storage-trigger-icon" aria-hidden="true">
              <DatabaseIcon />
            </span>
            <span className="workspace-storage-trigger-copy">
              <strong>本地数据管理</strong>
              <span>
                {loading
                  ? '本地存储加载中…'
                  : `${works.length} 作品 · ${customComponentCount} 自定义组件`}
              </span>
            </span>
          </Pressable>
        </div>
      </aside>

      <main className="workspace-main">
        <div className="workspace-content">
          {statusMessage && (
            <div
              className={`workspace-message${statusMessage.tone === 'error' ? ' is-error' : ''}`}
              role={statusMessage.tone === 'error' ? 'alert' : 'status'}
            >
              <span className="workspace-message-text">
                <span className="workspace-message-dot" aria-hidden="true" />
                {statusMessage.text}
              </span>
              <Button
                variant="ghost"
                size="small"
                aria-label="关闭提示"
                onClick={() => setStatusMessage(null)}
              >
                关闭
              </Button>
            </div>
          )}

          {module === 'overview' && (
            <WorkspaceOverviewSection
              works={works}
              components={components}
              loading={loading}
              onNavigate={navigate}
              onCreateWork={() => void createWork()}
              onOpenWork={openWork}
              onExportWork={(work) => void exportWorkPackage(work)}
              onCreateComponent={createComponent}
              onOpenComponent={openComponent}
              onOpenStorageDialog={() => setStorageDialogOpen(true)}
            />
          )}

          {module === 'works' && (
            <WorkspaceWorksSection
              works={works}
              loading={loading}
              workPackageInputRef={workPackageInputRef}
              onCreateWork={() => void createWork()}
              onImportWorkPackage={(event) => void importWorkPackage(event)}
              onOpenWork={openWork}
              onExportWork={(work) => void exportWorkPackage(work)}
              onDuplicateWork={(work) => void duplicateWork(work)}
              onRequestDeleteWork={(work) => setPendingDeletion({ kind: 'work', work })}
            />
          )}

          {module === 'components' && (
            <WorkspaceComponentsSection
              components={components}
              loading={loading}
              componentPackageInputRef={componentPackageInputRef}
              onCreateComponent={createComponent}
              onImportComponentPackage={(event) => void importComponentPackage(event)}
              onOpenComponent={openComponent}
              onExportComponent={exportComponentPackage}
              onDuplicateComponent={(component) => void duplicateComponent(component)}
              onRequestDeleteComponent={(component) =>
                setPendingDeletion({ kind: 'component', component })
              }
            />
          )}
        </div>
      </main>

      <WorkspaceStorageDialog
        open={storageDialogOpen}
        onOpenChange={setStorageDialogOpen}
        snapshotInputRef={snapshotInputRef}
        onExportDebugSnapshot={exportDebugSnapshot}
        onImportDebugSnapshot={importDebugSnapshot}
        onResetStorage={resetStorage}
      />

      <WorkspaceConfirmDialog
        open={pendingDeletion !== null}
        title={
          pendingDeletion?.kind === 'work'
            ? `删除作品“${pendingDeletion.work.name}”？`
            : pendingDeletion?.kind === 'component'
              ? `删除自定义组件“${pendingDeletion.component.definition.title}”？`
              : ''
        }
        description={
          pendingDeletion?.kind === 'work'
            ? '删除后会从当前浏览器本地数据库永久移除该 SCADA 作品，此操作不可撤销。如需保留请先导出完整作品包。'
            : '删除后会从本地组件库永久移除该自定义组件，且不会修改已保存的 SCADA 作品；若已有作品引用该组件类型，请先导出作品包备份。'
        }
        confirmLabel="确认删除"
        confirmVariant="danger"
        busy={deletingBusy}
        onConfirm={() => void confirmPendingDeletion()}
        onCancel={() => setPendingDeletion(null)}
      />
    </div>
  )
}
