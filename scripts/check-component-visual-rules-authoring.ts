import assert from 'node:assert/strict'
import {
  assertComponentVisualAnimations,
  evaluateVisualAnimations,
} from '../src/component-system/animations'
import type { ComponentDefinition } from '../src/component-system/definition'
import {
  serializeManagedSvgDataUrl,
  type ManagedSvgDocument,
} from '../src/component-system/managedSvg'
import { findManagedSvgElement, getManagedSvgElementAttribute } from '../src/component-system/managedSvgAuthoring'
import {
  COMPONENT_VISUAL_VERSION,
  type ComponentVisualDefinition,
} from '../src/component-system/visual'
import {
  assertComponentVisualRules,
  resolveComponentVisualRules,
} from '../src/component-system/visualRules'
import {
  COMPONENT_PACKAGE_VERSION,
  parseComponentLibraryDocument,
  serializeComponentLibraryDocument,
  type ComponentLibraryEntry,
} from '../src/features/component-library/component-document'
import { reconcileVisualPropertyReferences } from '../src/features/component-library/component-property-references'
import {
  appendVisualAnimation,
  appendVisualRule,
  compatibleRuleValueSources,
  moveVisualRuleInLayer,
  removeVisualAnimationFromVisual,
  removeVisualRuleFromVisual,
  ruleOperatorOptionsForProperty,
  setVisualRuleValueSourceMode,
  updateVisualAnimationActivationInVisual,
  updateVisualAnimationParamsInVisual,
  updateVisualAnimationTimingInVisual,
  updateVisualRuleInVisual,
} from '../src/features/component-library/component-visual-rules-authoring'
import {
  createDistributableComponentPackage,
  parseDistributableComponentPackageDocument,
  serializeDistributableComponentPackage,
} from '../src/features/component-library/distributable-component-package'
import { inspectPortableUserComponentCapability } from '../src/features/component-library/portable-user-component-capability'

const svgDocument: ManagedSvgDocument = {
  version: 1,
  root: {
    kind: 'element',
    tagName: 'svg',
    tagId: 'svg-tag-000001',
    attributes: [{ name: 'viewBox', value: '0 0 120 80' }],
    children: [
      {
        kind: 'element',
        tagName: 'rect',
        tagId: 'svg-tag-000002',
        authorRef: 'body',
        attributes: [
          { name: 'fill', value: '#64748b' },
          { name: 'height', value: '64' },
          { name: 'width', value: '104' },
          { name: 'x', value: '8' },
          { name: 'y', value: '8' },
        ],
        children: [],
      },
    ],
  },
}

const baseDefinition: ComponentDefinition = {
  type: 'custom.authoring.indicator',
  title: 'Authoring Indicator',
  category: '自定义',
  description: 'Declarative rules & animations authoring check',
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
    maxOpacity: {
      title: '最大透明度',
      kind: 'number',
      defaultValue: 0.75,
    },
  },
  properties: {
    running: {
      title: '运行状态',
      kind: 'boolean',
      defaultValue: false,
      bindable: true,
    },
    pressure: {
      title: '压力',
      kind: 'number',
      defaultValue: 10,
      bindable: true,
    },
    accentColor: {
      title: '动态色',
      kind: 'color',
      defaultValue: '#f59e0b',
      bindable: true,
    },
  },
  actions: {},
  events: {},
  anchors: [],
}

const baseVisual: ComponentVisualDefinition = {
  version: COMPONENT_VISUAL_VERSION,
  mode: 'composite',
  designSize: { width: 120, height: 80 },
  layers: [
    {
      id: 'rect-body',
      name: '阀体',
      kind: 'vector',
      parentId: null,
      visible: true,
      opacity: 1,
      transform: { x: 10, y: 10, width: 100, height: 60, rotation: 0, scaleX: 1, scaleY: 1 },
      primitive: 'rect',
      style: { fill: '#475569', stroke: '#1e293b', strokeWidth: 2 },
    },
    {
      id: 'svg-icon',
      name: '图标',
      kind: 'svg',
      parentId: null,
      visible: true,
      opacity: 1,
      transform: { x: 20, y: 15, width: 80, height: 50, rotation: 0, scaleX: 1, scaleY: 1 },
      assetRef: serializeManagedSvgDataUrl(svgDocument),
      document: svgDocument,
      style: { fit: 'contain' },
    },
  ],
  rules: [],
  animations: [],
}

