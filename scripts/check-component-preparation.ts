import assert from 'node:assert/strict'
import { prepareComponent, type AuthoredComponent } from '../src/component-system/authored-component'
import { AuthoringError } from '../src/component-system/authoring-source'
import { serializeManagedSvgDataUrl, type ManagedSvgDocument } from '../src/component-system/managedSvg'
import { DEFAULT_RECT_ANCHORS } from '../src/component-system/default-anchors'
import { createDefaultVisualVectorStyle } from '../src/component-system/visual'
import type { ComponentPlacement, ExpectedMember } from '../src/scene/input-assignments'
import { prepareSceneComponents, selectComponentDefinition } from '../src/scene/prepare-components'

const reserved = new Set(['host.indicator'])
const profile = {
  type: 'portable.level', title: 'Tank', category: 'Display', description: '',
  size: { defaultWidth: 320, defaultHeight: 240, minWidth: 32, minHeight: 24 },
  anchors: DEFAULT_RECT_ANCHORS,
}
const designSize = { width: 320, height: 240 }
const base = {
  parentId: null, visible: true, opacity: 1,
  transform: { x: 42, y: 180, width: 48, height: 132, rotation: 0, scaleX: 1, scaleY: 1 },
}
const column = {
  ...base, id: 'column', name: 'Fill', kind: 'vector', primitive: 'rect', origin: 'bottom-center',
  style: { ...createDefaultVisualVectorStyle(), gradient: {
    type: 'linear', stops: [{ offset: 0, color: '#FFF' }, { offset: 1, color: '#222' }],
  } },
} as const
const source = `input level        : number % measured(liquidLevel)
input high         : number % levelHighLimit range (15%, 100%] = 85%
input normalColor  : color   = #3498DB
input warningColor : color   = #E74C3C
input showLabel    : boolean = true

column.height   = 132 * clamp(level / 100%, 0, 1)
column.fill     = (if level >= high then warningColor else normalColor) [unknown: #808080]
reading.text    = format(level, 1) [unknown: "—"]
reading.visible = showLabel
band.text       = (if level >= high then "高"
                   else if level <= 15% then "低"
                   else "正常") [unknown: "—"]`

const tank: AuthoredComponent = {
  definition: { ...profile, source },
  visual: { designSize, layers: [
    column,
    { ...base, id: 'reading', name: 'Reading', kind: 'text', text: 'Level' },
    { ...base, id: 'band', name: 'Band', kind: 'text', text: 'Band' },
  ] },
}
const a: ExpectedMember = {
  scope: 'A', device: 'LT7', member: 'levelPct', type: 'number', unit: '%',
  meaning: { purpose: 'liquidLevel', measured: true },
}
const b: ExpectedMember = { ...a, scope: 'B', device: 'LT2', member: 'levelFraction', unit: 'fraction' }
const limit: ExpectedMember = {
  ...a, scope: 'B', device: 'LIMIT9', member: 'highPct',
  meaning: { purpose: 'levelHighLimit', measured: false },
}
const direct = 'level = @["A","LT7","levelPct"]'
const t1 = { id: 't1', type: profile.type, source: direct, members: [a] }
const t2 = {
  id: 't2', type: profile.type, members: [b, limit],
  source: 'level = @["B","LT2","levelFraction"] * 100%\r\nhigh = @["B","LIMIT9","highPct"]\r\nwarningColor = #FFFF00',
}

