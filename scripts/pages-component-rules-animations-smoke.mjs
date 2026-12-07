import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium, firefox } from 'playwright'
import {
  readPersistedComponent,
  saveAndWait,
} from './pages-component-fixture-storage.mjs'

const baseUrl = (process.env.SCADA_PAGES_URL ?? 'http://127.0.0.1:4173/').replace(/\/?$/, '/')
const browserName = process.env.SCADA_BROWSER ?? 'chromium'
assert.ok(['chromium', 'firefox'].includes(browserName))
const browser = await ({ chromium, firefox })[browserName].launch({ headless: true })
const context = await browser.newContext({ viewport: { width: 1366, height: 900 } })
const page = await context.newPage()
page.setDefaultTimeout(15000)
const pageErrors = []
page.on('pageerror', (error) => pageErrors.push(error.message))

async function canvasHasColor(selector, rgb) {
  await page.waitForFunction(({ canvasSelector, color }) => {
    return [...document.querySelectorAll(canvasSelector)].some((canvas) => {
      const ctx = canvas.getContext('2d')
      if (!ctx || canvas.width <= 0 || canvas.height <= 0) return false
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      let count = 0
      for (let index = 0; index < pixels.length; index += 4) {
        if (
          pixels[index + 3] >= 250 &&
          color.every((channel, offset) => Math.abs(pixels[index + offset] - channel) <= 5)
        ) {
          if (++count >= 25) return true
        }
      }
      return false
    })
  }, { canvasSelector: selector, color: rgb })
}

async function readPreviewCanvasDataUrl() {
  const canvas = page.locator('.component-canvas-stage.preview canvas').first()
  await canvas.waitFor()
  return canvas.evaluate((element) => element.toDataURL())
}

async function samplePreviewFrames(count, intervalMs) {
  const frames = []
  for (let index = 0; index < count; index += 1) {
    frames.push(await readPreviewCanvasDataUrl())
    if (index < count - 1) await page.waitForTimeout(intervalMs)
  }
  return frames
}

