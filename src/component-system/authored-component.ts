import { isRecord } from '../shared/guards'
import { AuthoringError } from './authoring-source'
import type { ComponentProfile } from './definition'
import { prepareComponentSource, type VisualFormula } from './formulas'
import type { ComponentInput } from './inputs'
import type { ManagedSvgNode } from './managedSvg'
import { assertComponentProfile } from './validation'
import { assertComponentDrawing, type ComponentDrawing, type ComponentVisualLayer } from './visual'

/** Editable content only. No library identity, prepared expressions or instance values. */
export type AuthoredComponent = Readonly<{
  definition: ComponentProfile & { source?: string }
  visual: ComponentDrawing
}>

export type PreparedComponent = Readonly<{
  content: AuthoredComponent
  inputs: readonly ComponentInput[]
  formulas: readonly VisualFormula[]
}>

export function checkFields(value: unknown, fields: readonly string[]): asserts value is Record<string, unknown> {
  if (!isRecord(value)) throw new Error('Expected a record')
  for (const key of Object.keys(value)) {
    if (!fields.includes(key)) throw new Error(`Unsupported field ${key}`)
  }
}

// Copy before validation. Sort record keys only. Array order, text (including
// whitespace) and inline resource contents all participate in selection.
export function copyAuthoringData(data: unknown): unknown {
  let items = 100_000
  let characters = 8 * 1024 * 1024
  function copy(value: unknown, depth: number): unknown {
    if (--items < 0 || depth > 48) throw new Error('Excessive authoring data')
    if (typeof value === 'string') {
      characters -= value.length
      if (characters < 0) throw new Error('Excessive authoring text or resources')
      return value
    }
    if (value === null || typeof value === 'boolean' || Number.isFinite(value)) return value
    if (Array.isArray(value)) {
      if (value.length > items) throw new Error('Excessive array')
      return Array.from(value, item => copy(item, depth + 1))
    }
    if (!isRecord(value) || Object.getPrototypeOf(value) !== Object.prototype) {
      throw new Error('Expected plain authoring data')
    }
    const keys = Object.keys(value)
    if (keys.length > 64 || keys.some(key => key.length > 64)) throw new Error('Excessive record')
    return Object.fromEntries(keys.sort().map(key => [key, copy(value[key], depth + 1)]))
  }
  return copy(data, 0)
}

export function freezePrepared<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezePrepared(child)
    Object.freeze(value)
  }
  return value
}

const layerFields = ['id', 'name', 'kind', 'parentId', 'transform', 'origin', 'visible', 'opacity']
const vectorFields = [
  'primitive', 'style', 'pathData', 'points', 'sides', 'angle', 'innerRadiusRatio',
  'startBinding', 'endBinding', 'routeMode', 'scaleMode', 'divisions', 'tickSpacing',
  'subDivisions', 'tickLength', 'subTickLength', 'tickPlacement', 'showAxis', 'showLabels',
  'labelStart', 'labelEnd', 'labelFontSize', 'labelFontFamily', 'labelColor', 'labelDecimals',
  'labelDirection', 'minTickValue',
]

function checkSvgFields(node: ManagedSvgNode) {
  if (node.kind === 'text') return checkFields(node, ['kind', 'text'])
  checkFields(node, ['kind', 'tagName', 'tagId', 'authorRef', 'attributes', 'children'])
  for (const attribute of node.attributes) checkFields(attribute, ['name', 'value'])
  node.children.forEach(checkSvgFields)
}