// 1. Operator options adapt to property kind
assert.equal(ruleOperatorOptionsForProperty(baseDefinition.properties.running!).length, 2)
assert.equal(ruleOperatorOptionsForProperty(baseDefinition.properties.pressure!).length, 6)

// 2. Creating a rule with 0 properties fails closed as no-op
const emptyPropDef: ComponentDefinition = { ...baseDefinition, properties: {} }
assert.equal(appendVisualRule(emptyPropDef, baseVisual, 'rect-body'), baseVisual)

// 3. Vector rule creation defaults to boolean flipped compareValue + style.fill,
//    then switches to M9 Attribute valueSource and resolves cleanly at runtime.
let visual = appendVisualRule(baseDefinition, baseVisual, 'rect-body')
assert.equal(visual.rules?.length, 1)
const rule1 = visual.rules![0]!
assert.equal(rule1.id, 'rule1')
assert.equal(rule1.propertyKey, 'running')
assert.equal(rule1.compareValue, true)
assert.equal(rule1.target, 'style.fill')
assert.doesNotThrow(() => assertComponentVisualRules(baseDefinition, visual))

const fillSources = compatibleRuleValueSources(baseDefinition, baseVisual.layers[0]!, 'style.fill')
assert.deepEqual(
  fillSources.attributes.map(([key]) => key),
  ['runningColor'],
  'number Attribute must be filtered out of string color target sources',
)
assert.deepEqual(
  fillSources.properties.map(([key]) => key),
  ['accentColor'],
)

visual = setVisualRuleValueSourceMode(baseDefinition, visual, 'rule1', 'attribute')
assert.deepEqual(visual.rules![0]?.valueSource, { namespace: 'attribute', key: 'runningColor' })
assert.doesNotThrow(() => assertComponentVisualRules(baseDefinition, visual))

const resolvedAttr = resolveComponentVisualRules(visual, {
  attributes: { runningColor: '#10b981', maxOpacity: 0.75 },
  properties: { running: true, pressure: 10, accentColor: '#f59e0b' },
})
assert.equal(
  resolvedAttr.layers[0]?.kind === 'vector' ? resolvedAttr.layers[0].style?.fill : null,
  '#10b981',
)

// 4. Add second numeric rule on same layer, test operator coercion + layer reordering
visual = appendVisualRule(baseDefinition, visual, 'rect-body')
visual = updateVisualRuleInVisual(baseDefinition, visual, 'rule2', {
  propertyKey: 'pressure',
  operator: 'greaterOrEqual',
  compareValue: 50,
  target: 'opacity',
})
visual = setVisualRuleValueSourceMode(baseDefinition, visual, 'rule2', 'attribute')
assert.deepEqual(visual.rules![1]?.valueSource, { namespace: 'attribute', key: 'maxOpacity' })

// Switching pressure back to boolean running must reset numeric operator to equals
const switchedProp = updateVisualRuleInVisual(baseDefinition, visual, 'rule2', {
  propertyKey: 'running',
})
assert.equal(switchedProp.rules![1]?.operator, 'equals')
assert.equal(switchedProp.rules![1]?.compareValue, true)

// Reordering rule2 above rule1 within rect-body
const reordered = moveVisualRuleInLayer(visual, 'rule2', 'up')
assert.deepEqual(reordered.rules?.map((rule) => rule.id), ['rule2', 'rule1'])
const restoredOrder = moveVisualRuleInLayer(reordered, 'rule2', 'down')
assert.deepEqual(restoredOrder.rules?.map((rule) => rule.id), ['rule1', 'rule2'])

