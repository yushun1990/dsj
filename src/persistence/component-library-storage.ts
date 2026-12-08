import { builtInComponentRegistrations } from '../component-system/builtins'
import { createEmptyCompositeVisual, createNativeVisual } from '../component-system/visual'
import { browserPersistence, ensureBrowserPersistenceReady } from './browser-persistence'
import { sampleStorageTankEntry } from './sample-tank'
import {
  COMPONENT_PACKAGE_VERSION,
  cloneComponentDefinition,
  cloneComponentLibraryEntry,
  parseComponentLibraryDocumentWithDiagnostics,
  serializeComponentLibraryDocument,
  type ComponentLibraryEntry,
} from '../packages/component-document'
import {
  planComponentPackageImport,
  type ComponentPackageImportPlan,
} from '../packages/component-package-transfer'
import {
  distributableComponentPackageToLibraryEntry,
  type DistributableComponentPackage,
} from '../packages/distributable-component-package'
import {
  cloneInstalledRemoteComponent,
  loadInstalledRemoteComponents,
  persistRemoteComponentInstallation,
  removeRemoteComponentInstallation,
  selectInstalledRemoteActivationEntries,
  type InstalledRemoteComponent,
} from '../packages/remote-component-installation'
import type { RemoteComponentInstallCandidate } from '../packages/remote-component-repository'
import {
  replaceStudioUserComponentPackages,
  type UserComponentActivationDiagnostic,
  type UserComponentActivationResult,
} from '../packages/runtime-activation'

export {
  COMPONENT_PACKAGE_VERSION,
  type ComponentLibraryEntry,
  type ComponentStatus,
} from '../packages/component-document'
export type { InstalledRemoteComponent } from '../packages/remote-component-installation'
export type { ComponentPackageImportPlan } from '../packages/component-package-transfer'

const BUILT_IN_UPDATED_AT = '2026-08-09T00:00:00.000Z'
const DISMISSED_SAMPLE_COMPONENTS_META_KEY = 'dismissed-sample-components'
const customCache = new Map<string, ComponentLibraryEntry>()
const installedRemoteCache = new Map<string, InstalledRemoteComponent>()
let invalidInstalledRemoteRecordIds: readonly string[] = []
let customCacheReady = false
let activationResult: UserComponentActivationResult = {
  activeTypes: [],
  diagnostics: [],
}

function getBuiltInComponentId(type: string) {
  return `builtin-${type.replace(/[^a-zA-Z0-9_-]+/g, '-')}`
}

const BUILT_IN_COMPONENTS: ComponentLibraryEntry[] =
  builtInComponentRegistrations.map(({ definition }) => ({
    version: COMPONENT_PACKAGE_VERSION,
    id: getBuiltInComponentId(definition.type),
    definition: cloneComponentDefinition(definition),
    visual: createNativeVisual(),
    status: 'ready',
    implementationDraft: `// Built-in runtime registration: ${definition.type}`,
    updatedAt: BUILT_IN_UPDATED_AT,
    builtIn: true,
  }))

