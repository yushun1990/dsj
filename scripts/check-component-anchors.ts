import assert from 'node:assert/strict'
import {
  createDefaultPropsFromDefinition,
  type ComponentDefinition,
} from '../src/component-system/definition'
import type { ComponentRegistration } from '../src/component-system/registration'
import type { ComponentRenderer } from '../src/component-system/renderer'
import { ComponentRegistry } from '../src/component-system/registry'
import { assertComponentDefinition } from '../src/component-system/validation'
import {
  COMPONENT_VISUAL_VERSION,
  type ComponentVisualDefinition,
} from '../src/component-system/visual'
import {
  ANCHOR_EDGE_PRESETS,
  addFourSideAnchors,
  clampNormalizedAnchorCoord,
  createDefaultVisualAnchor,
  inferAnchorOutwardVector,
  moveAnchorById,
  nextUniqueAnchorId,
  normalizedToPixelAnchorPosition,
  nudgeAnchorById,
  pixelToNormalizedAnchorPosition,
  updateAnchorAtIndex,
} from '../src/features/component-library/component-anchors'
import {
  COMPONENT_PACKAGE_VERSION,
  parseComponentLibraryDocument,
  serializeComponentLibraryDocument,
  type ComponentLibraryEntry,
} from '../src/features/component-library/component-document'
import {
  createDistributableComponentPackage,
  parseDistributableComponentPackageDocument,
  serializeDistributableComponentPackage,
} from '../src/features/component-library/distributable-component-package'
import { inspectPortableUserComponentCapability } from '../src/features/component-library/portable-user-component-capability'
import { createUserComponentActivationController } from '../src/features/component-library/runtime-activation-core'
import { parseSceneDocumentWithRegistry } from '../src/scene/validation-core'

const dummyRenderer = (() => null) as unknown as ComponentRenderer

// 1. Normalized coordinate clamping & rounding
assert.equal(clampNormalizedAnchorCoord(-0.5), 0)
assert.equal(clampNormalizedAnchorCoord(1.8), 1)
assert.equal(clampNormalizedAnchorCoord(Number.NaN), 0)
assert.equal(clampNormalizedAnchorCoord(Number.POSITIVE_INFINITY), 0)
assert.equal(clampNormalizedAnchorCoord(0.333333), 0.333)

// 2. Outward normal inference on cardinal edges, interior, and corners
assert.deepEqual(inferAnchorOutwardVector({ x: 0, y: 0.5 }), { x: -1, y: 0 })
assert.deepEqual(inferAnchorOutwardVector({ x: 1, y: 0.5 }), { x: 1, y: 0 })
assert.deepEqual(inferAnchorOutwardVector({ x: 0.5, y: 0 }), { x: 0, y: -1 })
assert.deepEqual(inferAnchorOutwardVector({ x: 0.5, y: 1 }), { x: 0, y: 1 })
assert.deepEqual(inferAnchorOutwardVector({ x: 0, y: 0 }), { x: -1, y: -1 })
assert.deepEqual(inferAnchorOutwardVector({ x: 1, y: 1 }), { x: 1, y: 1 })
assert.deepEqual(inferAnchorOutwardVector({ x: 0.25, y: 0.5 }), { x: -1, y: 0 })

// 3. Pixel <-> normalized conversion with optional 0.05 snap and clamping
assert.deepEqual(
  pixelToNormalizedAnchorPosition({ x: 100, y: 50 }, { width: 200, height: 100 }),
  { x: 0.5, y: 0.5 },
)
assert.deepEqual(
  pixelToNormalizedAnchorPosition({ x: -20, y: 240 }, { width: 200, height: 100 }),
  { x: 0, y: 1 },
)
assert.deepEqual(
  pixelToNormalizedAnchorPosition(
    { x: 47, y: 73 },
    { width: 200, height: 100 },
    { snapStep: 0.05 },
  ),
  { x: 0.25, y: 0.75 },
)
assert.deepEqual(
  normalizedToPixelAnchorPosition({ x: 0.25, y: 0.75 }, { width: 200, height: 100 }),
  { x: 50, y: 75 },
)

// 4. Default anchor creation cycles unused edges without stacking, then falls back cleanly
assert.equal(nextUniqueAnchorId('inlet', [{ id: 'inlet' }, { id: 'inlet_1' }]), 'inlet_2')
let sequential = [createDefaultVisualAnchor([])]
sequential = [...sequential, createDefaultVisualAnchor(sequential)]
sequential = [...sequential, createDefaultVisualAnchor(sequential)]
sequential = [...sequential, createDefaultVisualAnchor(sequential)]
sequential = [...sequential, createDefaultVisualAnchor(sequential)]
assert.deepEqual(
  sequential.map((anchor) => anchor.id),
  ['right', 'left', 'top', 'bottom', 'anchor'],
)
assert.deepEqual(sequential[0]?.position, ANCHOR_EDGE_PRESETS.right.position)
assert.deepEqual(sequential[1]?.position, ANCHOR_EDGE_PRESETS.left.position)