// 5. Managed SVG tag targeting + live evaluation + scope switching
visual = appendVisualRule(baseDefinition, visual, 'svg-icon', 'svg-tag-000002')
const svgRule = visual.rules!.find((rule) => rule.id === 'rule3')
assert.ok(svgRule)
assert.equal(svgRule.svgTagId, 'svg-tag-000002')
assert.equal(svgRule.target, 'style.fill')
visual = updateVisualRuleInVisual(baseDefinition, visual, 'rule3', { value: '#dc2626' })
assert.doesNotThrow(() => assertComponentVisualRules(baseDefinition, visual))

const resolvedSvg = resolveComponentVisualRules(visual, {
  attributes: { runningColor: '#10b981', maxOpacity: 0.75 },
  properties: { running: true, pressure: 60, accentColor: '#f59e0b' },
})
const svgLayer = resolvedSvg.layers[1]
assert.equal(svgLayer?.kind, 'svg')
if (svgLayer?.kind === 'svg' && svgLayer.document) {
  const rectEl = findManagedSvgElement(svgLayer.document, 'svg-tag-000002')
  assert.equal(rectEl ? getManagedSvgElementAttribute(rectEl, 'fill') : null, '#dc2626')
}

// Switching svg rule scope back to whole layer clears svgTagId and picks valid layer target
const wholeLayerSvg = updateVisualRuleInVisual(baseDefinition, visual, 'rule3', {
  svgTagId: undefined,
})
assert.equal(wholeLayerSvg.rules!.find((rule) => rule.id === 'rule3')?.svgTagId, undefined)
assert.doesNotThrow(() => assertComponentVisualRules(baseDefinition, wholeLayerSvg))

// 6. Attribute reference reconciliation (rename, kind change, delete) keeps documents saveable
const renamedAttrDef: ComponentDefinition = {
  ...baseDefinition,
  attributes: {
    activeFillColor: { ...baseDefinition.attributes.runningColor!, title: 'activeFillColor' },
    maxOpacity: { ...baseDefinition.attributes.maxOpacity! },
  },
}
const reconciledRename = reconcileVisualPropertyReferences(
  baseDefinition,
  renamedAttrDef,
  visual,
  { previousKey: 'runningColor', nextKey: 'activeFillColor', namespace: 'attribute' },
)
assert.deepEqual(reconciledRename.rules![0]?.valueSource, {
  namespace: 'attribute',
  key: 'activeFillColor',
})
assert.doesNotThrow(() => assertComponentVisualRules(renamedAttrDef, reconciledRename))

const incompatibleAttrDef: ComponentDefinition = {
  ...baseDefinition,
  attributes: {
    runningColor: { title: '运行数值', kind: 'number', defaultValue: 42 },
    maxOpacity: { ...baseDefinition.attributes.maxOpacity! },
  },
}
const reconciledIncompatible = reconcileVisualPropertyReferences(
  baseDefinition,
  incompatibleAttrDef,
  visual,
)
assert.equal(
  reconciledIncompatible.rules?.some((rule) => rule.id === 'rule1'),
  false,
  'changing Attribute kind to incompatible number must remove dangling color valueSource rule',
)
assert.doesNotThrow(() => assertComponentVisualRules(incompatibleAttrDef, reconciledIncompatible))

const deletedAttrDef: ComponentDefinition = {
  ...baseDefinition,
  attributes: { maxOpacity: { ...baseDefinition.attributes.maxOpacity! } },
}
const reconciledDeleted = reconcileVisualPropertyReferences(baseDefinition, deletedAttrDef, visual)
assert.equal(reconciledDeleted.rules?.some((rule) => rule.id === 'rule1'), false)
assert.doesNotThrow(() => assertComponentVisualRules(deletedAttrDef, reconciledDeleted))

// 7. All 5 animation kinds: creation, timing validation, parameter guards, activation, removal
for (const kind of ['spin', 'move', 'scale', 'fade', 'blink'] as const) {
  visual = appendVisualAnimation(visual, 'rect-body', kind)
}
assert.equal(visual.animations.length, 5)
assert.doesNotThrow(() => assertComponentVisualAnimations(baseDefinition, visual))

