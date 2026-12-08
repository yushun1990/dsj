import { useCallback, useEffect, useState, type ChangeEvent, type RefObject } from 'react'
import {
  getBrowserStorageDiagnostics,
  type BrowserStorageDiagnostics,
} from '../../persistence/browser-persistence'
import {
  Button,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogRoot,
  DialogTitle,
  Input,
} from '../../ui'
import { describeMigrationStatus } from './workspace-format'

export type WorkspaceStorageDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  snapshotInputRef: RefObject<HTMLInputElement | null>
  onExportDebugSnapshot: () => Promise<void>
  onImportDebugSnapshot: (event: ChangeEvent<HTMLInputElement>) => Promise<void>
  onResetStorage: () => Promise<void>
}

export function WorkspaceStorageDialog({
  open,
  onOpenChange,
  snapshotInputRef,
  onExportDebugSnapshot,
  onImportDebugSnapshot,
  onResetStorage,
}: WorkspaceStorageDialogProps) {
  const [diagnostics, setDiagnostics] = useState<BrowserStorageDiagnostics | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false)
  const [busyAction, setBusyAction] = useState(false)

  const loadDiagnostics = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await getBrowserStorageDiagnostics()
      setDiagnostics(result)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '无法读取本地存储状态')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (open) {
      setResetConfirmOpen(false)
      void loadDiagnostics()
    }
  }, [loadDiagnostics, open])

  const migrationStatus =
    diagnostics &&
    typeof diagnostics.legacyMigration === 'object' &&
    diagnostics.legacyMigration !== null &&
    'status' in diagnostics.legacyMigration
      ? (diagnostics.legacyMigration as { status?: unknown }).status
      : undefined

  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      <DialogContent className="storage-dialog-popup">
        <DialogTitle>本地数据管理</DialogTitle>
        <DialogDescription>
          SCADA Studio 采用浏览器端 IndexedDB 存储所有本地作品与自定义组件。此处提供整库状态检查、全量备份与清理功能。
        </DialogDescription>

        <div className="storage-dialog-body">
          <section className="storage-section" aria-label="本地存储状态">
            <div className="storage-section-head">
              <strong>存储诊断</strong>
              <Button
                variant="secondary"
                size="small"
                disabled={loading}
                onClick={() => void loadDiagnostics()}
              >
                {loading ? '检查中…' : '刷新诊断'}
              </Button>
            </div>
            {error ? (
              <p className="storage-section-desc" role="alert">
                {error}
              </p>
            ) : (
              <div className="storage-metrics">
                <div className="storage-metric">
                  <span>数据库版本</span>
                  <strong>{diagnostics ? `IndexedDB v${diagnostics.databaseVersion}` : '读取中…'}</strong>
                </div>
                <div className="storage-metric">
                  <span>迁移状态</span>
                  <strong>{diagnostics ? describeMigrationStatus(migrationStatus) : '读取中…'}</strong>
                </div>
                <div className="storage-metric">
                  <span>已存 SCADA 作品</span>
                  <strong>{diagnostics ? `${diagnostics.sceneCount} 个` : '—'}</strong>
                </div>
                <div className="storage-metric">
                  <span>已存自定义组件</span>
                  <strong>{diagnostics ? `${diagnostics.componentCount} 个` : '—'}</strong>
                </div>
              </div>
            )}
          </section>

          <section className="storage-section" aria-label="整库备份与恢复">
            <div className="storage-section-head">
              <strong>整库备份与恢复（调试快照）</strong>
            </div>
            <p className="storage-section-desc">
              一次性导出或恢复当前浏览器里的全部作品与自定义组件，用于整库备份或跨环境排查问题。若仅分发单个作品或组件，请使用列表中的「导出 / 导入」。
            </p>
            <div className="storage-section-actions">
              <Button
                variant="secondary"
                size="small"
                disabled={busyAction}
                onClick={() => {
                  setBusyAction(true)
                  void onExportDebugSnapshot().finally(() => setBusyAction(false))
                }}
              >
                导出调试快照
              </Button>
              <Button
                variant="secondary"
                size="small"
                disabled={busyAction}
                onClick={() => snapshotInputRef.current?.click()}
              >
                导入调试快照
              </Button>
              <Input
                ref={snapshotInputRef}
                className="hidden-input"
                type="file"
                accept="application/json,.json"
                aria-label="选择本地调试快照文件"
                onChange={(event) => {
                  setBusyAction(true)
                  void onImportDebugSnapshot(event)
                    .then(() => loadDiagnostics())
                    .finally(() => setBusyAction(false))
                }}
              />
            </div>
          </section>

          <section className="storage-section storage-section-danger" aria-label="危险操作">
            <div className="storage-section-head">
              <strong>重置本地数据</strong>
            </div>
            <p className="storage-section-desc">
              清空当前浏览器中保存的全部 SCADA 作品与自定义组件，并恢复为初始示例状态。此操作不可撤销，建议先导出调试快照。
            </p>
            <div className="storage-section-actions">
              {!resetConfirmOpen ? (
                <Button
                  variant="danger"
                  size="small"
                  disabled={busyAction}
                  onClick={() => setResetConfirmOpen(true)}
                >
                  重置本地数据
                </Button>
              ) : (
                <>
                  <Button
                    variant="danger"
                    size="small"
                    disabled={busyAction}
                    onClick={() => {
                      setBusyAction(true)
                      void onResetStorage()
                        .then(() => {
                          setResetConfirmOpen(false)
                          return loadDiagnostics()
                        })
                        .finally(() => setBusyAction(false))
                    }}
                  >
                    {busyAction ? '重置中…' : '确认清空并重置'}
                  </Button>
                  <Button
                    variant="secondary"
                    size="small"
                    disabled={busyAction}
                    onClick={() => setResetConfirmOpen(false)}
                  >
                    取消
                  </Button>
                </>
              )}
            </div>
          </section>
        </div>

        <div className="workspace-dialog-footer">
          <DialogClose className="ui-button ui-button-secondary">关闭</DialogClose>
        </div>
      </DialogContent>
    </DialogRoot>
  )
}
