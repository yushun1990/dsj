import assert from 'node:assert/strict'
import {
  readPersistedComponent,
  writePersistedComponent,
} from './pages-component-fixture-storage.mjs'
import {
  launchSmokeBrowser,
  openSmokePage,
  resolvePagesBaseUrl,
} from './pages-smoke-harness.mjs'

const ANIMATION_CASES = {
  move: {
    layerId: 'move-animation-smoke-layer',
    layerName: 'Move Animation Smoke Rect',
    propertyKey: 'running',
    propertyTitle: 'Running',
    layer: {
      transform: { x: 160, y: 120, width: 100, height: 30, rotation: 0, scaleX: 1, scaleY: 1 },
      visible: true,
      opacity: 1,
      style: { fill: '#0f766e', stroke: '#134e4a', strokeWidth: 2 },
    },
    animation: {
      id: 'move-animation-smoke',
      kind: 'move',
      enabled: true,
      deltaXPerIteration: 120,
      deltaYPerIteration: 40,
      timing: { durationMs: 900, delayMs: 30, iterations: 'infinite', direction: 'alternate', easing: 'ease-in-out' },
    },
    expectedBase: { x: 160, y: 120, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, visible: true },
    expectedFields: { deltaXPerIteration: 120, deltaYPerIteration: 40 },
    sampleMode: 'pair',
  },
  scale: {
    layerId: 'scale-animation-smoke-layer',
    layerName: 'Scale Animation Smoke Rect',
    propertyKey: 'running',
    propertyTitle: 'Running',
    layer: {
      transform: { x: 220, y: 150, width: 110, height: 36, rotation: 0, scaleX: 1, scaleY: 1 },
      visible: true,
      opacity: 1,
      style: { fill: '#7c3aed', stroke: '#4c1d95', strokeWidth: 2 },
    },
    animation: {
      id: 'scale-animation-smoke',
      kind: 'scale',
      enabled: true,
      scaleXMultiplier: 1.8,
      scaleYMultiplier: 0.6,
      timing: { durationMs: 800, delayMs: 20, iterations: 'infinite', direction: 'alternate', easing: 'ease-in-out' },
    },
    expectedBase: { x: 220, y: 150, rotation: 0, scaleX: 1, scaleY: 1, opacity: 1, visible: true },
    expectedFields: { scaleXMultiplier: 1.8, scaleYMultiplier: 0.6 },
    sampleMode: 'pair',
  },
  fade: {
    layerId: 'fade-animation-smoke-layer',
    layerName: 'Fade Animation Smoke Rect',
    propertyKey: 'running',
    propertyTitle: 'Running',
    layer: {
      transform: { x: 220, y: 150, width: 110, height: 36, rotation: 0, scaleX: 1, scaleY: 1 },
      visible: true,
      opacity: 0.8,
      style: { fill: '#0891b2', stroke: '#164e63', strokeWidth: 2 },
    },
    animation: {
      id: 'fade-animation-smoke',
      kind: 'fade',
      enabled: true,
      opacityMultiplier: 0.1,
      timing: { durationMs: 800, delayMs: 20, iterations: 'infinite', direction: 'alternate', easing: 'ease-in-out' },
    },
    expectedBase: { x: 220, y: 150, rotation: 0, scaleX: 1, scaleY: 1, opacity: 0.8, visible: true },
    expectedFields: { opacityMultiplier: 0.1 },
    sampleMode: 'pair',
  },
  blink: {
    layerId: 'blink-animation-smoke-layer',
    layerName: 'Blink Animation Smoke Lamp',
    propertyKey: 'alarm',
    propertyTitle: 'Alarm',
    layer: {
      transform: { x: 220, y: 150, width: 110, height: 36, rotation: 0, scaleX: 1, scaleY: 1 },
      visible: true,
      opacity: 0.9,
      style: { fill: '#dc2626', stroke: '#7f1d1d', strokeWidth: 2 },
    },
    animation: {
      id: 'blink-animation-smoke',
      kind: 'blink',
      enabled: true,
      timing: { durationMs: 500, delayMs: 20, iterations: 'infinite', direction: 'normal', easing: 'linear' },
    },
    expectedBase: { x: 220, y: 150, rotation: 0, scaleX: 1, scaleY: 1, opacity: 0.9, visible: true },
    expectedFields: {},
    sampleMode: 'burst',
  },
}