// 5. Four-side preset helper preserves existing anchors and is idempotent
const customInlet = createDefaultVisualAnchor([], 'left')
const customNamed = updateAnchorAtIndex([customInlet], 0, {
  id: 'inlet',
  title: '入口',
  role: 'target',
  kinds: ['pipe', '  fluid  ', ''],
})
assert.equal(customNamed.ok, true)
if (!customNamed.ok) throw new Error('expected valid anchor update')
assert.deepEqual(customNamed.anchors[0]?.kinds, ['pipe', 'fluid'])

const withFourSides = addFourSideAnchors(customNamed.anchors)
assert.deepEqual(
  withFourSides.map((anchor) => anchor.id),
  ['inlet', 'top', 'right', 'bottom', 'left'],
)
const idempotentFourSides = addFourSideAnchors(withFourSides)
assert.equal(idempotentFourSides.length, withFourSides.length)

// 6. Malformed & duplicate ID validation fails closed; clamping & safe snapRadius
const emptyIdResult = updateAnchorAtIndex(withFourSides, 0, { id: '   ' })
assert.equal(emptyIdResult.ok, false)

const invalidIdResult = updateAnchorAtIndex(withFourSides, 0, { id: 'bad id with space' })
assert.equal(invalidIdResult.ok, false)

const duplicateIdResult = updateAnchorAtIndex(withFourSides, 0, { id: 'right' })
assert.equal(duplicateIdResult.ok, false)

const missingIndexResult = updateAnchorAtIndex(withFourSides, 99, { title: 'nope' })
assert.equal(missingIndexResult.ok, false)

const clampedResult = updateAnchorAtIndex(withFourSides, 2, {
  position: { x: 1.5, y: -0.2 },
  snapRadius: -10,
  role: 'source',
})
assert.equal(clampedResult.ok, true)
if (!clampedResult.ok) throw new Error('expected clamped anchor update to succeed')
assert.deepEqual(clampedResult.anchors[2]?.position, { x: 1, y: 0 })
assert.equal(clampedResult.anchors[2]?.snapRadius, 24)
assert.equal(clampedResult.anchors[2]?.role, 'source')

// 7. Canvas drag move & keyboard nudge helpers
const moved = moveAnchorById(clampedResult.anchors, 'right', { x: 0.5, y: 1 })
assert.equal(moved.changed, true)
const movedRight = moved.anchors.find((anchor) => anchor.id === 'right')
assert.deepEqual(movedRight?.position, { x: 0.5, y: 1 })
assert.deepEqual(movedRight?.outward, { x: 0, y: 1 })

const movedSamePos = moveAnchorById(moved.anchors, 'right', { x: 0.5, y: 1 })
assert.equal(movedSamePos.changed, false)

const nudged = nudgeAnchorById(moved.anchors, 'right', -0.05, 0)
assert.equal(nudged.changed, true)
assert.deepEqual(
  nudged.anchors.find((anchor) => anchor.id === 'right')?.position,
  { x: 0.45, y: 1 },
)

const nudgedAgainstEdge = nudgeAnchorById(moved.anchors, 'right', 0, 0.05)
assert.equal(nudgedAgainstEdge.changed, false)

const movedPreservingOutward = moveAnchorById(
  moved.anchors,
  'right',
  { x: 0.2, y: 0.2 },
  { autoOutward: false },
)
assert.deepEqual(
  movedPreservingOutward.anchors.find((anchor) => anchor.id === 'right')?.outward,
  { x: 0, y: 1 },
)

// 8. Production schema, local persistence, portable capability, distributable
//    package, and Scene v8 connection validation round-trip
const definition: ComponentDefinition = {
  type: 'custom.anchor.pump',
  title: 'Anchor Pump',
  category: '自定义',
  description: 'Component with authored visual anchors',
  size: {
    defaultWidth: 120,
    defaultHeight: 80,
    minWidth: 40,
    minHeight: 40,
  },
  attributes: {},
  properties: {
    running: {
      title: '运行',
      kind: 'boolean',
      defaultValue: false,
      bindable: true,
    },
  },
  actions: {},
  events: {},
  anchors: [
    {
      id: 'inlet',
      title: '入口',
      position: { x: 0, y: 0.5 },
      outward: { x: -1, y: 0 },
      snapRadius: 24,
      role: 'target',
      kinds: ['pipe'],
    },
    {
      id: 'outlet',
      title: '出口',
      position: { x: 1, y: 0.5 },
      outward: { x: 1, y: 0 },
      snapRadius: 24,
      role: 'source',
      kinds: ['pipe'],
    },
  ],
}

