import { assertComponentVisualAnimations } from '../component-system/animations'
import type {
  ComponentDefinition,
  LegacyComponentDefinition,
} from '../component-system/definition'
import { assertComponentDefinition } from '../component-system/validation'
import {
  migrateLegacyComponentDefinition,
  parseLegacyComponentDefinition,
} from '../component-system/versioned-component-definition'
import {
  migrateLegacyPortableActionImplementations,
  type PortableActionMigrationDiagnostic,
} from '../component-system/portable-action-migration'
import {
  assertComponentVisualDefinition,
  cloneComponentVisual,
  createEmptyCompositeVisual,
  type ComponentVisualDefinition,
} from '../component-system/visual'
import { normalizeStoredComponentVisual } from '../component-system/visualMigration'
import { assertComponentVisualRules } from '../component-system/visualRules'
import { assertPortableUserComponentActivatable } from './portable-user-component-capability'
import { isRecord } from '../shared/guards'

export const LEGACY_COMPONENT_PACKAGE_VERSION = 1 as const
export const COMPONENT_PACKAGE_VERSION = 2 as const

export type ComponentStatus = 'draft' | 'ready'

export type ComponentLibraryEntry = {
  version: typeof COMPONENT_PACKAGE_VERSION
  id: string
  definition: ComponentDefinition
  visual: ComponentVisualDefinition
  status: ComponentStatus
  implementationDraft: string
  updatedAt: string
  builtIn: boolean
}

export type ComponentLibraryDocumentParseResult = Readonly<{
  entry: ComponentLibraryEntry
  diagnostics: readonly PortableActionMigrationDiagnostic[]
}>

type LegacyVersionOneComponentLibraryEntry = {
  version: typeof LEGACY_COMPONENT_PACKAGE_VERSION
  id: string
  definition: LegacyComponentDefinition
  visual: unknown
  status: ComponentStatus
  implementationDraft: string
  updatedAt: string
  builtIn: false
}

type LegacyComponentLibraryEntry = {
  id: string
  name: string
  type: string
  category: string
  description: string
  defaultWidth: number
  defaultHeight: number
  status: ComponentStatus
  renderCode: string
  updatedAt: string
  builtIn: boolean
}

function isComponentStatus(value: unknown): value is ComponentStatus {
  return value === 'draft' || value === 'ready'
}

export function cloneComponentDefinition(
  definition: ComponentDefinition,
): ComponentDefinition {
  return {
    ...definition,
    size: { ...definition.size },
    attributes: Object.fromEntries(
      Object.entries(definition.attributes).map(([key, attribute]) => [
        key,
        {
          ...attribute,
          options: attribute.options?.map((option) => ({ ...option })),
        },
      ]),
    ),
    properties: Object.fromEntries(
      Object.entries(definition.properties).map(([key, property]) => [
        key,
        {
          ...property,
          options: property.options?.map((option) => ({ ...option })),
        },
      ]),
    ),
    actions: Object.fromEntries(
      Object.entries(definition.actions).map(([key, action]) => [
        key,
        {
          title: action.title,
          ...(action.description === undefined
            ? {}
            : { description: action.description }),
          ...(action.parameters === undefined
            ? {}
            : {
                parameters: action.parameters.map((parameter) => ({
                  ...parameter,
                  options: parameter.options?.map((option) => ({ ...option })),
                })),
              }),
        },
      ]),
    ),
    events: Object.fromEntries(
      Object.entries(definition.events).map(([key, event]) => [
        key,
        {
          ...event,
          payload: event.payload
            ? Object.fromEntries(
                Object.entries(event.payload).map(([field, definition]) => [
                  field,
                  {
                    ...definition,
                    options: definition.options?.map((option) => ({ ...option })),
                  },
                ]),
              )
            : undefined,
        },
      ]),
    ),
    anchors: definition.anchors.map((anchor) => ({
      ...anchor,
      position: { ...anchor.position },
      outward: { ...anchor.outward },
      kinds: anchor.kinds ? [...anchor.kinds] : undefined,
    })),
  }
}

export function cloneComponentLibraryEntry(
  entry: ComponentLibraryEntry,
): ComponentLibraryEntry {
  return {
    ...entry,
    definition: cloneComponentDefinition(entry.definition),
    visual: cloneComponentVisual(entry.visual),
  }
}

function parseVisual(
  value: unknown,
  definition: ComponentDefinition,
): ComponentVisualDefinition | null {
  if (value === undefined) {
    return createEmptyCompositeVisual()
  }

  const normalized = normalizeStoredComponentVisual(value, {
    width: definition.size.defaultWidth,
    height: definition.size.defaultHeight,
  })

  try {
    assertComponentVisualDefinition(normalized)
    const visual = cloneComponentVisual(normalized)
    assertComponentVisualRules(definition, visual)
    assertComponentVisualAnimations(definition, visual)
    return visual
  } catch {
    return null
  }
}

function parseCurrentComponent(value: unknown): ComponentLibraryEntry | null {
  if (
    !isRecord(value) ||
    value.version !== COMPONENT_PACKAGE_VERSION ||
    typeof value.id !== 'string' ||
    !value.id.trim() ||
    !isComponentStatus(value.status) ||
    typeof value.implementationDraft !== 'string' ||
    typeof value.updatedAt !== 'string' ||
    value.builtIn !== false
  ) {
    return null
  }

  try {
    assertComponentDefinition(value.definition)
  } catch {
    return null
  }

  const definition = cloneComponentDefinition(value.definition)
  const visual = parseVisual(value.visual, definition)
  if (!visual) return null

  return {
    version: COMPONENT_PACKAGE_VERSION,
    id: value.id,
    definition,
    visual,
    status: value.status,
    implementationDraft: value.implementationDraft,
    updatedAt: value.updatedAt,
    builtIn: false,
  }
}

