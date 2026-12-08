import { assertComponentVisualAnimations } from '../../component-system/animations'
import type { ComponentDefinition } from '../../component-system/definition'
import { assertComponentDefinition } from '../../component-system/validation'
import {
  migrateLegacyComponentDefinition,
  parseLegacyComponentDefinition,
} from '../../component-system/versioned-component-definition'
import {
  migrateLegacyPortableActionImplementations,
  type PortableActionMigrationDiagnostic,
} from '../../component-system/portable-action-migration'
import {
  assertComponentVisualDefinition,
  cloneComponentVisual,
  type ComponentVisualDefinition,
} from '../../component-system/visual'
import { normalizeStoredComponentVisual } from '../../component-system/visualMigration'
import { assertComponentVisualRules } from '../../component-system/visualRules'
import {
  COMPONENT_PACKAGE_VERSION,
  cloneComponentDefinition,
  serializeComponentLibraryDocument,
  type ComponentLibraryEntry,
} from './component-document'
import {
  assertPortableUserComponentActivatable,
  inspectPortableUserComponentCapability,
} from './portable-user-component-capability'
import { isNonEmptyString, isRecord } from '../../shared/guards'

/**
 * Version of the transport-neutral distributable artifact.
 *
 * This authority is intentionally independent from the editable local component
 * document schema and the SCADA work-package envelope version.
 */
export const LEGACY_DISTRIBUTABLE_COMPONENT_PACKAGE_VERSION = 1 as const
export const DISTRIBUTABLE_COMPONENT_PACKAGE_VERSION = 2 as const

export type DistributableComponentPackage = {
  packageVersion: typeof DISTRIBUTABLE_COMPONENT_PACKAGE_VERSION
  definition: ComponentDefinition
  visual: ComponentVisualDefinition
  implementationDraft: string
}

export type DistributableComponentPackageParseResult = Readonly<{
  componentPackage: DistributableComponentPackage
  diagnostics: readonly PortableActionMigrationDiagnostic[]
}>

export type DistributableComponentImportMetadata = Readonly<{
  id: string
  updatedAt: string
}>

const PORTABLE_IMAGE_MEDIA_TYPES = new Set([
  'image/svg+xml',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif',
])

function isSelfContainedPortableImageRef(assetRef: string) {
  if (!assetRef || assetRef !== assetRef.trim()) {
    return false
  }

  const match = /^data:([^;,]+)(?:;[^,]*)?,/i.exec(assetRef)
  if (!match || !PORTABLE_IMAGE_MEDIA_TYPES.has(match[1].toLowerCase())) {
    return false
  }

  return assetRef.indexOf(',') < assetRef.length - 1
}

function assertPortableVisualResources(visual: ComponentVisualDefinition) {
  for (const layer of visual.layers) {
    if (layer.kind !== 'svg' && layer.kind !== 'image') {
      continue
    }

    if (!isSelfContainedPortableImageRef(layer.assetRef)) {
      throw new Error(
        `Portable visual layer ${layer.id} must use a self-contained data:image assetRef`,
      )
    }
  }
}

function cloneDistributableComponentPackage(
  componentPackage: DistributableComponentPackage,
): DistributableComponentPackage {
  return {
    packageVersion: DISTRIBUTABLE_COMPONENT_PACKAGE_VERSION,
    definition: cloneComponentDefinition(componentPackage.definition),
    visual: cloneComponentVisual(componentPackage.visual),
    implementationDraft: componentPackage.implementationDraft,
  }
}

function validatePortablePackageContent(
  definition: ComponentDefinition,
  visualValue: unknown,
  implementationDraft: string,
): DistributableComponentPackage | null {
  try {
    assertComponentDefinition(definition)
    const normalizedDefinition = cloneComponentDefinition(definition)
    const normalizedVisualValue = normalizeStoredComponentVisual(visualValue, {
      width: normalizedDefinition.size.defaultWidth,
      height: normalizedDefinition.size.defaultHeight,
    })
    assertComponentVisualDefinition(normalizedVisualValue)
    const visual = cloneComponentVisual(normalizedVisualValue)
    assertComponentVisualRules(normalizedDefinition, visual)
    assertComponentVisualAnimations(normalizedDefinition, visual)
    assertPortableVisualResources(visual)

    return {
      packageVersion: DISTRIBUTABLE_COMPONENT_PACKAGE_VERSION,
      definition: normalizedDefinition,
      visual,
      implementationDraft,
    }
  } catch {
    return null
  }
}

function parseCurrentDistributableComponentPackage(
  value: Record<string, unknown>,
): DistributableComponentPackage | null {
  if (
    value.packageVersion !== DISTRIBUTABLE_COMPONENT_PACKAGE_VERSION ||
    typeof value.implementationDraft !== 'string'
  ) {
    return null
  }

  try {
    assertComponentDefinition(value.definition)
  } catch {
    return null
  }

  return validatePortablePackageContent(
    value.definition,
    value.visual,
    value.implementationDraft,
  )
}