function parseRequestedKinds() {
  const flagIndex = process.argv.indexOf('--kinds')
  if (flagIndex === -1) return Object.keys(ANIMATION_CASES)
  const raw = process.argv[flagIndex + 1] ?? ''
  const kinds = raw.split(',').map((item) => item.trim()).filter(Boolean)
  for (const kind of kinds) {
    if (!(kind in ANIMATION_CASES)) {
      throw new Error(`Unsupported animation smoke kind: ${kind}`)
    }
  }
  return kinds.length > 0 ? kinds : Object.keys(ANIMATION_CASES)
}

async function readSceneCanvasDataUrl(page) {
  const canvas = page.locator('.konvajs-content canvas').first()
  await canvas.waitFor()
  return canvas.evaluate((element) => element.toDataURL())
}

async function sampleCanvasFrames(page, count, intervalMs) {
  const frames = []
  for (let index = 0; index < count; index += 1) {
    frames.push(await readSceneCanvasDataUrl(page))
    if (index < count - 1) await page.waitForTimeout(intervalMs)
  }
  return frames
}

async function clearLayerSelection(page) {
  const stage = page.locator('.component-artboard .konvajs-content').first()
  const box = await stage.boundingBox()
  assert.ok(box, 'component stage must be measurable for blank-canvas selection clearing')
  await page.mouse.click(box.x + box.width * 0.95, box.y + box.height * 0.95)
  await page.locator('.component-canvas-status .status-selection')
    .getByText('未选择图层', { exact: true })
    .waitFor()
}

async function seedAnimationFixture(page, spec) {
  const { document: entry } = await readPersistedComponent(page)
  entry.definition.properties = {
    ...entry.definition.properties,
    [spec.propertyKey]: {
      title: spec.propertyTitle,
      kind: 'boolean',
      defaultValue: false,
      bindable: true,
    },
  }
  entry.visual.layers = entry.visual.layers.filter((layer) => layer.id !== spec.layerId)
  entry.visual.animations = (entry.visual.animations ?? []).filter(
    (animation) => animation.layerId !== spec.layerId,
  )
  entry.visual.layers.push({
    id: spec.layerId,
    name: spec.layerName,
    kind: 'vector',
    parentId: null,
    primitive: 'rect',
    ...spec.layer,
  })
  entry.visual.animations.push({
    ...spec.animation,
    layerId: spec.layerId,
    activation: {
      kind: 'property',
      propertyKey: spec.propertyKey,
      operator: 'equals',
      compareValue: true,
    },
  })
  await writePersistedComponent(page, entry)
}

async function readPersistedAnimationState(page, spec) {
  const { document: entry } = await readPersistedComponent(page)
  const layer = entry?.visual?.layers?.find((candidate) => candidate.id === spec.layerId)
  const animation = entry?.visual?.animations?.find(
    (candidate) => candidate.layerId === spec.layerId && candidate.kind === spec.animation.kind,
  )
  return {
    base: {
      x: layer?.transform?.x ?? null,
      y: layer?.transform?.y ?? null,
      rotation: layer?.transform?.rotation ?? null,
      scaleX: layer?.transform?.scaleX ?? null,
      scaleY: layer?.transform?.scaleY ?? null,
      opacity: layer?.opacity ?? null,
      visible: layer?.visible ?? null,
    },
    animation: animation ?? null,
  }
}