function checkStaticLayer(layer: ComponentVisualLayer) {
  checkFields(layer.transform, ['x', 'y', 'width', 'height', 'rotation', 'scaleX', 'scaleY'])
  if (layer.parentId === '') throw new Error('Invalid parent ID')
  if (layer.kind === 'group') return checkFields(layer, layerFields)
  if (layer.kind === 'svg' || layer.kind === 'image') {
    if (layer.style) checkFields(layer.style, ['fit'])
    if (layer.kind === 'svg') {
      // assertComponentDrawing checked the managed document and its exact data URL.
      if (!layer.document) throw new Error(`Missing managed SVG for ${layer.id}`)
      checkFields(layer, [...layerFields, 'style', 'assetRef', 'document'])
      checkFields(layer.document, ['version', 'root'])
      checkSvgFields(layer.document.root)
    } else {
      const encoded = /^data:image\/(?:png|jpeg|gif|webp|avif);base64,([a-z0-9+/]+={0,2})$/i.exec(layer.assetRef)
      if (!encoded || encoded[1].length % 4 !== 0) {
        throw new Error(`Expected an inline raster for ${layer.id}`)
      }
      checkFields(layer, [...layerFields, 'style', 'assetRef'])
    }
    return
  }
  if (layer.style?.shadow) {
    const { opacity } = layer.style.shadow
    if (opacity !== undefined && (typeof opacity !== 'number' || opacity < 0 || opacity > 1)) {
      throw new Error(`Invalid shadow opacity for ${layer.id}`)
    }
    checkFields(layer.style.shadow, ['color', 'blur', 'offsetX', 'offsetY', 'opacity'])
  }
  if (layer.kind === 'text') {
    checkFields(layer, [...layerFields, 'text', 'style'])
    if (layer.style) checkFields(layer.style, [
      'fill', 'fontFamily', 'fontSize', 'fontStyle', 'align', 'verticalAlign', 'lineHeight',
      'backgroundColor', 'borderColor', 'borderWidth', 'borderVisible', 'shadow',
    ])
    return
  }
  checkFields(layer, [...layerFields, ...vectorFields])
  if (layer.startBinding) checkFields(layer.startBinding, ['layerId', 'anchor'])
  if (layer.endBinding) checkFields(layer.endBinding, ['layerId', 'anchor'])
  if (layer.style) checkFields(layer.style, [
    'fill', 'stroke', 'strokeWidth', 'lineCap', 'startMarker', 'endMarker', 'dash',
    'cornerRadius', 'gradient', 'shadow',
  ])
  const gradient = layer.style?.gradient
  if (gradient) {
    checkFields(gradient, ['type', 'angle', 'stops'])
    if (gradient.angle !== undefined && typeof gradient.angle !== 'number') {
      throw new Error(`Invalid gradient angle for ${layer.id}`)
    }
    for (const stop of gradient.stops) checkFields(stop, ['offset', 'color'])
  }
}

export function prepareComponent(candidate: unknown): PreparedComponent {
  return validateComponent(copyAuthoringData(candidate))
}

export function prepareComponents(candidates: readonly AuthoredComponent[]) {
  if (!Array.isArray(candidates) || candidates.length > 128) throw new Error('Invalid component count')
  const contents = copyAuthoringData(candidates)
  if (!Array.isArray(contents)) throw new Error('Expected component definitions')
  return contents.map(validateComponent)
}

function validateComponent(content: unknown): PreparedComponent {
  checkFields(content, ['definition', 'visual'])
  const { definition, visual } = content
  checkFields(definition, ['type', 'title', 'category', 'description', 'anchors', 'size', 'source'])
  assertComponentProfile(definition)
  checkFields(definition.size, ['defaultWidth', 'defaultHeight', 'minWidth', 'minHeight'])
  for (const anchor of definition.anchors) {
    checkFields(anchor, ['id', 'title', 'position', 'outward', 'role', 'snapRadius', 'kinds'])
    checkFields(anchor.position, ['x', 'y'])
    checkFields(anchor.outward, ['x', 'y'])
  }
  checkFields(visual, ['designSize', 'layers'])
  if (!Array.isArray(visual.layers) || visual.layers.length > 256) throw new Error('Invalid layer count')
  assertComponentDrawing(visual)
  checkFields(visual.designSize, ['width', 'height'])
  for (const layer of visual.layers) checkStaticLayer(layer)

  const source = definition.source
  if (source !== undefined && typeof source !== 'string') throw new Error('Invalid component source')
  try {
    const prepared = prepareComponentSource(source ?? '', visual.layers)
    return freezePrepared({ content: { definition, visual }, ...prepared })
  } catch (error) {
    if (error instanceof AuthoringError) error.componentType = definition.type
    throw error
  }
}