// One selected drawing, independent placement sources. Dependencies are potential
// reads for validation. Conditional evaluation belongs to the next increment.
const library = structuredClone(tank)
const selected = selectComponentDefinition([], library, reserved)
library.definition.source = source.replace('85%', '95%')
library.visual.layers[0].transform.height = 200
const result = prepareSceneComponents(selected, [t1, t2], reserved)
const [first, second] = result.instances
assert.equal(first.component, second.component)
assert.notEqual(first.inputs, second.inputs)
assert.equal(first.component.content.definition.source, source)
assert.equal(first.component.content.visual.layers[0].transform.height, 132)
assert.deepEqual(result.dependencies, [a, b, limit])
assert.deepEqual(first.inputs.map(({ source }) => source.kind), ['member', 'default', 'default', 'default', 'default'])
assert.deepEqual(first.inputs[1].source, { kind: 'default', value: 85 })
assert.deepEqual(second.inputs.map(({ source }) => source.kind), ['member', 'member', 'default', 'literal', 'default'])
assert.equal(second.inputs[0].source.kind, 'member')
assert.equal(second.inputs[0].source.conversion, 'fractionToPercent')
assert.equal(second.inputs[3].source.kind, 'literal')
assert.equal(second.inputs[3].source.value, '#FFFF00')
assert.equal(t2.source.slice(second.inputs[3].source.span.start, second.inputs[3].source.span.end), '#FFFF00')
assert.deepEqual(first.component.formulas.map(f => [f.layerId, f.field, f.inputs, f.unknown]), [
  ['column', 'height', ['level'], undefined],
  ['column', 'fill', ['level', 'high', 'warningColor', 'normalColor'], '#808080'],
  ['reading', 'text', ['level'], '—'],
  ['reading', 'visible', ['showLabel'], undefined],
  ['band', 'text', ['level', 'high'], '—'],
])
assert.ok(Object.isFrozen(first.component.content.visual.layers[0].transform))
assert.ok(Object.isFrozen(first.component.formulas[0].expression))
assert.ok(Object.isFrozen(second.inputs[0].source.member.meaning))
assert.ok(!Object.isFrozen(b))
assert.deepEqual(prepareSceneComponents(JSON.parse(JSON.stringify(selected)), [t1, t2], reserved), result)

const fixed = { ...t2, members: [b], source: t2.source.replace(/high = .+/, 'high = 85%') + '\nshowLabel = false' }
const changed = prepareSceneComponents(selected, [t1, fixed], reserved)
assert.deepEqual(changed.dependencies, [a, b])
assert.equal(changed.instances[1].inputs[1].source.kind, 'literal')
assert.equal(changed.instances[1].inputs[4].source.kind, 'literal')
assert.equal(changed.instances[1].inputs[4].source.value, false)
assert.equal(result.dependencies.length, 3)

// R2. Same flattened label, different scoped identities. An explicit mapping
// to an undeclared member must not manufacture provider metadata.
const mapped = { ...a, device: 'Plant:Tank', member: 'value', meaning: null }
const threshold = { ...limit, scope: 'A', device: 'Plant', member: 'Tank:value' }
const collision = {
  ...t1, members: [mapped, threshold],
  source: 'level = @["A","Plant:Tank","value"]\nhigh = @["A","Plant","Tank:value"]',
}
assert.deepEqual(prepareSceneComponents(selected, [collision], reserved).dependencies, [mapped, threshold])
const otherScope = { ...t1, id: 't3', members: [{ ...a, scope: 'B' }], source: direct.replace('"A"', '"B"') }
assert.deepEqual(prepareSceneComponents(selected, [t1, { ...t1, id: 'copy' }, otherScope], reserved).dependencies,
  [a, otherScope.members[0]])

