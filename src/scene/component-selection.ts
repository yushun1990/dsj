import { GROUP_NODE_TYPE } from './schema'

/** A work selects exactly one complete component per portable type. A library is never a fallback. */
export function indexSelectedComponents<T>(
  components: readonly (readonly [string, T])[],
  reserved: (type: string) => boolean,
) {
  const selected = new Map<string, T>()
  for (const [type, component] of components) {
    if (type === GROUP_NODE_TYPE || reserved(type)) throw new Error(`Reserved component type ${type}`)
    if (selected.has(type)) throw new Error(`Duplicate selected definition for ${type}`)
    selected.set(type, component)
  }
  return selected
}