// Timing guards ignore invalid non-positive duration / negative delay / non-integer iterations
visual = updateVisualAnimationTimingInVisual(visual, 'animation1', {
  durationMs: -200,
  delayMs: -10,
  iterations: 0,
})
assert.equal(visual.animations[0]?.timing.durationMs, 1000)
assert.equal(visual.animations[0]?.timing.delayMs, 0)
assert.equal(visual.animations[0]?.timing.iterations, 'infinite')

visual = updateVisualAnimationTimingInVisual(visual, 'animation1', {
  durationMs: 800,
  delayMs: 50,
  iterations: 3,
  direction: 'alternate',
  easing: 'ease-in-out',
})
assert.deepEqual(visual.animations[0]?.timing, {
  durationMs: 800,
  delayMs: 50,
  iterations: 3,
  direction: 'alternate',
  easing: 'ease-in-out',
})

// Parameter guards keep scale > 0 and fade in [0..1]
visual = updateVisualAnimationParamsInVisual(visual, 'animation3', {
  scaleXMultiplier: -2,
  scaleYMultiplier: 1.5,
})
assert.equal(visual.animations[2]?.kind === 'scale' ? visual.animations[2].scaleXMultiplier : null, 1.2)
assert.equal(visual.animations[2]?.kind === 'scale' ? visual.animations[2].scaleYMultiplier : null, 1.5)

visual = updateVisualAnimationParamsInVisual(visual, 'animation4', {
  opacityMultiplier: 2.5,
})
assert.equal(visual.animations[3]?.kind === 'fade' ? visual.animations[3].opacityMultiplier : null, 0)

// Switch blink animation (animation5) to property activation and verify live evaluator
visual = updateVisualAnimationActivationInVisual(baseDefinition, visual, 'animation5', {
  kind: 'property',
  propertyKey: 'running',
  operator: 'greaterThan', // invalid for boolean -> coerced to equals
  compareValue: true,
})
assert.deepEqual(visual.animations[4]?.activation, {
  kind: 'property',
  propertyKey: 'running',
  operator: 'equals',
  compareValue: true,
})
assert.doesNotThrow(() => assertComponentVisualAnimations(baseDefinition, visual))

// Keep spin (animation1) + blink (animation5) and verify evaluation + removal
visual = removeVisualAnimationFromVisual(visual, 'animation2')
visual = removeVisualAnimationFromVisual(visual, 'animation3')
visual = removeVisualAnimationFromVisual(visual, 'animation4')
visual = removeVisualRuleFromVisual(visual, 'rule2')
assert.equal(visual.animations.length, 2)
assert.equal(visual.rules?.length, 2)

const blinkInactive = evaluateVisualAnimations(visual, { running: false, pressure: 10, accentColor: '#f59e0b' }, 450)
assert.equal(blinkInactive['rect-body']?.visible, undefined)
const blinkActiveHiddenHalf = evaluateVisualAnimations(visual, { running: true, pressure: 10, accentColor: '#f59e0b' }, 450)
assert.equal(blinkActiveHiddenHalf['rect-body']?.visible, false)

// 8. Complete local document & distributable v2 package round-trip + portable capability neutrality
assert.equal(inspectPortableUserComponentCapability(baseDefinition).activatable, true)
const entry: ComponentLibraryEntry = {
  version: COMPONENT_PACKAGE_VERSION,
  id: 'component-rules-animations-check',
  definition: baseDefinition,
  visual,
  status: 'ready',
  implementationDraft: '',
  updatedAt: '2026-12-07T00:00:00.000Z',
  builtIn: false,
}

const serializedLocal = serializeComponentLibraryDocument(entry)
const parsedLocal = parseComponentLibraryDocument(serializedLocal)
assert.ok(parsedLocal)
assert.deepEqual(parsedLocal.visual.rules, visual.rules)
assert.deepEqual(parsedLocal.visual.animations, visual.animations)

const dist = createDistributableComponentPackage(entry)
const serializedDist = serializeDistributableComponentPackage(dist)
const parsedDist = parseDistributableComponentPackageDocument(serializedDist)
assert.ok(parsedDist)
assert.deepEqual(parsedDist.visual.rules, visual.rules)
assert.deepEqual(parsedDist.visual.animations, visual.animations)

console.log('Component visual rules & animations authoring check passed.')