function rejectPlacement(placement: ComponentPlacement) {
  assert.throws(() => prepareSceneComponents(selected, [placement], reserved))
}
for (const fake of ['50%', '0 * @["A","LT7","levelPct"] + 50%', 'if true then 50% else 0%',
  '@["A","LT7","levelPct"] * 100%', '@["A","LT7","levelPct"] [unknown: 0%]', '$device.level']) {
  rejectPlacement({ ...t1, source: 'level = ' + fake })
}
for (const assignment of ['high = 15%', 'high = 101%', 'high = 85', 'high = false', 'high =',
  'high = 85%\nhigh = 85%', 'warningColor = #abcd', 'showLabel = 0', 'column.fill = #000000', 'other = true']) {
  rejectPlacement({ ...t1, source: direct + '\n' + assignment })
}
rejectPlacement({ ...t1, source: '', members: [] })
rejectPlacement({ ...t1, members: [a, a] })
rejectPlacement({ ...t1, members: [a, limit] })
rejectPlacement({ ...t1, members: [{ ...a, meaning: { purpose: 'battery', measured: true } }] })
rejectPlacement({ ...t1, members: [{ ...a, meaning: { purpose: 'liquidLevel', measured: false } }] })
rejectPlacement({ ...t2, source: t2.source.replace(' * 100%', '') })
rejectPlacement({ ...t2, source: t2.source.replace('LT2', 'LT3') })
rejectPlacement({ ...t2, source: t2.source.replace('100%', '99%') })
assert.throws(() => prepareSceneComponents(selected, [t1, { ...t1, id: 'copy', members: [{ ...a, meaning: null }] }], reserved), /Conflicting/)
assert.throws(() => prepareSceneComponents(selected, [{ ...t1, source: 'level = 50%', members: [] }], reserved),
  (error: unknown) => {
    assert.ok(error instanceof AuthoringError)
    assert.equal(error.instanceId, 't1')
    assert.equal(error.input, 'level')
    assert.equal(error.span.start, 8)
    assert.deepEqual(error.targets, ['column.height', 'column.fill', 'reading.text', 'band.text'])
    return true
  })

// Every declaration and target must validate, even unused ones and overridden defaults.
function withSource(source: string) {
  return { ...tank, definition: { ...profile, source } }
}
for (const invalid of [
  'input level : number % measured(liquidLevel) = 0%', 'input a : color = #abc', 'input b : boolean = 0',
  'input high : number % limit range (15%, 100%] = 15%', 'input a : boolean\ninput a : color',
  'input x : number % value range (10%, 10%)', 'input x : number % value = 85',
  'column.height = missing', 'column.height = reading.text', 'reading.text = @["S","D","M"]',
  'missing.text = "x"', 'column.text = "x"', 'reading.fill = #123456', 'column.height = 1%',
  'column.height = 132 * clamp(0%, 0, 1)', 'reading.text = format(85, 1)', 'column.fill = window()',
  'column.fill = if true then #000000 else "bad"', 'column.fill = if 1 then #000000 else #FFFFFF',
  'column.height = 1 [unknown: 0]', 'reading.visible = true [unknown: false]',
  'column.fill = #000000 [unknown: "x"]', 'reading.text = "a" [unknown: "b"] [unknown: "c"]',
  'reading.text = ("a" [unknown: "b"])', 'column.height = 1\ncolumn.height = 2',
  'column.height = ' + '('.repeat(1000) + '1' + ')'.repeat(1000), ' '.repeat(20000),
]) assert.throws(() => prepareComponent(withSource(invalid)), AuthoringError, invalid.slice(0, 80))
assert.throws(() => prepareSceneComponents([withSource(source.replace('85%', '10%'))], [fixed], reserved), /range/)
assert.throws(() => prepareSceneComponents([withSource(source.replace(' = 85%', ''))], [t1], reserved), /Missing required/)