function parseLegacyDistributableComponentPackage(
  value: Record<string, unknown>,
): DistributableComponentPackage | null {
  if (
    value.packageVersion !== LEGACY_DISTRIBUTABLE_COMPONENT_PACKAGE_VERSION ||
    typeof value.implementationDraft !== 'string'
  ) {
    return null
  }

  const legacyDefinition = parseLegacyComponentDefinition(value.definition)
  if (!legacyDefinition) return null

  const migrated = migrateLegacyComponentDefinition(legacyDefinition)
  if (!migrated.ok) return null

  const {
    schemaVersion: _schemaVersion,
    ...definition
  } = migrated.definition

  return validatePortablePackageContent(
    definition,
    value.visual,
    value.implementationDraft,
  )
}

/**
 * Parse one transport-neutral package value without persistence, activation,
 * filesystem or network side effects.
 *
 * V2 is the current Attribute/Property-aware contract. V1 is migration input
 * only: it is accepted automatically only when every legacy field authority is
 * provable by the shared migration authority (for example bindable Properties).
 * Ambiguous V1 fields fail closed rather than being silently reclassified.
 */
export function parseDistributableComponentPackageWithDiagnostics(
  value: unknown,
): DistributableComponentPackageParseResult | null {
  if (!isRecord(value)) return null

  const migration = migrateLegacyPortableActionImplementations(value.definition)
  const normalizedValue =
    migration.definition === value.definition
      ? value
      : { ...value, definition: migration.definition }
  const componentPackage =
    parseCurrentDistributableComponentPackage(normalizedValue)
    ?? parseLegacyDistributableComponentPackage(normalizedValue)

  return componentPackage
    ? { componentPackage, diagnostics: migration.diagnostics }
    : null
}

export function parseDistributableComponentPackage(
  value: unknown,
): DistributableComponentPackage | null {
  return parseDistributableComponentPackageWithDiagnostics(value)?.componentPackage ?? null
}

/**
 * Convert a validated ready local authoring document into the distribution
 * artifact. Local repository identity/status/timestamps are deliberately not
 * carried across this boundary.
 */
export function createDistributableComponentPackage(
  entry: ComponentLibraryEntry,
): DistributableComponentPackage {
  if (entry.builtIn) {
    throw new Error('Built-in components are not distributable user packages')
  }
  if (entry.status !== 'ready') {
    throw new Error('Only ready local component packages can be distributed')
  }

  // Reuse the accepted local document codec as the preflight gate before local
  // metadata is removed from the transport-neutral artifact.
  serializeComponentLibraryDocument(entry)
  assertPortableUserComponentActivatable(entry.definition)
  assertPortableVisualResources(entry.visual)

  return {
    packageVersion: DISTRIBUTABLE_COMPONENT_PACKAGE_VERSION,
    definition: cloneComponentDefinition(entry.definition),
    visual: cloneComponentVisual(entry.visual),
    implementationDraft: entry.implementationDraft,
  }
}

/**
 * Deterministic JSON document used by file export/import. V1 input is normalized
 * to the current V2 authority before serialization.
 */
export function serializeDistributableComponentPackage(
  componentPackage: DistributableComponentPackage,
): string {
  const normalized = parseDistributableComponentPackage(componentPackage)
  if (!normalized) {
    throw new Error('Distributable component package is invalid')
  }

  return JSON.stringify(normalized, null, 2)
}

export function parseDistributableComponentPackageDocument(
  raw: string,
): DistributableComponentPackage | null {
  return parseDistributableComponentPackageDocumentWithDiagnostics(raw)?.componentPackage ?? null
}

export function parseDistributableComponentPackageDocumentWithDiagnostics(
  raw: string,
): DistributableComponentPackageParseResult | null {
  try {
    return parseDistributableComponentPackageWithDiagnostics(JSON.parse(raw))
  } catch {
    return null
  }
}

/**
 * Pure conversion back into the existing local package model. The caller owns
 * the new local repository identity/timestamp; neither value is encoded in the
 * distribution artifact itself.
 */
export function distributableComponentPackageToLibraryEntry(
  componentPackage: DistributableComponentPackage,
  metadata: DistributableComponentImportMetadata,
): ComponentLibraryEntry {
  if (!isNonEmptyString(metadata.id)) {
    throw new Error('Imported component local id cannot be empty')
  }
  if (!isNonEmptyString(metadata.updatedAt)) {
    throw new Error('Imported component updatedAt cannot be empty')
  }

  const normalized = parseDistributableComponentPackage(componentPackage)
  if (!normalized) {
    throw new Error('Distributable component package is invalid')
  }

  const cloned = cloneDistributableComponentPackage(normalized)

  // Legacy transport artifacts may still carry declaration-only Actions or
  // Events. Preserve them for explicit cleanup, but never import such an
  // artifact as an activatable ready component.
  const status: ComponentLibraryEntry['status'] =
    inspectPortableUserComponentCapability(cloned.definition).activatable
      ? 'ready'
      : 'draft'

  return {
    version: COMPONENT_PACKAGE_VERSION,
    id: metadata.id,
    definition: cloned.definition,
    visual: cloned.visual,
    status,
    implementationDraft: cloned.implementationDraft,
    updatedAt: metadata.updatedAt,
    builtIn: false,
  }
}
