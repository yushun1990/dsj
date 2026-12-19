import {
  AuthoringError, MAX_INPUTS, SourceReader, type Literal, type SourceSpan,
} from './authoring-source'
import { readInput, type ComponentInput } from './inputs'
import type { ComponentVisualLayer } from './visual'

type Field = 'height' | 'fill' | 'text' | 'visible'
type ValueType = Literal['kind']
type Operator = '*' | '/' | '<=' | '>=' | '<' | '>'

export type FormulaExpression = Readonly<{ span: SourceSpan; type: ValueType } & (
  | { kind: 'literal'; value: Literal['value'] }
  | { kind: 'input'; name: string }
  | { kind: 'binary'; operator: Operator; left: FormulaExpression; right: FormulaExpression }
  | { kind: 'if'; condition: FormulaExpression; yes: FormulaExpression; no: FormulaExpression }
  | { kind: 'clamp'; value: FormulaExpression; min: FormulaExpression; max: FormulaExpression }
  | { kind: 'format'; value: FormulaExpression; digits: number }
)>

export type VisualFormula = Readonly<{
  layerId: string
  field: Field
  span: SourceSpan
  expression: FormulaExpression
  inputs: readonly string[]
  // Display-only. Never a value in the expression tree.
  unknown?: string
}>

const fieldTypes = { height: 'number', fill: 'color', text: 'text', visible: 'boolean' } as const
const operators = ['*', '/', '>=', '<=', '>', '<'] as const

function numeric(type: ValueType) {
  return type === 'number' || type === 'percent'
}

function binaryType(operator: Operator, left: ValueType, right: ValueType): ValueType | null {
  if (!numeric(left) || !numeric(right)) return null
  if (operator === '*') return left === 'number' ? right : right === 'number' ? left : null
  if (operator === '/') return right === 'number' ? left : left === right ? 'number' : null
  return left === right ? 'boolean' : null
}

function readExpression(reader: SourceReader, inputs: ReadonlyMap<string, ComponentInput>, field: Field) {
  const dependencies = new Set<string>()
  let remaining = 64

  function operand(): FormulaExpression {
    // Count nested parentheses and both sides of a chain, including left-deep trees.
    if (--remaining < 0) reader.fail('Formula too complex')
    const start = reader.start
    if (reader.take('(')) {
      const inner = expression()
      reader.expect(')')
      return { ...inner, span: reader.span(start) }
    }
    if (reader.take('if')) {
      const condition = expression()
      if (condition.type !== 'boolean') reader.fail('Expected a boolean condition', condition.span)
      reader.expect('then')
      const yes = expression()
      reader.expect('else')
      const no = expression()
      if (yes.type !== no.type) reader.fail('Incompatible branches', no.span)
      return { kind: 'if', condition, yes, no, type: yes.type, span: reader.span(start) }
    }
    if (reader.take('clamp')) {
      reader.expect('(')
      const value = expression()
      reader.expect(',')
      const min = expression()
      reader.expect(',')
      const max = expression()
      reader.expect(')')
      if (!numeric(value.type) || min.type !== value.type || max.type !== value.type) {
        reader.fail('clamp requires three numbers with matching units', reader.span(start))
      }
      return { kind: 'clamp', value, min, max, type: value.type, span: reader.span(start) }
    }
    if (reader.take('format')) {
      reader.expect('(')
      const value = expression()
      reader.expect(',')
      const digits = reader.literal()
      reader.expect(')')
      if (value.type !== 'percent' || digits.kind !== 'number' || digits.value !== 1) {
        reader.fail('Expected format(percentage, 1)', reader.span(start))
      }
      return { kind: 'format', value, digits: digits.value, type: 'text', span: reader.span(start) }
    }
    if (reader.startsName) {
      const name = reader.name()
      const input = inputs.get(name)
      if (!input) reader.fail(`Unknown input ${name}`, reader.span(start))
      if ((input.kind === 'color' && field !== 'fill') || (input.kind === 'boolean' && field !== 'visible')) {
        reader.fail(`Cannot use ${name} for ${field}`, reader.span(start))
      }
      dependencies.add(name)
      const type = input.kind === 'number' ? 'percent' : input.kind
      return { kind: 'input', name, type, span: reader.span(start) }
    }
    const literal = reader.literal()
    return { kind: 'literal', value: literal.value, type: literal.kind, span: reader.span(start) }
  }

  function expression(minPrecedence = 0): FormulaExpression {
    const start = reader.start
    let left = operand()
    while (true) {
      const operator = operators.find(op => precedence(op) >= minPrecedence && reader.take(op))
      if (!operator) return left
      const right = expression(precedence(operator) + 1)
      const type = binaryType(operator, left.type, right.type)
      if (!type) reader.fail(`Incompatible operands for ${operator}`, reader.span(start))
      left = { kind: 'binary', operator, left, right, type, span: reader.span(start) }
    }
  }

  return { expression: expression(), inputs: [...dependencies] }
}

