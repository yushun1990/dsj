import type { SourceReader, SourceSpan } from './authoring-source'

type InputRange = Readonly<{ min: number; max: number; includeMin: boolean; includeMax: boolean }>

export type ComponentInput = Readonly<{
  name: string
  span: SourceSpan
} & (
  | { kind: 'number'; unit: '%'; purpose: string; range?: InputRange } & (
    | { measured: true; defaultValue?: never }
    | { measured: false; defaultValue?: number }
  )
  | { kind: 'color'; defaultValue?: string }
  | { kind: 'boolean'; defaultValue?: boolean }
)>

export function inInputRange(value: number, range?: InputRange) {
  return Number.isFinite(value) && (!range || (
    (range.includeMin ? value >= range.min : value > range.min)
    && (range.includeMax ? value <= range.max : value < range.max)
  ))
}

function percent(reader: SourceReader) {
  const start = reader.start
  const literal = reader.literal()
  if (literal.kind !== 'percent') reader.fail('Expected a percentage', reader.span(start))
  return literal.value
}

function readRange(reader: SourceReader): InputRange | undefined {
  if (!reader.take('range')) return
  const start = reader.start
  const includeMin = reader.take('[')
  if (!includeMin) reader.expect('(')
  const min = percent(reader)
  reader.expect(',')
  const max = percent(reader)
  const includeMax = reader.take(']')
  if (!includeMax) reader.expect(')')
  if (min > max || (min === max && !(includeMin && includeMax))) {
    reader.fail('Empty input range', reader.span(start))
  }
  return { min, max, includeMin, includeMax }
}

function readNumber(reader: SourceReader, range?: InputRange) {
  const start = reader.start
  const value = percent(reader)
  if (!inInputRange(value, range)) reader.fail('Outside input range', reader.span(start))
  return value
}

function readColor(reader: SourceReader) {
  const start = reader.start
  const literal = reader.literal()
  if (literal.kind !== 'color') reader.fail('Expected #RRGGBB', reader.span(start))
  return literal.value
}

function readBoolean(reader: SourceReader) {
  const start = reader.start
  const literal = reader.literal()
  if (literal.kind !== 'boolean') reader.fail('Expected a boolean', reader.span(start))
  return literal.value
}

export function readInputLiteral(reader: SourceReader, input: ComponentInput) {
  if (input.kind === 'color') return readColor(reader)
  if (input.kind === 'boolean') return readBoolean(reader)
  if (input.measured) reader.fail(`Expected a measured ${input.purpose} member`)
  return readNumber(reader, input.range)
}

export function readInput(reader: SourceReader, name: string, start: number): ComponentInput {
  reader.expect(':')
  if (reader.take('color')) {
    const defaultValue = reader.take('=') ? readColor(reader) : undefined
    return { name, kind: 'color', defaultValue, span: reader.span(start) }
  }
  if (reader.take('boolean')) {
    const defaultValue = reader.take('=') ? readBoolean(reader) : undefined
    return { name, kind: 'boolean', defaultValue, span: reader.span(start) }
  }
  reader.expect('number')
  reader.expect('%')
  const measured = reader.take('measured')
  if (measured) reader.expect('(')
  const purpose = reader.name()
  if (measured) reader.expect(')')
  const range = readRange(reader)
  if (measured) {
    if (reader.take('=')) reader.fail('Measured inputs cannot have defaults')
    return { name, kind: 'number', unit: '%', measured, purpose, range, span: reader.span(start) }
  }
  const defaultValue = reader.take('=') ? readNumber(reader, range) : undefined
  return { name, kind: 'number', unit: '%', measured, purpose, range, defaultValue, span: reader.span(start) }
}
