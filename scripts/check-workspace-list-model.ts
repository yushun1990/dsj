import assert from 'node:assert/strict'
import {
  describeMigrationStatus,
  filterAndSortComponents,
  filterAndSortWorks,
} from '../src/features/workspace/workspace-format'
import type { ComponentLibraryEntry } from '../src/persistence/component-library-storage'
import type { ScadaWorkSummary } from '../src/persistence/scada-works-storage'
import { createEmptyCompositeVisual, createNativeVisual } from '../src/component-system/visual'

const works: ScadaWorkSummary[] = [
  {
    id: 'w-1',
    name: '一号泵站总览',
    width: 1920,
    height: 1080,
    nodeCount: 12,
    connectionCount: 5,
    updatedAt: '2026-12-07T08:00:00.000Z',
  },
  {
    id: 'w-2',
    name: '冷却水回路',
    width: 1280,
    height: 720,
    nodeCount: 3,
    connectionCount: 1,
    updatedAt: '2026-12-08T10:00:00.000Z',
  },
  {
    id: 'w-3',
    name: '锅炉监控',
    width: 1280,
    height: 720,
    nodeCount: 25,
    connectionCount: 14,
    updatedAt: '2026-12-06T09:00:00.000Z',
  },
]

assert.deepEqual(
  filterAndSortWorks(works, '', 'updated-desc').map((item) => item.id),
  ['w-2', 'w-1', 'w-3'],
)
assert.deepEqual(
  filterAndSortWorks(works, '', 'nodes-desc').map((item) => item.id),
  ['w-3', 'w-1', 'w-2'],
)
assert.deepEqual(
  filterAndSortWorks(works, '1920x1080', 'updated-desc').map((item) => item.id),
  ['w-1'],
)
assert.deepEqual(
  filterAndSortWorks(works, '锅炉', 'updated-desc').map((item) => item.id),
  ['w-3'],
)

function makeComponent(
  id: string,
  title: string,
  type: string,
  category: string,
  builtIn: boolean,
  status: 'draft' | 'ready',
  updatedAt: string,
): ComponentLibraryEntry {
  return {
    version: 2,
    id,
    builtIn,
    status,
    updatedAt,
    implementationDraft: '',
    visual: builtIn ? createNativeVisual() : createEmptyCompositeVisual(),
    definition: {
      type,
      title,
      category,
      description: `${title} description`,
      size: { defaultWidth: 96, defaultHeight: 72, minWidth: 32, minHeight: 24 },
      attributes: {},
      properties: {},
      actions: {},
      events: {},
      anchors: [],
    },
  }
}

const components: ComponentLibraryEntry[] = [
  makeComponent('b-1', '潜污泵', 'pump.submersible', '动力设备', true, 'ready', '2026-08-09T00:00:00.000Z'),
  makeComponent('c-1', '储罐草稿', 'custom.tank.draft', '容器设备', false, 'draft', '2026-12-08T09:00:00.000Z'),
  makeComponent('c-2', '电动阀', 'custom.valve.motor', '阀门', false, 'ready', '2026-12-08T11:00:00.000Z'),
]

// Default puts custom components first (sorted by updatedAt desc), then built-ins
assert.deepEqual(
  filterAndSortComponents(components, '', 'all', 'default').map((item) => item.id),
  ['c-2', 'c-1', 'b-1'],
)
assert.deepEqual(
  filterAndSortComponents(components, '', 'custom', 'default').map((item) => item.id),
  ['c-2', 'c-1'],
)
assert.deepEqual(
  filterAndSortComponents(components, '', 'builtin', 'default').map((item) => item.id),
  ['b-1'],
)
assert.deepEqual(
  filterAndSortComponents(components, '', 'ready', 'default').map((item) => item.id),
  ['c-2'],
)
assert.deepEqual(
  filterAndSortComponents(components, '', 'draft', 'default').map((item) => item.id),
  ['c-1'],
)
assert.deepEqual(
  filterAndSortComponents(components, 'valve.motor', 'all', 'default').map((item) => item.id),
  ['c-2'],
)
assert.equal(describeMigrationStatus('reset'), '已重置为干净状态')
assert.equal(describeMigrationStatus('skipped-existing-indexeddb-data'), '正常使用 IndexedDB')

console.log('Workspace list model checks passed: search, filtering, custom-first sorting, and migration labels behave deterministically.')