function precedence(operator: Operator) {
  return operator === '*' || operator === '/' ? 2 : 1
}

function readField(reader: SourceReader, layer: ComponentVisualLayer): Field {
  const start = reader.start
  const field = reader.name()
  if (field === 'visible') return field
  if (layer.kind === 'text' && field === 'text') return field
  if (layer.kind === 'vector' && layer.primitive === 'rect' && (field === 'height' || field === 'fill')) {
    return field
  }
  return reader.fail(`Invalid target ${layer.id}.${field}`, reader.span(start))
}

function readUnknown(reader: SourceReader, field: Field) {
  if (!reader.take('[')) return
  reader.expect('unknown')
  reader.expect(':')
  const start = reader.start
  const literal = reader.literal()
  if ((field !== 'text' && field !== 'fill') || literal.kind !== fieldTypes[field]) {
    reader.fail(`Invalid unknown display for ${field}`, reader.span(start))
  }
  reader.expect(']')
  return literal.value
}

/** Declarations precede assignments. Only public inputs are in expression scope. */
export function prepareComponentSource(source: string, layers: readonly ComponentVisualLayer[]) {
  const reader: SourceReader = new SourceReader(source)
  const inputs = new Map<string, ComponentInput>()
  const formulas: VisualFormula[] = []
  const targets = new Set<string>()
  const byId = new Map(layers.map(layer => [layer.id, layer]))
  while (!reader.done) {
    const start = reader.start
    if (reader.take('input')) {
      const name = reader.name()
      try {
        if (formulas.length) reader.fail('Declare inputs before formulas', reader.span(start))
        if (inputs.size >= MAX_INPUTS) reader.fail('Too many inputs', reader.span(start))
        if (inputs.has(name)) reader.fail(`Duplicate input ${name}`, reader.span(start))
        inputs.set(name, readInput(reader, name, start))
        reader.endStatement()
      } catch (error) {
        if (error instanceof AuthoringError) error.input = name
        throw error
      }
      continue
    }
    if (formulas.length >= 128) reader.fail('Too many display targets')
    const layerId = reader.layerId()
    const layer = byId.get(layerId)
    if (!layer) reader.fail(`Unknown layer ${layerId}`, reader.span(start))
    reader.expect('.')
    const field = readField(reader, layer)
    const target = `${layerId}.${field}`
    try {
      if (targets.has(target)) reader.fail(`Duplicate writer for ${target}`, reader.span(start))
      targets.add(target)
      reader.expect('=')
      const result = readExpression(reader, inputs, field)
      if (result.expression.type !== fieldTypes[field]) {
        reader.fail(`Expected ${fieldTypes[field]} for ${target}`, result.expression.span)
      }
      const unknown = readUnknown(reader, field)
      reader.endStatement()
      formulas.push({ layerId, field, ...result, unknown, span: reader.span(start) })
    } catch (error) {
      if (error instanceof AuthoringError) error.targets = [target]
      throw error
    }
  }
  return { inputs: [...inputs.values()], formulas }
}
