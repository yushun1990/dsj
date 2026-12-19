import { AuthoringError, MAX_INPUTS, SourceReader, type SourceSpan } from '../component-system/authoring-source'
import { checkFields, type PreparedComponent } from '../component-system/authored-component'
import { readInputLiteral, type ComponentInput } from '../component-system/inputs'

type MemberIdentity = Readonly<{ scope: string; device: string; member: string }>

/** Expected contract at authoring time. A missing declaration stays explicit. */
export type ExpectedMember = MemberIdentity & Readonly<{
  type: 'number'
  unit: '%' | 'fraction'
  meaning: Readonly<{ purpose: string; measured: boolean }> | null
}>

/** The semantic part of one placement. No defaults, observations or private layer addresses. */
export type ComponentPlacement = Readonly<{
  id: string
  type: string
  source?: string
  members?: readonly ExpectedMember[]
}>

export type InputSource =
  | { kind: 'default'; value: number | string | boolean }
  | { kind: 'literal'; value: number | string | boolean; span: SourceSpan }
  | { kind: 'member'; member: ExpectedMember; conversion: 'direct' | 'fractionToPercent'; span: SourceSpan }

export type PreparedInput = Readonly<{ input: ComponentInput; source: InputSource }>

export function memberKey({ scope, device, member }: MemberIdentity) {
  return JSON.stringify([scope, device, member])
}

function validId(value: unknown) {
  return typeof value === 'string' && value.length > 0 && value.length <= 256 && value.trim() === value
}

function checkMember(value: unknown): asserts value is ExpectedMember {
  checkFields(value, ['scope', 'device', 'member', 'type', 'unit', 'meaning'])
  if (!validId(value.scope) || !validId(value.device) || !validId(value.member)
    || value.type !== 'number' || (value.unit !== '%' && value.unit !== 'fraction')) {
    throw new Error('Invalid numeric member contract')
  }
  if (value.meaning !== null) {
    checkFields(value.meaning, ['purpose', 'measured'])
    if (!validId(value.meaning.purpose) || typeof value.meaning.measured !== 'boolean') {
      throw new Error('Invalid member meaning')
    }
  }
}

function readSource(
  reader: SourceReader,
  input: ComponentInput,
  members: ReadonlyMap<string, ExpectedMember>,
): InputSource {
  const start = reader.start
  if (!reader.take('@')) {
    const value = readInputLiteral(reader, input)
    return { kind: 'literal', value, span: reader.span(start) }
  }
  if (input.kind !== 'number') reader.fail('Expected a configuration literal', reader.span(start))
  reader.expect('[')
  const scope = reader.string()
  reader.expect(',')
  const device = reader.string()
  reader.expect(',')
  const member = reader.string()
  reader.expect(']')
  const expected = members.get(memberKey({ scope, device, member }))
  if (!expected) reader.fail('Missing member description for this reference', reader.span(start))
  if (expected.meaning && (expected.meaning.purpose !== input.purpose
    || (input.measured && !expected.meaning.measured))) {
    reader.fail(`Member does not supply ${input.purpose}`, reader.span(start))
  }

  // Recognize the entire allowed mapping structurally. General arithmetic,
  // conditionals and display placeholders are not sources of measurements.
  const convert = reader.take('*')
  if (convert) reader.expect('100%')
  if (convert ? !input.measured || expected.unit !== 'fraction' : expected.unit !== input.unit) {
    reader.fail('Incompatible member unit or conversion', reader.span(start))
  }
  return {
    kind: 'member', member: expected, conversion: convert ? 'fractionToPercent' : 'direct',
    span: reader.span(start),
  }
}

export function prepareInputs(placement: ComponentPlacement, component: PreparedComponent) {
  const reader: SourceReader = new SourceReader(placement.source ?? '')
  const declared = new Map(component.inputs.map(input => [input.name, input]))
  const assignments = new Map<string, InputSource>()
  const members = new Map<string, ExpectedMember>()
  const used = new Set<string>()
  let name: string | undefined
  try {
    if (placement.members !== undefined) {
      if (!Array.isArray(placement.members) || placement.members.length > MAX_INPUTS) {
        reader.fail('Invalid member list')
      }
      for (const member of placement.members) {
        checkMember(member)
        const key = memberKey(member)
        if (members.has(key)) reader.fail(`Duplicate description for ${key}`)
        members.set(key, member)
      }
    }
    while (!reader.done) {
      const start = reader.start
      name = reader.name()
      const input = declared.get(name)
      if (!input) reader.fail(`Unknown input ${name}`, reader.span(start))
      if (assignments.has(name)) reader.fail(`Duplicate assignment to ${name}`, reader.span(start))
      reader.expect('=')
      const source = readSource(reader, input, members)
      reader.endStatement()
      if (source.kind === 'member') used.add(memberKey(source.member))
      assignments.set(name, source)
      name = undefined
    }
    if (used.size !== members.size) reader.fail('Unreferenced member description')
    const inputs: PreparedInput[] = []
    for (const input of component.inputs) {
      name = input.name
      const source = assignments.get(name)
      if (source) inputs.push({ input, source })
      else if (input.defaultValue !== undefined) {
        inputs.push({ input, source: { kind: 'default', value: input.defaultValue } })
      } else reader.fail(`Missing required input ${name}`)
    }
    return inputs
  } catch (error) {
    if (error instanceof AuthoringError) {
      error.input = name
      error.instanceId = placement.id
      error.componentType = placement.type
      error.targets = component.formulas
        .filter(formula => name && formula.inputs.includes(name))
        .map(formula => `${formula.layerId}.${formula.field}`)
    }
    throw error
  }
}
