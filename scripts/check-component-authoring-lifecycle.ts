import assert from 'node:assert/strict'
import {
  createDefaultAttributeValuesFromDefinition,
  createDefaultPropsFromDefinition,
  type ComponentDefinition,
} from '../src/component-system/definition'
import type { ComponentRegistration } from '../src/component-system/registration'
import type { ComponentRenderer } from '../src/component-system/renderer'
import { ComponentRegistry } from '../src/component-system/registry'
import {
  COMPONENT_VISUAL_VERSION,
  type ComponentVisualDefinition,
} from '../src/component-system/visual'
import { resolveComponentVisualRules } from '../src/component-system/visualRules'
import {
  COMPONENT_STATUS_OPTIONS,
  hasComponentPreviewOverrides,
  isValidComponentTypeKey,
  normalizeComponentPreviewAttributes,
  normalizeComponentPreviewProperties,
  planComponentStatusTransition,
  validateComponentCategoryEdit,
  validateComponentTypeEdit,
} from '../src/features/component-library/component-authoring-lifecycle'
import {
  COMPONENT_PACKAGE_VERSION,
  serializeComponentLibraryDocument,
  type ComponentLibraryEntry,
} from '../src/features/component-library/component-document'
import { createUserComponentActivationController } from '../src/features/component-library/runtime-activation-core'

const dummyRenderer = (() => null) as unknown as ComponentRenderer

const definition: ComponentDefinition = {
  type: 'custom.local.valve',
  title: 'Local Valve',
  category: '自定义',
  description: 'Draft valve for lifecycle checks',
  size: {
    defaultWidth: 120,
    defaultHeight: 80,
    minWidth: 32,
    minHeight: 24,
  },
  attributes: {
    runningColor: {
      title: '运行色',
      kind: 'color',
      defaultValue: '#10b981',
    },
    label: {
      title: '标签',
      kind: 'string',
      defaultValue: 'V-101',
    },
  },
  properties: {
    running: {
      title: '运行状态',
      kind: 'boolean',
      defaultValue: false,
      bindable: true,
    },
    mode: {
      title: '模式',
      kind: 'select',
      defaultValue: 'auto',
      bindable: true,
      options: [
        { label: '自动', value: 'auto' },
        { label: '手动', value: 'manual' },
      ],
    },
  },
  actions: {},
  events: {},
  anchors: [],
}

const visual: ComponentVisualDefinition = {
  version: COMPONENT_VISUAL_VERSION,
  mode: 'composite',
  designSize: { width: 120, height: 80 },
  layers: [
    {
      id: 'body',
      name: '阀体',
      kind: 'vector',
      parentId: null,
      visible: true,
      opacity: 1,
      transform: { x: 10, y: 10, width: 100, height: 60, rotation: 0, scaleX: 1, scaleY: 1 },
      primitive: 'rect',
      style: { fill: '#64748b', stroke: '#334155', strokeWidth: 2 },
    },
  ],
  rules: [
    {
      id: 'rule-running-fill',
      enabled: true,
      propertyKey: 'running',
      operator: 'equals',
      compareValue: true,
      layerId: 'body',
      target: 'style.fill',
      value: '#000000',
      valueSource: { namespace: 'attribute', key: 'runningColor' },
    },
  ],
  animations: [],
}

const draftEntry: ComponentLibraryEntry = {
  version: COMPONENT_PACKAGE_VERSION,
  id: 'component-local-valve',
  definition,
  visual,
  status: 'draft',
  implementationDraft: '',
  updatedAt: '2026-12-07T00:00:00.000Z',
  builtIn: false,
}

assert.deepEqual(
  COMPONENT_STATUS_OPTIONS.map((option) => option.value),
  ['draft', 'ready'],
)

// 1. Local draft <-> ready transitions obey capability boundaries and produce
//    activatable packages without diagnostics.
const toReady = planComponentStatusTransition(draftEntry, 'ready')
assert.deepEqual(toReady, { ok: true, status: 'ready', changed: true })
const readyEntry: ComponentLibraryEntry = { ...draftEntry, status: toReady.status }
assert.doesNotThrow(() => serializeComponentLibraryDocument(readyEntry))

const sameReady = planComponentStatusTransition(readyEntry, 'ready')
assert.deepEqual(sameReady, { ok: true, status: 'ready', changed: false })

const backToDraft = planComponentStatusTransition(readyEntry, 'draft')
assert.deepEqual(backToDraft, { ok: true, status: 'draft', changed: true })

const registry = new ComponentRegistry([])
const activation = createUserComponentActivationController({
  registry,
  builtInRegistrations: [],
  createRegistration: (candidate): ComponentRegistration => ({
    definition: candidate.definition,
    renderer: dummyRenderer,
    createDefaultProps: () => createDefaultPropsFromDefinition(candidate.definition),
  }),
}).replace([readyEntry])
assert.deepEqual(activation.activeTypes, ['custom.local.valve'])
assert.deepEqual(activation.diagnostics, [])