assert.doesNotThrow(() => assertComponentDefinition(definition))

// Visual anchors do not alter portable capability boundaries
const capability = inspectPortableUserComponentCapability(definition)
assert.equal(capability.activatable, true)
assert.deepEqual(capability.actionKeys, [])
assert.deepEqual(capability.eventKeys, [])

const visual: ComponentVisualDefinition = {
  version: COMPONENT_VISUAL_VERSION,
  mode: 'composite',
  designSize: { width: 120, height: 80 },
  layers: [
    {
      id: 'body',
      name: '泵体',
      kind: 'vector',
      parentId: null,
      visible: true,
      opacity: 1,
      transform: { x: 10, y: 10, width: 100, height: 60, rotation: 0, scaleX: 1, scaleY: 1 },
      primitive: 'rect',
      style: { fill: '#38bdf8', stroke: '#0284c7', strokeWidth: 2 },
    },
  ],
  rules: [],
  animations: [],
}

const entry: ComponentLibraryEntry = {
  version: COMPONENT_PACKAGE_VERSION,
  id: 'component-anchor-pump',
  definition,
  visual,
  status: 'ready',
  implementationDraft: '',
  updatedAt: '2026-12-07T00:00:00.000Z',
  builtIn: false,
}

const serializedLocal = serializeComponentLibraryDocument(entry)
const parsedLocal = parseComponentLibraryDocument(serializedLocal)
assert.ok(parsedLocal, 'local component document with anchors must parse')
assert.deepEqual(parsedLocal.definition.anchors, definition.anchors)

const distributable = createDistributableComponentPackage(entry)
const serializedDist = serializeDistributableComponentPackage(distributable)
const parsedDist = parseDistributableComponentPackageDocument(serializedDist)
assert.ok(parsedDist, 'distributable component package with anchors must parse')
assert.deepEqual(parsedDist.definition.anchors, definition.anchors)

// Scoped Scene v8 validation against activated custom component anchors
const registry = new ComponentRegistry([])
const activation = createUserComponentActivationController({
  registry,
  builtInRegistrations: [],
  createRegistration: (candidate): ComponentRegistration => ({
    definition: candidate.definition,
    renderer: dummyRenderer,
    createDefaultProps: () => createDefaultPropsFromDefinition(candidate.definition),
  }),
}).replace([entry])
assert.deepEqual(activation.activeTypes, ['custom.anchor.pump'])
assert.deepEqual(activation.diagnostics, [])

const validScene = {
  version: 8,
  id: 'scene-anchor-check',
  name: 'Anchor Connection Check',
  width: 800,
  height: 600,
  background: '#0f172a',
  nodes: [
    {
      id: 'pump-a',
      type: 'custom.anchor.pump',
      name: 'Pump A',
      parentId: null,
      visible: true,
      locked: false,
      transform: { x: 80, y: 120, width: 120, height: 80, rotation: 0 },
      attributes: {},
      propertyFallbacks: { running: true },
      bindings: [],
      behaviors: [],
      scadaSemantics: null,
    },
    {
      id: 'pump-b',
      type: 'custom.anchor.pump',
      name: 'Pump B',
      parentId: null,
      visible: true,
      locked: false,
      transform: { x: 320, y: 120, width: 120, height: 80, rotation: 0 },
      attributes: {},
      propertyFallbacks: { running: false },
      bindings: [],
      behaviors: [],
      scadaSemantics: null,
    },
  ],
  connections: [
    {
      id: 'pipe-1',
      name: '主管路',
      source: { nodeId: 'pump-a', anchorId: 'outlet' },
      target: { nodeId: 'pump-b', anchorId: 'inlet' },
      routing: 'orthogonal',
      style: { stroke: '#38bdf8', strokeWidth: 3, dash: 'solid' },
    },
  ],
}

const parsedScene = parseSceneDocumentWithRegistry(JSON.stringify(validScene), registry)
assert.equal(parsedScene.connections.length, 1)
assert.equal(parsedScene.connections[0]?.source.anchorId, 'outlet')
assert.equal(parsedScene.connections[0]?.target.anchorId, 'inlet')

const invalidAnchorScene = {
  ...validScene,
  connections: [
    {
      ...validScene.connections[0]!,
      target: { nodeId: 'pump-b', anchorId: 'nonexistent_anchor' },
    },
  ],
}
assert.throws(
  () => parseSceneDocumentWithRegistry(JSON.stringify(invalidAnchorScene), registry),
  /不存在的视觉锚点/,
)

console.log('Component visual anchors check passed.')
