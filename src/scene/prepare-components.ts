import {
  checkFields, copyAuthoringData, freezePrepared, prepareComponent, prepareComponents,
  type AuthoredComponent, type PreparedComponent,
} from '../component-system/authored-component'
import { isNonEmptyString } from '../shared/guards'
import { indexSelectedComponents } from './component-selection'
import {
  memberKey, prepareInputs, type ComponentPlacement, type ExpectedMember, type PreparedInput,
} from './input-assignments'

function prepareSelection(components: readonly AuthoredComponent[], reserved: ReadonlySet<string>) {
  return indexSelectedComponents(
    prepareComponents(components).map(item => [item.content.definition.type, item] as const),
    type => reserved.has(type),
  )
}

/** Pure placement decision. A changed library entry cannot replace an earlier selection. */
export function selectComponentDefinition(
  current: readonly AuthoredComponent[],
  candidate: AuthoredComponent,
  reserved: ReadonlySet<string>,
): readonly AuthoredComponent[] {
  const existing = current.find(item => item.definition.type === candidate.definition.type)
  const components = prepareSelection(existing ? current : [...current, candidate], reserved)
  if (existing) {
    const { content } = prepareComponent(candidate)
    const previous = components.get(content.definition.type)
    if (!previous || JSON.stringify(previous.content) !== JSON.stringify(content)) {
      throw new Error(`Different definition already selected for ${content.definition.type}`)
    }
  }
  return Object.freeze([...components.values()].map(item => item.content))
}

type PreparedInstance = Readonly<{
  placement: ComponentPlacement
  component: PreparedComponent
  inputs: readonly PreparedInput[]
}>

function checkPlacement(value: unknown): asserts value is ComponentPlacement {
  checkFields(value, ['id', 'type', 'source', 'members'])
  if (!isNonEmptyString(value.id) || !isNonEmptyString(value.type)
    || (value.source !== undefined && typeof value.source !== 'string')) {
    throw new Error('Invalid component placement')
  }
}

/** Resolve only authored dependencies. No host lookup, subscriptions or publication during preparation. */
export function prepareSceneComponents(
  definitions: readonly AuthoredComponent[],
  placements: readonly ComponentPlacement[],
  reserved: ReadonlySet<string>,
) {
  const selected = prepareSelection(definitions, reserved)
  const candidates = copyAuthoringData(placements)
  if (!Array.isArray(candidates) || candidates.length > 1024) throw new Error('Invalid placement count')
  const used = new Set<string>()
  const ids = new Set<string>()
  const dependencies = new Map<string, ExpectedMember>()
  const instances: PreparedInstance[] = []

  for (const placement of candidates) {
    checkPlacement(placement)
    if (ids.has(placement.id)) throw new Error(`Duplicate placement ${placement.id}`)
    ids.add(placement.id)
    const component = selected.get(placement.type)
    if (!component) throw new Error(`Missing definition for ${placement.id} (${placement.type})`)
    used.add(placement.type)
    const inputs = prepareInputs(placement, component)
    for (const { input, source } of inputs) {
      if (source.kind !== 'member') continue
      const key = memberKey(source.member)
      const existing = dependencies.get(key)
      if (existing && JSON.stringify(existing) !== JSON.stringify(source.member)) {
        throw new Error(`Conflicting member descriptions at ${placement.id}.${input.name}`)
      }
      dependencies.set(key, source.member)
    }
    instances.push({ placement, component, inputs })
  }
  for (const type of selected.keys()) {
    if (!used.has(type)) throw new Error(`Unused definition for ${type}`)
  }
  return freezePrepared({ instances, dependencies: [...dependencies.values()] })
}