// 2. Legacy Action/Event declarations fail closed on ready transition.
const legacyActionEntry: ComponentLibraryEntry = {
  ...draftEntry,
  definition: {
    ...definition,
    actions: { start: { title: '启动' } },
  },
}
const actionBlocked = planComponentStatusTransition(legacyActionEntry, 'ready')
assert.equal(actionBlocked.ok, false)
if (!actionBlocked.ok) {
  assert.equal(actionBlocked.focusTab, 'actions')
  assert.match(actionBlocked.reason, /Action\/Event/)
}

const legacyEventEntry: ComponentLibraryEntry = {
  ...draftEntry,
  definition: {
    ...definition,
    events: { started: { title: '已启动' } },
  },
}
const eventBlocked = planComponentStatusTransition(legacyEventEntry, 'ready')
assert.equal(eventBlocked.ok, false)
if (!eventBlocked.ok) {
  assert.equal(eventBlocked.focusTab, 'events')
}

const builtInBlocked = planComponentStatusTransition({ ...readyEntry, builtIn: true }, 'draft')
assert.equal(builtInBlocked.ok, false)

// 3. Metadata validation: category trims/non-empty; type editable in draft only.
assert.deepEqual(validateComponentCategoryEdit(draftEntry, '  工艺阀门  '), {
  ok: true,
  category: '工艺阀门',
  changed: true,
})
assert.equal(validateComponentCategoryEdit(draftEntry, '   ').ok, false)
assert.equal(validateComponentCategoryEdit({ ...draftEntry, builtIn: true }, '泵').ok, false)

assert.equal(isValidComponentTypeKey('custom.valve_v1-a'), true)
assert.equal(isValidComponentTypeKey('bad type with space'), false)
assert.equal(isValidComponentTypeKey('.leading-dot'), false)
assert.deepEqual(validateComponentTypeEdit(draftEntry, ' custom.valve_v2 '), {
  ok: true,
  type: 'custom.valve_v2',
  changed: true,
})
assert.equal(validateComponentTypeEdit(draftEntry, 'invalid type').ok, false)
const lockedType = validateComponentTypeEdit(readyEntry, 'custom.valve_v2')
assert.equal(lockedType.ok, false)
if (!lockedType.ok) {
  assert.match(lockedType.reason, /草稿/)
}

// 4. Preview Attribute & Property normalization keeps M9 namespaces separate
//    and drives Attribute-sourced Visual Rules accurately.
const defaultAttrs = createDefaultAttributeValuesFromDefinition(definition)
const defaultProps = createDefaultPropsFromDefinition(definition)
assert.equal(hasComponentPreviewOverrides(definition, defaultAttrs, defaultProps), false)

const normalizedAttrs = normalizeComponentPreviewAttributes(definition, {
  runningColor: '#7c3aed',
  running: true, // Property key must NOT bleed into Attributes
  obsolete: 'ignored',
})
assert.deepEqual(normalizedAttrs, { runningColor: '#7c3aed', label: 'V-101' })

const normalizedProps = normalizeComponentPreviewProperties(definition, {
  running: true,
  mode: 'invalid-option', // Invalid select option falls back to default
  runningColor: '#7c3aed', // Attribute key must NOT bleed into Properties
})
assert.deepEqual(normalizedProps, { running: true, mode: 'auto' })
assert.equal(hasComponentPreviewOverrides(definition, normalizedAttrs, defaultProps), true)
assert.equal(hasComponentPreviewOverrides(definition, defaultAttrs, normalizedProps), true)

// Prove Attribute-sourced rule resolves default Attribute color and preview override,
// whereas omitting attributes (the pre-fix bug) leaves the base layer fill unchanged.
const resolvedDefault = resolveComponentVisualRules(visual, {
  attributes: defaultAttrs,
  properties: { running: true, mode: 'auto' },
})
const resolvedOverride = resolveComponentVisualRules(visual, {
  attributes: normalizedAttrs,
  properties: { running: true, mode: 'auto' },
})
const resolvedMissingAttrs = resolveComponentVisualRules(visual, {
  attributes: {},
  properties: { running: true, mode: 'auto' },
})

assert.equal(resolvedDefault.layers[0]?.kind, 'vector')
assert.equal(resolvedOverride.layers[0]?.kind, 'vector')
assert.equal(resolvedMissingAttrs.layers[0]?.kind, 'vector')
if (
  resolvedDefault.layers[0]?.kind === 'vector' &&
  resolvedOverride.layers[0]?.kind === 'vector' &&
  resolvedMissingAttrs.layers[0]?.kind === 'vector'
) {
  assert.equal(resolvedDefault.layers[0].style?.fill, '#10b981')
  assert.equal(resolvedOverride.layers[0].style?.fill, '#7c3aed')
  assert.equal(resolvedMissingAttrs.layers[0].style?.fill, '#64748b')
}

console.log(
  'Component authoring lifecycle check passed: local draft/ready transitions, capability gate, category/draft-type validation, M9 preview Attribute/Property normalization, and Attribute-sourced preview rule resolution verified.',
)