// T9. Content comparison ignores object key order but includes text, drawing, anchors and resources.
assert.equal(selectComponentDefinition(selected, { visual: tank.visual, definition: tank.definition }, reserved).length, 1)
for (const other of [
  library, withSource(source + '\n'), withSource(source.replace('85%', '95%')),
  { ...tank, definition: { ...tank.definition, anchors: [] } },
  { ...tank, visual: { ...tank.visual, layers: [...tank.visual.layers].reverse() } },
]) assert.throws(() => selectComponentDefinition(selected, other, reserved), /already selected/)
assert.throws(() => prepareSceneComponents([...selected, tank], [t1], reserved), /Duplicate/)
assert.throws(() => prepareSceneComponents([], [t1], reserved), /Missing/)
assert.throws(() => prepareSceneComponents(selected, [], reserved), /Unused/)
assert.throws(() => prepareSceneComponents(selected, [t1, t1], reserved), /Duplicate/)
assert.throws(() => prepareSceneComponents(selected, [t1], new Set([profile.type])), /Reserved/)
for (const mixed of [
  { ...tank, implementationDraft: '' },
  { ...tank, definition: { ...tank.definition, properties: {} } },
  { ...tank, visual: { ...tank.visual, rules: [] } },
  { definition: profile, visual: { designSize, layers: [{ ...column, methods: [] }] } },
  { definition: profile, visual: { designSize, layers: [{ ...base, name: 'Image', id: 'img', kind: 'image', assetRef: 'https://example.org/a.png' }] } },
]) assert.throws(() => prepareComponent(mixed))
assert.deepEqual(prepareSceneComponents(selected, [t1, t2], reserved), result)

// A local display can use a legal zero with no devices. Quoted targets name
// stable layer IDs, independent of display names and source ordering.
const progress = {
  definition: {
    ...profile, type: 'progress', title: 'Progress',
    source: 'input done : number % completion range [0%, 100%] = 0%\n"bar.1".height = 40 * done / 100%',
  },
  visual: { designSize, layers: [{ ...column, id: 'bar.1' }] },
}
const bar = { id: 'bar', type: 'progress' }
const local = prepareSceneComponents([progress], [bar, { ...bar, id: 'full', source: 'done = 100%' }], reserved)
assert.deepEqual(local.dependencies, [])
assert.deepEqual(local.instances[0].inputs[0].source, { kind: 'default', value: 0 })
assert.equal(local.instances[0].component.formulas[0].layerId, 'bar.1')
assert.throws(() => prepareSceneComponents([progress], [{ ...bar, source: 'done = -1%' }], reserved))
assert.throws(() => prepareComponent(withSource('input x : number % value = ' + '9'.repeat(400) + '%')))
assert.throws(() => prepareComponent(withSource('column.height = 1' + ' * 1'.repeat(1000))), /complex/)
assert.throws(() => prepareSceneComponents(selected, [{ ...t1, source: direct + ' '.repeat(17000) }], reserved))

function icon(width: string): AuthoredComponent {
  const document: ManagedSvgDocument = {
    version: 1,
    root: { kind: 'element', tagName: 'svg', tagId: 'svg-tag-000001', children: [],
      attributes: [{ name: 'width', value: width }] },
  }
  return {
    definition: { ...profile, type: 'icon' },
    visual: { designSize, layers: [{ ...base, kind: 'svg', id: 'art', name: 'Icon',
      document, assetRef: serializeManagedSvgDataUrl(document) }] },
  }
}
const art = selectComponentDefinition([], icon('30'), reserved)
assert.throws(() => selectComponentDefinition(art, icon('40'), reserved), /already selected/)
const inconsistent = icon('40')
Object.assign(inconsistent.visual.layers[0], { assetRef: 'data:image/svg+xml,invalid' })
assert.throws(() => prepareComponent(inconsistent))

// D has no authored program and needs no device descriptions.
const arrow: AuthoredComponent = {
  definition: { ...profile, type: 'flow', title: 'Arrow' },
  visual: { designSize, layers: [{ ...base, id: 'line', name: 'Flow', kind: 'vector', primitive: 'line',
    style: { ...createDefaultVisualVectorStyle(), stroke: '#0066ff', endMarker: 'arrow' } }] },
}
const drawing = prepareSceneComponents([arrow], [{ id: 'east', type: 'flow' }, { id: 'south', type: 'flow' }], reserved)
assert.deepEqual(drawing.dependencies, [])
assert.deepEqual(drawing.instances[0].component.formulas, [])
console.log('Prepared one shared drawing, five inputs, five formulas and two independent placements.',
  'Member counts: external limit 3, literal limit 2, decorative drawing 0. Invalid candidates rejected.')