try {
  await mkdir('artifacts', { recursive: true })
  const button = (name) => page.getByRole('button', { name, exact: true })
  const layerPanel = page.locator('.component-property-panel')
  const layerTab = (name) => layerPanel.getByRole('tab', { name, exact: true })

  // 1. Create a fresh local component with one rectangle layer.
  await page.goto(`${baseUrl}#/components/new`, { waitUntil: 'networkidle' })
  await page.locator('.studio-shell.component-studio-shell').waitFor()
  await page.getByRole('region', { name: '组件创作素材' }).getByRole('button', { name: '矩形', exact: true }).dblclick()
  await page.locator('.component-layer-row').first().waitFor()
  await saveAndWait(page)
  await page.locator('.component-layer-row').first().click()

  // 2. Open the dedicated 规则 tab while 0 properties exist -> click CTA to jump to Coding 开发.
  await layerTab('规则').click()
  await layerPanel.getByText('尚无运行属性', { exact: true }).waitFor()
  await layerPanel.getByRole('button', { name: '前往定义运行属性', exact: true }).click()

  const definitionPage = page.locator('.component-definition-page')
  await definitionPage.waitFor()

  // 3. Author one color Attribute (runningColor=#10b981) and one boolean Property (running=false)
  //    purely via the UI — no manual IndexedDB fixture seeding!
  const staticGroup = definitionPage.locator('.component-root-public-attributes')
  await staticGroup.getByRole('button', { name: '+ 添加配置', exact: true }).click()
  const attrForm = staticGroup.locator('.contract-row-form')
  await attrForm.getByLabel('Attribute 名称', { exact: true }).fill('runningColor')
  await attrForm.getByRole('combobox', { name: 'Attribute 类型', exact: true }).click()
  await page.getByRole('option', { name: '颜色', exact: true }).click()
  await attrForm.getByLabel('Attribute 默认颜色值', { exact: true }).fill('#10b981')
  await attrForm.getByRole('button', { name: '保存', exact: true }).click()
  await staticGroup.locator('.contract-row-name', { hasText: 'runningColor' }).waitFor()

  const propGroup = definitionPage.locator('.component-root-public-properties')
  await propGroup.getByRole('button', { name: '+ 添加属性', exact: true }).click()
  const propForm = propGroup.locator('.contract-row-form')
  await propForm.getByLabel('Property 名称', { exact: true }).fill('running')
  await propForm.getByRole('combobox', { name: 'Property 类型', exact: true }).click()
  await page.getByRole('option', { name: '布尔', exact: true }).click()
  await propForm.getByRole('button', { name: '保存', exact: true }).click()
  await propGroup.locator('.contract-row-name', { hasText: 'running' }).waitFor()

  // 4. Return to 图形化设计 -> 规则 tab stays selected -> add declarative Visual Rule
  //    and bind its target value source to Attribute runningColor!
  await button('图形化设计').click()
  assert.equal(await layerTab('规则').getAttribute('aria-selected'), 'true')
  await layerPanel.getByRole('button', { name: '+ 添加规则', exact: true }).click()
  const ruleCard = layerPanel.locator('.component-rule-card[data-rule-id="rule1"]')
  await ruleCard.waitFor()

  await ruleCard.getByRole('combobox', { name: 'rule1 目标值来源', exact: true }).click()
  await page.getByRole('option', { name: '静态配置 Attribute (1)', exact: true }).click()
  await page.locator('.component-canvas-status', { hasText: '1 条规则' }).waitFor()

  // Verify 1-step Undo removes the source switch and Redo restores it.
  await button('撤销').click()
  assert.match(
    await ruleCard.getByRole('combobox', { name: 'rule1 目标值来源', exact: true }).textContent() ?? '',
    /固定值/,
  )
  await button('重做').click()
  assert.match(
    await ruleCard.getByRole('combobox', { name: 'rule1 目标值来源', exact: true }).textContent() ?? '',
    /静态配置 Attribute/,
  )

  // 5. Switch to dedicated 动画 tab -> add Blink animation activated by running === true,
  //    with 400ms period.
  await layerTab('动画').click()
  await layerPanel.getByRole('button', { name: '+ 闪烁 (Blink)', exact: true }).click()
  const animCard = layerPanel.locator('.component-animation-card[data-animation-id="animation1"]')
  await animCard.waitFor()
  await animCard.getByLabel('animation1 周期', { exact: true }).fill('400')
  await animCard.getByRole('combobox', { name: 'animation1 触发模式', exact: true }).click()
  await page.getByRole('option', { name: '按运行属性条件触发', exact: true }).click()
  await page.locator('.component-canvas-status', { hasText: '1 个动画' }).waitFor()

  // 6. Confirm 图层操作 tab stays strictly pure Layer Operations (zero rule/animation cards).
  await layerTab('图层操作').click()
  await layerPanel.getByText(/暂无图层操作/).waitFor()
  assert.equal(await layerPanel.locator('.component-rule-card').count(), 0)
  assert.equal(await layerPanel.locator('.component-animation-card').count(), 0)

  // 7. Save & verify live Preview directly beside the canvas!
  await saveAndWait(page)
  const persistedBeforePreview = (await readPersistedComponent(page)).document

  await button('预览').click()
  const previewPanel = page.locator('.component-canvas-preview-panel')
  await previewPanel.waitFor()

  // While running === false, Blink animation must stay inactive (static frames).
  const inactiveFrames = await samplePreviewFrames(3, 140)
  assert.equal(new Set(inactiveFrames).size, 1, 'running=false must keep authored blink inactive')

  // Toggle running=true -> Attribute-sourced rule renders #10b981 AND Blink alternates visibility!
  await previewPanel.locator('.component-preview-values .ui-checkbox').click()
  await canvasHasColor('.component-canvas-stage.preview canvas', [16, 185, 129])
  const activeFrames = await samplePreviewFrames(6, 120)
  assert.ok(new Set(activeFrames).size > 1, 'running=true must visibly alternate authored Blink animation')

  // Override Attribute runningColor live -> purple #7c3aed renders without persisting!
  await previewPanel.getByLabel('runningColor 静态预览值', { exact: true }).fill('#7c3aed')
  await canvasHasColor('.component-canvas-stage.preview canvas', [124, 58, 237])
  await page.screenshot({ path: `artifacts/component-rules-animations-${browserName}.png` })

  // 8. Reload & verify persistence and non-mutation of persisted base document.
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('.studio-shell.component-studio-shell').waitFor()
  const persistedAfterReload = (await readPersistedComponent(page)).document
  assert.deepEqual(
    persistedAfterReload,
    persistedBeforePreview,
    'Preview debugging must never mutate persisted component document',
  )
  assert.equal(persistedAfterReload.visual.rules?.length, 1)
  assert.deepEqual(persistedAfterReload.visual.rules?.[0]?.valueSource, {
    namespace: 'attribute',
    key: 'runningColor',
  })
  assert.equal(persistedAfterReload.visual.animations.length, 1)
  assert.equal(persistedAfterReload.visual.animations[0]?.kind, 'blink')
  assert.equal(persistedAfterReload.visual.animations[0]?.timing.durationMs, 400)
  assert.deepEqual(persistedAfterReload.visual.animations[0]?.activation, {
    kind: 'property',
    propertyKey: 'running',
    operator: 'equals',
    compareValue: true,
  })

  assert.deepEqual(pageErrors, [], `browser page errors: ${pageErrors.join(' | ')}`)
  console.log(`Component visual rules & animations smoke passed (${browserName}): pure UI authoring of Attribute + Property, M9 Attribute-sourced Visual Rule, Blink property-triggered animation, 1-step undo/redo, pure 图层操作 tab isolation, live canvas preview, and reload persistence.`)
} finally {
  await context.close()
  await browser.close()
}