function createComponentId() {
  const suffix = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`
  return `component-${suffix}`
}

function sortComponents(entries: ComponentLibraryEntry[]) {
  return entries.sort((left, right) =>
    left.builtIn === right.builtIn
      ? right.updatedAt.localeCompare(left.updatedAt)
      : left.builtIn
        ? -1
        : 1,
  )
}

function refreshRuntimeActivation() {
  const localEntries = [...customCache.values()]
  const resolution = selectInstalledRemoteActivationEntries(
    localEntries,
    [...installedRemoteCache.values()],
  )
  const result = replaceStudioUserComponentPackages([
    ...localEntries,
    ...resolution.entries,
  ])

  const installationDiagnostics: UserComponentActivationDiagnostic[] = [
    ...invalidInstalledRemoteRecordIds.map((recordId) => ({
      packageId: recordId,
      componentType: recordId,
      kind: 'invalid-registration' as const,
      message: `Installed remote component cache record is invalid: ${recordId}`,
    })),
    ...resolution.conflicts.map((conflict) => ({
      ...conflict,
      kind: 'type-collision' as const,
    })),
  ]

  activationResult = {
    activeTypes: result.activeTypes,
    diagnostics: [...installationDiagnostics, ...result.diagnostics],
  }
  return activationResult
}

export async function prepareComponentLibrary() {
  await ensureBrowserPersistenceReady()
  const [records, installedResult, dismissedMeta] = await Promise.all([
    browserPersistence.components.list(),
    loadInstalledRemoteComponents(browserPersistence.installedRemoteComponents),
    browserPersistence.getMeta(DISMISSED_SAMPLE_COMPONENTS_META_KEY),
  ])
  customCache.clear()
  installedRemoteCache.clear()

  for (const record of records) {
    const parsed = parseComponentLibraryDocumentWithDiagnostics(record.document)
    if (!parsed) continue

    customCache.set(parsed.entry.id, parsed.entry)
    for (const diagnostic of parsed.diagnostics) {
      console.warn(
        `[Component migration:${diagnostic.code}] ${parsed.entry.id}: ${diagnostic.message}`,
      )
    }
  }
  for (const installed of installedResult.installed) {
    installedRemoteCache.set(
      installed.source.componentType,
      cloneInstalledRemoteComponent(installed),
    )
  }
  invalidInstalledRemoteRecordIds = installedResult.invalidRecordIds

  const dismissedSamples = new Set(
    Array.isArray(dismissedMeta)
      ? dismissedMeta.filter((item): item is string => typeof item === 'string')
      : [],
  )

  if (
    !customCache.has(sampleStorageTankEntry.id) &&
    !dismissedSamples.has(sampleStorageTankEntry.id)
  ) {
    customCache.set(
      sampleStorageTankEntry.id,
      cloneComponentLibraryEntry(sampleStorageTankEntry),
    )
  }

  customCacheReady = true
  refreshRuntimeActivation()
}

export async function prepareComponentRuntimeRegistry() {
  await prepareComponentLibrary()
  return activationResult
}

export function getComponentRuntimeActivationResult() {
  return activationResult
}

export async function prepareComponentDefinition(componentId: string) {
  if (BUILT_IN_COMPONENTS.some((component) => component.id === componentId)) {
    return
  }
  if (!customCacheReady) await prepareComponentLibrary()
}

export async function listComponentDefinitions() {
  await prepareComponentLibrary()
  return sortComponents([
    ...BUILT_IN_COMPONENTS.map(cloneComponentLibraryEntry),
    ...[...customCache.values()].map(cloneComponentLibraryEntry),
  ])
}

/** Installed remote artifacts are deliberately listed separately from editable authoring documents. */
export async function listInstalledRemoteComponents() {
  await prepareComponentLibrary()
  return [...installedRemoteCache.values()]
    .sort((left, right) =>
      left.source.componentType.localeCompare(right.source.componentType),
    )
    .map(cloneInstalledRemoteComponent)
}

/** Synchronous read after ComponentEditorLoader has completed hydration. */
export function getComponentDefinition(componentId: string) {
  const builtIn = BUILT_IN_COMPONENTS.find((component) => component.id === componentId)
  if (builtIn) return cloneComponentLibraryEntry(builtIn)

  const entry = customCache.get(componentId)
  return entry ? cloneComponentLibraryEntry(entry) : null
}

export function createComponentDraft(): ComponentLibraryEntry {
  const suffix = Date.now().toString(36)

  return {
    version: COMPONENT_PACKAGE_VERSION,
    id: createComponentId(),
    definition: {
      type: `custom.component.${suffix}`,
      title: '新组件',
      category: '自定义',
      description: '',
      size: {
        defaultWidth: 96,
        defaultHeight: 72,
        minWidth: 32,
        minHeight: 24,
      },
      attributes: {},
      properties: {},
      actions: {},
      events: {},
      anchors: [],
    },
    visual: createEmptyCompositeVisual(),
    status: 'draft',
    implementationDraft: `// M6.1 只保存实现草稿，不执行用户代码。\n// 后续 Controlled Script Runtime 会提供受控 API。\n`,
    updatedAt: new Date().toISOString(),
    builtIn: false,
  }
}