async function runCase(browser, baseUrl, kind) {
  const spec = ANIMATION_CASES[kind]
  const componentUrl = `${baseUrl}#/components/new`
  const { context, page, pageErrors } = await openSmokePage(browser, {
    viewport: { width: 1440, height: 1000 },
  })

  try {
    console.log(`Opening Component Editor ${kind} animation smoke: ${componentUrl}`)
    await page.goto(componentUrl, { waitUntil: 'networkidle' })
    await page.locator('.studio-shell.component-studio-shell').waitFor()

    await page.locator('.component-palette-item[aria-label="文本"]').dblclick()
    await page.locator('.component-layer-row', { hasText: 'txt_1' }).first().waitFor()

    await page.getByRole('button', { name: '保存' }).click()
    await page.waitForFunction(() => window.location.hash !== '#/components/new')

    await seedAnimationFixture(page, spec)

    await page.reload({ waitUntil: 'networkidle' })
    await page.locator('.studio-shell.component-studio-shell').waitFor()
    await clearLayerSelection(page)

    const authored = await readPersistedAnimationState(page, spec)
    assert.deepEqual(authored.base, spec.expectedBase, `${kind} authoring must keep base layer state`)
    assert.equal(authored.animation?.kind, spec.animation.kind, `${kind} persists kind`)
    for (const [field, expectedValue] of Object.entries(spec.expectedFields)) {
      assert.equal(authored.animation?.[field], expectedValue, `${kind} persists ${field}`)
    }
    assert.deepEqual(authored.animation?.timing, spec.animation.timing, `${kind} persists timing`)
    assert.deepEqual(
      authored.animation?.activation,
      {
        kind: 'property',
        propertyKey: spec.propertyKey,
        operator: 'equals',
        compareValue: true,
      },
      `${kind} persists property activation`,
    )

    await page.reload({ waitUntil: 'networkidle' })
    await page.locator('.studio-shell.component-studio-shell').waitFor()
    await clearLayerSelection(page)

    if (spec.sampleMode === 'burst') {
      const designFrames = await sampleCanvasFrames(page, 3, 180)
      assert.equal(new Set(designFrames).size, 1, `design mode must remain static with authored ${kind}`)

      await page.getByRole('button', { name: '预览' }).click()
      await page.waitForTimeout(100)
      const inactiveFrames = await sampleCanvasFrames(page, 4, 180)
      assert.equal(new Set(inactiveFrames).size, 1, `property=false must keep authored ${kind} inactive`)

      await page.getByRole('button', { name: 'Coding 开发', exact: true }).click()
      await page.locator('.component-preview-values .ui-checkbox').click()
      await page.waitForTimeout(80)
      await page.getByRole('button', { name: '图形化设计', exact: true }).click()
      await page.waitForTimeout(120)
      const activeFrames = await sampleCanvasFrames(page, 5, 160)
      assert.ok(new Set(activeFrames).size > 1, `property=true must visibly activate authored ${kind}`)
    } else {
      const designFrameA = await readSceneCanvasDataUrl(page)
      await page.waitForTimeout(250)
      const designFrameB = await readSceneCanvasDataUrl(page)
      assert.equal(designFrameA, designFrameB, `design mode must remain static with authored ${kind}`)

      await page.getByRole('button', { name: '预览' }).click()
      await page.waitForTimeout(120)
      const inactiveFrameA = await readSceneCanvasDataUrl(page)
      await page.waitForTimeout(260)
      const inactiveFrameB = await readSceneCanvasDataUrl(page)
      assert.equal(inactiveFrameA, inactiveFrameB, `property=false must keep authored ${kind} inactive`)

      await page.getByRole('button', { name: 'Coding 开发', exact: true }).click()
      await page.locator('.component-preview-values .ui-checkbox').click()
      await page.waitForTimeout(120)
      await page.getByRole('button', { name: '图形化设计', exact: true }).click()
      await page.waitForTimeout(120)
      const activeFrameA = await readSceneCanvasDataUrl(page)
      await page.waitForTimeout(300)
      const activeFrameB = await readSceneCanvasDataUrl(page)
      assert.notEqual(activeFrameA, activeFrameB, `property=true must visibly activate authored ${kind}`)
    }

    const persistedAfterPreview = await readPersistedAnimationState(page, spec)
    assert.deepEqual(
      persistedAfterPreview.base,
      spec.expectedBase,
      `${kind} preview frames must not mutate persisted layer state`,
    )
    assert.deepEqual(pageErrors, [], `${kind} browser page errors: ${pageErrors.join(' | ')}`)
    console.log(`Animation smoke passed [${kind}]: persisted cleanly and previewed through transient runtime overlays.`)
  } finally {
    await context.close()
  }
}

const baseUrl = resolvePagesBaseUrl()
const kinds = parseRequestedKinds()
const { browser } = await launchSmokeBrowser()

try {
  for (const kind of kinds) {
    await runCase(browser, baseUrl, kind)
  }
  console.log(`Consolidated animation smoke passed for [${kinds.join(', ')}].`)
} finally {
  await browser.close()
}