function parseVersionOneComponent(
  value: unknown,
): LegacyVersionOneComponentLibraryEntry | null {
  if (
    !isRecord(value) ||
    value.version !== LEGACY_COMPONENT_PACKAGE_VERSION ||
    typeof value.id !== 'string' ||
    !value.id.trim() ||
    !isComponentStatus(value.status) ||
    typeof value.implementationDraft !== 'string' ||
    typeof value.updatedAt !== 'string' ||
    value.builtIn !== false
  ) {
    return null
  }

  const definition = parseLegacyComponentDefinition(value.definition)
  if (!definition) return null

  return {
    version: LEGACY_COMPONENT_PACKAGE_VERSION,
    id: value.id,
    definition,
    visual: value.visual,
    status: value.status,
    implementationDraft: value.implementationDraft,
    updatedAt: value.updatedAt,
    builtIn: false,
  }
}

function migrateVersionOneComponent(
  legacy: LegacyVersionOneComponentLibraryEntry,
): ComponentLibraryEntry | null {
  const migrated = migrateLegacyComponentDefinition(legacy.definition)
  if (!migrated.ok) return null

  const {
    schemaVersion: _schemaVersion,
    ...currentDefinition
  } = migrated.definition
  const definition = cloneComponentDefinition(currentDefinition)
  const visual = parseVisual(legacy.visual, definition)
  if (!visual) return null

  return {
    version: COMPONENT_PACKAGE_VERSION,
    id: legacy.id,
    definition,
    visual,
    status: legacy.status,
    implementationDraft: legacy.implementationDraft,
    updatedAt: legacy.updatedAt,
    builtIn: false,
  }
}

function parseLegacyComponent(value: unknown): LegacyComponentLibraryEntry | null {
  if (
    !isRecord(value) ||
    Object.hasOwn(value, 'definition') ||
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.type !== 'string' ||
    typeof value.category !== 'string' ||
    typeof value.description !== 'string' ||
    typeof value.defaultWidth !== 'number' ||
    !Number.isFinite(value.defaultWidth) ||
    value.defaultWidth <= 0 ||
    typeof value.defaultHeight !== 'number' ||
    !Number.isFinite(value.defaultHeight) ||
    value.defaultHeight <= 0 ||
    !isComponentStatus(value.status) ||
    typeof value.renderCode !== 'string' ||
    typeof value.updatedAt !== 'string' ||
    value.builtIn === true
  ) {
    return null
  }

  return value as LegacyComponentLibraryEntry
}

function migrateLegacyComponent(
  legacy: LegacyComponentLibraryEntry,
): ComponentLibraryEntry {
  const definition: ComponentDefinition = {
    type: legacy.type.trim() || `custom.component.${legacy.id.replace(/[^a-zA-Z0-9_-]+/g, '-')}`,
    title: legacy.name.trim() || '未命名组件',
    category: legacy.category.trim() || '自定义',
    description: legacy.description,
    size: {
      defaultWidth: legacy.defaultWidth,
      defaultHeight: legacy.defaultHeight,
      minWidth: Math.max(1, legacy.defaultWidth / 2),
      minHeight: Math.max(1, legacy.defaultHeight / 2),
    },
    attributes: {},
    properties: {},
    actions: {},
    events: {},
    anchors: [],
  }

  assertComponentDefinition(definition)

  return {
    version: COMPONENT_PACKAGE_VERSION,
    id: legacy.id,
    definition,
    visual: createEmptyCompositeVisual(),
    status: legacy.status,
    implementationDraft: legacy.renderCode,
    updatedAt: legacy.updatedAt,
    builtIn: false,
  }
}

export function parseComponentLibraryDocumentWithDiagnostics(
  raw: string,
): ComponentLibraryDocumentParseResult | null {
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }

  const migration = migrateLegacyPortableActionImplementations(
    isRecord(value) ? value.definition : undefined,
  )
  const normalizedValue =
    isRecord(value) && migration.definition !== value.definition
      ? { ...value, definition: migration.definition }
      : value

  const current = parseCurrentComponent(normalizedValue)
  if (current) {
    return { entry: current, diagnostics: migration.diagnostics }
  }

  const versionOne = parseVersionOneComponent(normalizedValue)
  if (versionOne) {
    const entry = migrateVersionOneComponent(versionOne)
    return entry ? { entry, diagnostics: migration.diagnostics } : null
  }

  const legacy = parseLegacyComponent(normalizedValue)
  return legacy
    ? { entry: migrateLegacyComponent(legacy), diagnostics: migration.diagnostics }
    : null
}

export function parseComponentLibraryDocument(
  raw: string,
): ComponentLibraryEntry | null {
  return parseComponentLibraryDocumentWithDiagnostics(raw)?.entry ?? null
}

export function serializeComponentLibraryDocument(
  entry: ComponentLibraryEntry,
): string {
  if (entry.builtIn) {
    throw new Error('Built-in components are not stored as custom package documents')
  }

  assertComponentDefinition(entry.definition)
  assertComponentVisualDefinition(entry.visual)
  assertComponentVisualRules(entry.definition, entry.visual)
  assertComponentVisualAnimations(entry.definition, entry.visual)

  if (entry.status === 'ready') {
    assertPortableUserComponentActivatable(entry.definition)
  }

  return JSON.stringify({
    ...cloneComponentLibraryEntry(entry),
    version: COMPONENT_PACKAGE_VERSION,
    builtIn: false,
  })
}
