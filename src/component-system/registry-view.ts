import type { ComponentDefinition } from './definition'
import type { ComponentPersistedAuthoredStateMigrator } from './registration'

/** Existing Scene codecs can validate a portable definition without creating a renderer. */
export type ComponentContract = Readonly<{
  definition: ComponentDefinition
  migratePersistedAuthoredState?: ComponentPersistedAuthoredStateMigrator
}>

export type ComponentRegistryView = Readonly<{
  get(type: string): ComponentContract | null | undefined
}>
