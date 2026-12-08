import type { ComponentRegistration } from '../component-system/registration'
import { ComponentRegistry } from '../component-system/registry'
import type { ComponentLibraryEntry } from './component-document'
import {
  inspectPortableUserComponentCapability,
  portableUserComponentCapabilityMessage,
} from './portable-user-component-capability'

export type UserComponentActivationDiagnostic = {
  packageId: string
  componentType: string
  kind:
    | 'native-visual'
    | 'runtime-contract'
    | 'type-collision'
    | 'invalid-registration'
  message: string
}

export type UserComponentActivationResult = {
  activeTypes: readonly string[]
  diagnostics: readonly UserComponentActivationDiagnostic[]
}

type UserComponentActivationControllerOptions = {
  registry: ComponentRegistry
  builtInRegistrations: readonly ComponentRegistration[]
  createRegistration: (entry: ComponentLibraryEntry) => ComponentRegistration
}

function collisionTypes(entries: readonly ComponentLibraryEntry[]) {
  const counts = new Map<string, number>()
  for (const entry of entries) {
    counts.set(entry.definition.type, (counts.get(entry.definition.type) ?? 0) + 1)
  }

  return new Set(
    [...counts.entries()]
      .filter(([, count]) => count > 1)
      .map(([type]) => type),
  )
}

/**
 * Own the complete user-registration slice of one live registry.
 *
 * The controller validates the complete next registry before mutating the live
 * registry, then replaces only the user types it previously installed.
 */
export function createUserComponentActivationController({
  registry,
  builtInRegistrations,
  createRegistration,
}: UserComponentActivationControllerOptions) {
  const builtInTypes = new Set(
    builtInRegistrations.map((registration) => registration.definition.type),
  )
  let activeUserTypes = new Set<string>()

  function replace(
    entries: readonly ComponentLibraryEntry[],
  ): UserComponentActivationResult {
    const readyEntries = entries
      .filter((entry) => !entry.builtIn && entry.status === 'ready')
      .slice()
      .sort((left, right) => left.id.localeCompare(right.id))
    const duplicateTypes = collisionTypes(readyEntries)
    const diagnostics: UserComponentActivationDiagnostic[] = []
    const registrations: ComponentRegistration[] = []

    for (const entry of readyEntries) {
      const componentType = entry.definition.type

      if (builtInTypes.has(componentType) || duplicateTypes.has(componentType)) {
        diagnostics.push({
          packageId: entry.id,
          componentType,
          kind: 'type-collision',
          message: builtInTypes.has(componentType)
            ? `Component type collides with built-in registration: ${componentType}`
            : `Multiple ready user packages declare component type: ${componentType}`,
        })
        continue
      }

      if (entry.visual.mode !== 'composite') {
        diagnostics.push({
          packageId: entry.id,
          componentType,
          kind: 'native-visual',
          message: `User component ${componentType} requires a trusted native renderer and cannot be locally activated`,
        })
        continue
      }

      const capability = inspectPortableUserComponentCapability(entry.definition)
      if (!capability.activatable) {
        diagnostics.push({
          packageId: entry.id,
          componentType,
          kind: 'runtime-contract',
          message: portableUserComponentCapabilityMessage(capability),
        })
        continue
      }

      try {
        registrations.push(createRegistration(entry))
      } catch (error) {
        diagnostics.push({
          packageId: entry.id,
          componentType,
          kind: 'invalid-registration',
          message: error instanceof Error
            ? error.message
            : 'Invalid user component registration',
        })
      }
    }

    new ComponentRegistry([
      ...builtInRegistrations,
      ...registrations,
    ])

    for (const componentType of activeUserTypes) {
      registry.unregister(componentType)
    }
    for (const registration of registrations) {
      registry.register(registration)
    }

    activeUserTypes = new Set(
      registrations.map((registration) => registration.definition.type),
    )

    return {
      activeTypes: [...activeUserTypes].sort((left, right) => left.localeCompare(right)),
      diagnostics,
    }
  }

  return {
    replace,
    getActiveTypes: () =>
      [...activeUserTypes].sort((left, right) => left.localeCompare(right)),
  }
}
