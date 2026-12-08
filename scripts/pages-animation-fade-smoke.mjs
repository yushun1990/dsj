import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import {
  readPersistedComponent,
  writePersistedComponent,
} from './pages-component-fixture-storage.mjs'

const baseUrl = (process.env.SCADA_PAGES_URL ?? 'https://yushun1990.github.io/scada/').replace(/\/?$/, '/')
const componentUrl = `${baseUrl}#/components/new`
const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const page = await context.newPage()
const pageErrors = []
page.on('pageerror', (error) => pageErrors.push(error.message))

function layerRow(name) { return page.locator('.component-layer-row', { hasText: name }).first() }
async function readSceneCanvasDataUrl() {
  const canvas = page.locator('.konvajs-content canvas').first()
  await canvas.waitFor()
  return canvas.evaluate((element) => element.toDataURL())
}
async function clearLayerSelection() {
  const stage = page.locator('.component-artboard .konvajs-content').first()
  const box = await stage.boundingBox()
  assert.ok(box, 'component stage must be measurable for blank-canvas selection clearing')
  await page.mouse.click(box.x + box.width * 0.95, box.y + box.height * 0.95)
  await page.locator('.component-canvas-status .status-selection')
    .getByText('未选择图层', { exact: true })
    .waitFor()
}

async function seedFadeAnimationFixture() {
  const { document: entry } = await readPersistedComponent(page)
  entry.definition.properties = {
    ...entry.definition.properties,
    running: { title: 'Running', kind: 'boolean', defaultValue: false, bindable: true },
  }
  entry.visual.layers = entry.visual.layers.filter((layer) => layer.id !== 'fade-animation-smoke-layer')
  entry.visual.animations = (entry.visual.animations ?? []).filter((animation) => animation.layerId !== 'fade-animation-smoke-layer')
  entry.visual.layers.push({
    id: 'fade-animation-smoke-layer', name: 'Fade Animation Smoke Rect', kind: 'vector', parentId: null,
    transform: { x: 220, y: 150, width: 110, height: 36, rotation: 0, scaleX: 1, scaleY: 1 },
    visible: true, opacity: 0.8, primitive: 'rect',
    style: { fill: '#0891b2', stroke: '#164e63', strokeWidth: 2 },
  })
  // The dedicated animation authoring tab moved out of the inspector; seed the
  // declarative animation directly so the smoke keeps proving the persisted
  // model plus preview-only runtime overlay contract.
  entry.visual.animations.push({
    id: 'fade-animation-smoke',
    kind: 'fade',
    enabled: true,
    layerId: 'fade-animation-smoke-layer',
    opacityMultiplier: 0.1,
    timing: { durationMs: 800, delayMs: 20, iterations: 'infinite', direction: 'alternate', easing: 'ease-in-out' },
    activation: { kind: 'property', propertyKey: 'running', operator: 'equals', compareValue: true },
  })
  await writePersistedComponent(page, entry)
  return { opacity: 0.8, x: 220, y: 150, rotation: 0, scaleX: 1, scaleY: 1 }
}

async function readPersistedFadeState() {
  const { document: entry } = await readPersistedComponent(page)
  const layer = entry?.visual?.layers?.find((candidate) => candidate.id === 'fade-animation-smoke-layer')
  const fade = entry?.visual?.animations?.find((candidate) => candidate.layerId === 'fade-animation-smoke-layer' && candidate.kind === 'fade')
  return {
    x: layer?.transform?.x ?? null, y: layer?.transform?.y ?? null,
    rotation: layer?.transform?.rotation ?? null, scaleX: layer?.transform?.scaleX ?? null,
    scaleY: layer?.transform?.scaleY ?? null, opacity: layer?.opacity ?? null,
    fade: fade ?? null,
  }
}