function prepareSavedComponent(component: ComponentLibraryEntry) {
  if (component.builtIn) {
    throw new Error('内置组件当前不允许覆盖保存')
  }

  const installed = installedRemoteCache.get(component.definition.type)
  if (installed) {
    throw new Error(
      `组件类型已由远程安装占用：${component.definition.type} @ revision ${installed.source.revision}`,
    )
  }

  const duplicate = [
    ...BUILT_IN_COMPONENTS,
    ...customCache.values(),
  ].find(
    (item) =>
      item.id !== component.id &&
      item.definition.type === component.definition.type,
  )

  if (duplicate) {
    throw new Error(`组件类型已存在：${component.definition.type}`)
  }

  const next: ComponentLibraryEntry = {
    ...cloneComponentLibraryEntry(component),
    version: COMPONENT_PACKAGE_VERSION,
    updatedAt: new Date().toISOString(),
    builtIn: false,
  }
  // Validate before the optimistic cache is changed.
  serializeComponentLibraryDocument(next)
  return next
}

async function persistPreparedComponent(next: ComponentLibraryEntry) {
  await ensureBrowserPersistenceReady()
  const document = serializeComponentLibraryDocument(next)
  await browserPersistence.components.put({
    id: next.id,
    document,
    updatedAt: next.updatedAt,
  })
  customCache.set(next.id, cloneComponentLibraryEntry(next))
  customCacheReady = true
  refreshRuntimeActivation()
  return cloneComponentLibraryEntry(next)
}

export async function saveComponentDefinitionAsync(
  component: ComponentLibraryEntry,
) {
  if (!customCacheReady) await prepareComponentLibrary()
  const next = prepareSavedComponent(component)
  return persistPreparedComponent(next)
}

export async function duplicateComponentDefinition(componentId: string) {
  if (!customCacheReady) await prepareComponentLibrary()
  const source = customCache.get(componentId)
  if (!source) {
    if (BUILT_IN_COMPONENTS.some((item) => item.id === componentId)) {
      throw new Error('内置组件当前不支持直接复制为自定义组件')
    }
    throw new Error(`组件不存在：${componentId}`)
  }

  const occupiedTypes = new Set<string>([
    ...BUILT_IN_COMPONENTS.map((item) => item.definition.type),
    ...[...customCache.values()].map((item) => item.definition.type),
    ...installedRemoteCache.keys(),
  ])
  const baseType = source.definition.type.replace(/\.copy\d*$/, '')
  let nextType = `${baseType}.copy`
  let suffix = 2
  while (occupiedTypes.has(nextType)) {
    nextType = `${baseType}.copy${suffix}`
    suffix += 1
  }

  const occupiedTitles = new Set<string>(
    [...customCache.values()].map((item) => item.definition.title),
  )
  let nextTitle = `${source.definition.title} (副本)`
  let titleCounter = 2
  while (occupiedTitles.has(nextTitle)) {
    nextTitle = `${source.definition.title} (副本 ${titleCounter})`
    titleCounter += 1
  }

  const cloned = cloneComponentLibraryEntry(source)
  const duplicated: ComponentLibraryEntry = {
    ...cloned,
    id: createComponentId(),
    status: 'draft',
    builtIn: false,
    updatedAt: new Date().toISOString(),
    definition: {
      ...cloned.definition,
      type: nextType,
      title: nextTitle,
    },
  }

  const next = prepareSavedComponent(duplicated)
  return persistPreparedComponent(next)
}

