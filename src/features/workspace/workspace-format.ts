import type { ComponentLibraryEntry } from '../../persistence/component-library-storage'
import type { ScadaWorkSummary } from '../../persistence/scada-works-storage'

export type WorksSortMode = 'updated-desc' | 'name-asc' | 'nodes-desc'
export type WorksViewMode = 'table' | 'cards'

export type ComponentFilterMode = 'all' | 'custom' | 'builtin' | 'ready' | 'draft'
export type ComponentSortMode = 'default' | 'updated-desc' | 'name-asc'

export function formatWorkspaceDate(value: string) {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return '未知时间'
  }

  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function filterAndSortWorks(
  works: readonly ScadaWorkSummary[],
  query: string,
  sortMode: WorksSortMode,
): ScadaWorkSummary[] {
  const normalized = query.trim().toLowerCase()
  const filtered = normalized
    ? works.filter(
        (work) =>
          work.name.toLowerCase().includes(normalized) ||
          `${work.width}x${work.height}`.includes(normalized) ||
          `${work.width} × ${work.height}`.includes(normalized),
      )
    : Array.from(works)

  return filtered.sort((left, right) => {
    if (sortMode === 'name-asc') {
      return left.name.localeCompare(right.name, 'zh-CN')
    }
    if (sortMode === 'nodes-desc') {
      return (
        right.nodeCount - left.nodeCount ||
        right.updatedAt.localeCompare(left.updatedAt)
      )
    }
    return right.updatedAt.localeCompare(left.updatedAt)
  })
}

export function filterAndSortComponents(
  components: readonly ComponentLibraryEntry[],
  query: string,
  filterMode: ComponentFilterMode,
  sortMode: ComponentSortMode,
): ComponentLibraryEntry[] {
  const normalized = query.trim().toLowerCase()

  const filtered = components.filter((entry) => {
    if (filterMode === 'custom' && entry.builtIn) return false
    if (filterMode === 'builtin' && !entry.builtIn) return false
    if (filterMode === 'ready' && (entry.builtIn || entry.status !== 'ready')) return false
    if (filterMode === 'draft' && (entry.builtIn || entry.status !== 'draft')) return false

    if (!normalized) return true
    const { definition } = entry
    return (
      definition.title.toLowerCase().includes(normalized) ||
      definition.type.toLowerCase().includes(normalized) ||
      definition.category.toLowerCase().includes(normalized) ||
      (definition.description ?? '').toLowerCase().includes(normalized)
    )
  })

  return filtered.sort((left, right) => {
    if (sortMode === 'name-asc') {
      return left.definition.title.localeCompare(right.definition.title, 'zh-CN')
    }
    if (sortMode === 'updated-desc') {
      return right.updatedAt.localeCompare(left.updatedAt)
    }
    // Default: user-authored custom components first (most recently updated),
    // followed by read-only built-in components.
    if (left.builtIn !== right.builtIn) {
      return left.builtIn ? 1 : -1
    }
    return right.updatedAt.localeCompare(left.updatedAt)
  })
}

export function describeMigrationStatus(status: unknown): string {
  switch (status) {
    case 'migrated':
      return '已从旧 localStorage 迁移'
    case 'no-legacy-data':
      return '无历史迁移数据'
    case 'skipped-existing-indexeddb-data':
      return '正常使用 IndexedDB'
    case 'reset':
      return '已重置为干净状态'
    default:
      return '正常'
  }
}