try {
  console.log(`Opening deployed Component Editor fade animation smoke: ${componentUrl}`)
  await page.goto(componentUrl, { waitUntil: 'networkidle' })
  await page.locator('.studio-shell.component-studio-shell').waitFor()
  await page.locator('.component-palette-item[aria-label="文本"]').dblclick()
  await layerRow('txt_1').waitFor()
  await page.getByRole('button', { name: '保存' }).click()
  await page.waitForFunction(() => window.location.hash !== '#/components/new')
  const savedUrl = page.url()

  assert.deepEqual(await seedFadeAnimationFixture(), { opacity: 0.8, x: 220, y: 150, rotation: 0, scaleX: 1, scaleY: 1 }, 'fade fixture starts from stable persisted visual state')
  await page.reload({ waitUntil: 'networkidle' }); await page.locator('.studio-shell.component-studio-shell').waitFor()
  await clearLayerSelection()

  const authored = await readPersistedFadeState()
  assert.equal(authored.x, 220); assert.equal(authored.y, 150); assert.equal(authored.rotation, 0)
  assert.equal(authored.scaleX, 1); assert.equal(authored.scaleY, 1); assert.equal(authored.opacity, 0.8)
  assert.equal(authored.fade?.kind, 'fade'); assert.equal(authored.fade?.opacityMultiplier, 0.1)
  assert.equal(authored.fade?.timing?.durationMs, 800); assert.equal(authored.fade?.timing?.delayMs, 20)
  assert.equal(authored.fade?.timing?.iterations, 'infinite'); assert.equal(authored.fade?.timing?.direction, 'alternate')
  assert.equal(authored.fade?.timing?.easing, 'ease-in-out'); assert.equal(authored.fade?.activation?.kind, 'property')
  assert.equal(authored.fade?.activation?.propertyKey, 'running'); assert.equal(authored.fade?.activation?.compareValue, true)

  await page.reload({ waitUntil: 'networkidle' }); await page.locator('.studio-shell.component-studio-shell').waitFor(); await clearLayerSelection()
  const designFrameA = await readSceneCanvasDataUrl(); await page.waitForTimeout(250); const designFrameB = await readSceneCanvasDataUrl()
  assert.equal(designFrameA, designFrameB, 'design mode must remain static with authored fade')
  await page.getByRole('button', { name: '预览' }).click(); await page.waitForTimeout(120)
  const inactiveFrameA = await readSceneCanvasDataUrl(); await page.waitForTimeout(260); const inactiveFrameB = await readSceneCanvasDataUrl()
  assert.equal(inactiveFrameA, inactiveFrameB, 'property=false must keep authored fade inactive')
  // Preview values live on the Coding 开发 work page; toggle there, then
  // return to the canvas page to sample the animated frames.
  await page.getByRole('button', { name: 'Coding 开发', exact: true }).click()
  await page.locator('.component-preview-values .ui-checkbox').click(); await page.waitForTimeout(120)
  await page.getByRole('button', { name: '图形化设计', exact: true }).click(); await page.waitForTimeout(120)
  const activeFrameA = await readSceneCanvasDataUrl(); await page.waitForTimeout(300); const activeFrameB = await readSceneCanvasDataUrl()
  assert.notEqual(activeFrameA, activeFrameB, 'property=true must visibly activate authored fade')
  const persistedAfterPreview = await readPersistedFadeState()
  assert.equal(persistedAfterPreview.x, 220); assert.equal(persistedAfterPreview.y, 150); assert.equal(persistedAfterPreview.rotation, 0)
  assert.equal(persistedAfterPreview.scaleX, 1); assert.equal(persistedAfterPreview.scaleY, 1); assert.equal(persistedAfterPreview.opacity, 0.8)
  assert.deepEqual(pageErrors, [], `browser page errors: ${pageErrors.join(' | ')}`)
  console.log('Pages fade animation smoke passed: fade remains persisted through IndexedDB and preview-only runtime overlays.')
  console.log(`Persisted fade test component URL: ${savedUrl}`)
} finally { await browser.close() }