export async function deleteComponentDefinition(componentId: string) {
  if (!customCacheReady) await prepareComponentLibrary()
  if (BUILT_IN_COMPONENTS.some((item) => item.id === componentId)) {
    throw new Error('内置组件不允许删除')
  }

  const existedInCache = customCache.has(componentId)
  const persisted = await browserPersistence.components.get(componentId)
  if (!existedInCache && !persisted) return false

  if (persisted) {
    await browserPersistence.components.delete(componentId)
  }
  if (componentId === sampleStorageTankEntry.id) {
    const dismissedMeta = await browserPersistence.getMeta(
      DISMISSED_SAMPLE_COMPONENTS_META_KEY,
    )
    const dismissed = new Set(
      Array.isArray(dismissedMeta)
        ? dismissedMeta.filter((item): item is string => typeof item === 'string')
        : [],
    )
    dismissed.add(componentId)
    await browserPersistence.setMeta(
      DISMISSED_SAMPLE_COMPONENTS_META_KEY,
      Array.from(dismissed),
    )
  }

  customCache.delete(componentId)
  refreshRuntimeActivation()
  return true
}

function currentPortableImportPlan(
  componentPackage: DistributableComponentPackage,
): ComponentPackageImportPlan {
  return planComponentPackageImport(componentPackage, {
    components: [
      ...BUILT_IN_COMPONENTS,
      ...customCache.values(),
    ],
    installedRemoteComponents: [...installedRemoteCache.values()],
  })
}

/**
 * Preview one portable import without writing or activating anything. UI may
 * show this result after file selection and before explicit user confirmation.
 */
export async function inspectDistributableComponentImport(
  componentPackage: DistributableComponentPackage,
) {
  if (!customCacheReady) await prepareComponentLibrary()
  return currentPortableImportPlan(componentPackage)
}

/**
 * Persist a portable artifact as a new local editable component, then refresh
 * the normal generic runtime activation controller. Current declarative
 * packages enter ready; legacy Action/Event packages enter draft for cleanup.
 *
 * All type collisions are rechecked immediately before the write. Import never
 * mutates installed-remote provenance and never overwrites an existing local or
 * built-in package.
 */
export async function importDistributableComponentPackage(
  componentPackage: DistributableComponentPackage,
) {
  if (!customCacheReady) await prepareComponentLibrary()
  const plan = currentPortableImportPlan(componentPackage)
  if (plan.kind === 'collision') {
    throw new Error(plan.message)
  }

  const entry = distributableComponentPackageToLibraryEntry(componentPackage, {
    id: createComponentId(),
    updatedAt: new Date().toISOString(),
  })
  const next = prepareSavedComponent(entry)
  return persistPreparedComponent(next)
}

export async function installRemoteComponentCandidate(
  candidate: RemoteComponentInstallCandidate,
) {
  if (!customCacheReady) await prepareComponentLibrary()
  const componentType = candidate.source.componentType

  if (
    BUILT_IN_COMPONENTS.some(
      (component) => component.definition.type === componentType,
    )
  ) {
    throw new Error(`远程组件类型与内置组件冲突：${componentType}`)
  }

  const local = [...customCache.values()].find(
    (component) => component.definition.type === componentType,
  )
  if (local) {
    throw new Error(`远程组件类型与本地可编辑组件冲突：${componentType}`)
  }

  const result = await persistRemoteComponentInstallation(
    browserPersistence.installedRemoteComponents,
    candidate,
  )
  installedRemoteCache.set(
    componentType,
    cloneInstalledRemoteComponent(result.installed),
  )
  invalidInstalledRemoteRecordIds = invalidInstalledRemoteRecordIds.filter(
    (recordId) => recordId !== componentType,
  )
  customCacheReady = true
  refreshRuntimeActivation()

  return {
    installed: cloneInstalledRemoteComponent(result.installed),
    changed: result.changed,
  }
}

export async function uninstallRemoteComponent(componentType: string) {
  if (!customCacheReady) await prepareComponentLibrary()
  const removed = await removeRemoteComponentInstallation(
    browserPersistence.installedRemoteComponents,
    componentType,
  )
  if (!removed) return false

  installedRemoteCache.delete(componentType.trim())
  invalidInstalledRemoteRecordIds = invalidInstalledRemoteRecordIds.filter(
    (recordId) => recordId !== componentType.trim(),
  )
  refreshRuntimeActivation()
  return true
}
