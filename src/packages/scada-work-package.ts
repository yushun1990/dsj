import type { ComponentRegistryView } from '../component-system/registry-view'
import { indexSelectedComponents } from '../scene/component-selection'
import {
  parseDistributableComponentPackage,
  type DistributableComponentPackage,
} from './distributable-component-package'
import {
  isComponentNode,
  type SceneDocument,
} from '../scene/schema'
import { parseSceneDocumentWithRegistry } from '../scene/validation-core'
import { isRecord } from '../shared/guards'

/**
 * Version of the transport-neutral runnable-work artifact.
 *
 * This version is intentionally independent from Scene v7 and the portable
 * component package version. Those nested contracts may evolve separately.
 */
export const SCADA_WORK_PACKAGE_VERSION = 1 as const

export type ScadaWorkPackage = {
  packageVersion: typeof SCADA_WORK_PACKAGE_VERSION
  scene: SceneDocument
  dependencies: DistributableComponentPackage[]
}

function dependencyIsRunnable(componentPackage: DistributableComponentPackage) {
  return (
    componentPackage.visual.mode === 'composite'
    && Object.keys(componentPackage.definition.actions).length === 0
    && Object.keys(componentPackage.definition.events).length === 0
  )
}

function normalizeDependencies(value: unknown[]) {
  const dependencies: DistributableComponentPackage[] = []

  for (const candidate of value) {
    const dependency = parseDistributableComponentPackage(candidate)
    if (!dependency || !dependencyIsRunnable(dependency)) return null

    dependencies.push(dependency)
  }

  return dependencies.sort((left, right) =>
    left.definition.type.localeCompare(right.definition.type),
  )
}

/**
 * Parse one dependency-complete runnable-work artifact against an explicit set
 * of host component capabilities.
 *
 * The host capability view should contain trusted native/built-in components
 * only. Portable user dependencies are carried by the artifact itself and are
 * validated in an isolated overlay without registering anything globally.
 */
export function parseScadaWorkPackage(
  value: unknown,
  hostCapabilities: ComponentRegistryView,
): ScadaWorkPackage | null {
  if (
    !isRecord(value)
    || value.packageVersion !== SCADA_WORK_PACKAGE_VERSION
    || !isRecord(value.scene)
    || !Array.isArray(value.dependencies)
  ) {
    return null
  }

  const dependencies = normalizeDependencies(value.dependencies)
  if (!dependencies) return null

  let scene: SceneDocument
  try {
    const selected = indexSelectedComponents(
      dependencies.map(item => [item.definition.type, item] as const),
      type => !!hostCapabilities.get(type),
    )
    scene = parseSceneDocumentWithRegistry(JSON.stringify(value.scene), {
      get: type => selected.get(type) ?? hostCapabilities.get(type),
    })
    const used = new Set(scene.nodes.filter(isComponentNode).map(node => node.type))
    for (const type of selected.keys()) {
      if (!used.has(type)) return null
    }
  } catch {
    return null
  }

  return {
    packageVersion: SCADA_WORK_PACKAGE_VERSION,
    scene,
    dependencies,
  }
}

export function createScadaWorkPackage(
  scene: SceneDocument,
  dependencies: readonly DistributableComponentPackage[],
  hostCapabilities: ComponentRegistryView,
): ScadaWorkPackage {
  const normalized = parseScadaWorkPackage(
    {
      packageVersion: SCADA_WORK_PACKAGE_VERSION,
      scene,
      dependencies,
    },
    hostCapabilities,
  )

  if (!normalized) {
    throw new Error('SCADA work package is invalid or dependency-incomplete')
  }

  return normalized
}

export function serializeScadaWorkPackage(
  workPackage: ScadaWorkPackage,
  hostCapabilities: ComponentRegistryView,
) {
  const normalized = parseScadaWorkPackage(workPackage, hostCapabilities)
  if (!normalized) {
    throw new Error('SCADA work package is invalid or dependency-incomplete')
  }

  return JSON.stringify(normalized, null, 2)
}

export function parseScadaWorkPackageDocument(
  raw: string,
  hostCapabilities: ComponentRegistryView,
): ScadaWorkPackage | null {
  try {
    return parseScadaWorkPackage(JSON.parse(raw), hostCapabilities)
  } catch {
    return null
  }
}
