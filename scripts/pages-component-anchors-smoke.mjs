import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium, firefox } from 'playwright'
import {
  readPersistedComponent,
  saveAndWait,
} from './pages-component-fixture-storage.mjs'
import { readPersistedScene, saveSceneAndWait } from './pages-scene-fixture-storage.mjs'

const baseUrl = (process.env.SCADA_PAGES_URL ?? 'http://127.0.0.1:4173/').replace(/\/?$/, '/')
const browserName = process.env.SCADA_BROWSER ?? 'chromium'
assert.ok(['chromium', 'firefox'].includes(browserName))
const browser = await ({ chromium, firefox })[browserName].launch({ headless: true })
const context = await browser.newContext({ viewport: { width: 1366, height: 900 } })
const page = await context.newPage()
page.setDefaultTimeout(15000)
const pageErrors = []
page.on('pageerror', (error) => pageErrors.push(error.message))

async function readPinPercentPosition(anchorId) {
  return page.locator(`.component-anchor-pin[data-anchor-id="${anchorId}"]`).evaluate((element) => ({
    left: element.style.left,
    top: element.style.top,
  }))
}

try {
  await mkdir('artifacts', { recursive: true })
  const button = (name) => page.getByRole('button', { name, exact: true })

  // 1. Create a new local component with one visual layer so it is ready to save.
  await page.goto(`${baseUrl}#/components/new`, { waitUntil: 'networkidle' })
  await page.locator('.studio-shell.component-studio-shell').waitFor()
  await page.getByRole('region', { name: '组件创作素材' }).getByRole('button', { name: '矩形', exact: true }).dblclick()
  await page.locator('.component-layer-row').first().waitFor()
  await saveAndWait(page)

  // 2. Open Coding 开发 -> 连接点 tab, add 4-side preset, validate duplicate ID guard,
  //    rename right -> outlet, edit title & role, and delete bottom anchor.
  await button('Coding 开发').click()
  const definitionPage = page.locator('.component-definition-page')
  await definitionPage.getByRole('tab', { name: '连接点', exact: true }).click()
  await definitionPage.getByRole('button', { name: '+ 添加四向连接点', exact: true }).click()
  assert.equal(await definitionPage.locator('.contract-item').count(), 4, 'four-side preset adds 4 anchors')

  const rightIdInput = definitionPage.getByLabel('right 锚点 ID', { exact: true })
  await rightIdInput.fill('top')
  await rightIdInput.press('Enter')
  await definitionPage.locator('.contract-anchor-error').waitFor()
  assert.equal(
    await rightIdInput.inputValue(),
    'right',
    'rejected duplicate anchor ID must revert input value cleanly',
  )

  await rightIdInput.fill('outlet')
  await rightIdInput.press('Enter')
  assert.equal(await definitionPage.locator('.contract-anchor-error').count(), 0)

  const outletTitleInput = definitionPage.getByLabel('outlet 锚点标题', { exact: true })
  await outletTitleInput.fill('出口')
  await outletTitleInput.press('Enter')
  await definitionPage.getByRole('combobox', { name: '出口 锚点角色', exact: true }).click()
  await page.getByRole('option', { name: '仅起点', exact: true }).click()

  await definitionPage
    .locator('.contract-item', { hasText: '底部连接点' })
    .getByRole('button', { name: '删除', exact: true })
    .click()
  assert.equal(await definitionPage.locator('.contract-item').count(), 3)

  // 3. Switch back to 图形化设计 -> verify anchor overlay, status bar count, and visibility toggle.
  await button('图形化设计').click()
  const overlay = page.locator('.component-anchor-overlay')
  await overlay.waitFor()
  assert.equal(await overlay.locator('.component-anchor-pin').count(), 3)
  await page.locator('.component-canvas-status', { hasText: '3 个连接点' }).waitFor()

  const toggleAnchorsButton = button('显示连接点')
  await toggleAnchorsButton.click()
  assert.equal(await overlay.count(), 0, 'toggling 显示连接点 hides anchor overlay')
  await toggleAnchorsButton.click()
  await overlay.waitFor()

  // 4. Interactive drag on canvas: move outlet from (1, 0.5) to (0.5, 1) in one gesture,
  //    verify 1-step Undo restores (100%, 50%) and Redo re-applies (50%, 100%).
  const overlayBox = await overlay.boundingBox()
  assert.ok(overlayBox && overlayBox.width > 0 && overlayBox.height > 0, 'anchor overlay must be measurable')
  assert.deepEqual(await readPinPercentPosition('outlet'), { left: '100%', top: '50%' })

  const outletHandle = overlay.locator('[data-anchor-id="outlet"] .component-anchor-handle')
  const outletBox = await outletHandle.boundingBox()
  assert.ok(outletBox, 'outlet anchor handle must be measurable')
  const startX = outletBox.x + outletBox.width / 2
  const startY = outletBox.y + outletBox.height / 2
  const targetX = overlayBox.x + overlayBox.width * 0.5
  const targetY = overlayBox.y + overlayBox.height

  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(targetX, targetY, { steps: 8 })
  await page.mouse.up()
  assert.deepEqual(await readPinPercentPosition('outlet'), { left: '50%', top: '100%' })

  await button('撤销').click()
  assert.deepEqual(
    await readPinPercentPosition('outlet'),
    { left: '100%', top: '50%' },
    'one committed anchor drag gesture must produce exactly one undoable command',
  )
  await button('重做').click()
  assert.deepEqual(await readPinPercentPosition('outlet'), { left: '50%', top: '100%' })

  // 5. Keyboard arrow nudge on focused anchor handle (Shift+ArrowLeft = -0.05) + Escape drag cancel.
  await outletHandle.focus()
  await page.keyboard.press('Shift+ArrowLeft')
  assert.deepEqual(await readPinPercentPosition('outlet'), { left: '45%', top: '100%' })

  const topHandle = overlay.locator('[data-anchor-id="top"] .component-anchor-handle')
  const topBox = await topHandle.boundingBox()
  assert.ok(topBox, 'top anchor handle must be measurable')
  await page.mouse.move(topBox.x + topBox.width / 2, topBox.y + topBox.height / 2)
  await page.mouse.down()
  await page.mouse.move(overlayBox.x + overlayBox.width * 0.25, overlayBox.y + overlayBox.height * 0.25, { steps: 4 })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.deepEqual(
    await readPinPercentPosition('top'),
    { left: '50%', top: '0%' },
    'Escape during anchor drag must cancel without mutating coordinates',
  )

  await page.screenshot({ path: `artifacts/component-anchors-canvas-${browserName}.png` })

  // 6. Preview mode renders anchors read-only (handles disabled, cannot mutate).
  await button('预览').click()
  await overlay.waitFor()
  assert.equal(await overlay.locator('.component-anchor-pin.is-readonly').count(), 3)
  assert.equal(await outletHandle.isDisabled(), true, 'preview anchor handle must be disabled')

  // 7. Return to 设计 -> Coding 开发, name/type component, mark 可用, save & reload,
  //    and confirm authored anchors persist cleanly.
  await button('设计').click()
  await button('Coding 开发').click()
  await definitionPage.locator('.component-definition-title-display').click()
  const titleInput = definitionPage.locator('.component-definition-title-input')
  await titleInput.fill('锚点泵组件')
  await titleInput.press('Enter')
  const typeInput = definitionPage.getByLabel('组件类型', { exact: true })
  await typeInput.fill('custom.anchor-pump-smoke')
  await typeInput.press('Enter')

  await definitionPage.getByRole('combobox', { name: '组件状态', exact: true }).click()
  await page.getByRole('option', { name: '可用', exact: true }).click()
  await saveAndWait(page)

  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('.studio-shell.component-studio-shell').waitFor()
  const persisted = (await readPersistedComponent(page)).document
  assert.equal(persisted.status, 'ready')
  assert.equal(persisted.definition.anchors.length, 3)
  const persistedOutlet = persisted.definition.anchors.find((anchor) => anchor.id === 'outlet')
  assert.ok(persistedOutlet, 'renamed outlet anchor must persist across reload')
  assert.equal(persistedOutlet.title, '出口')
  assert.equal(persistedOutlet.role, 'source')
  assert.deepEqual(persistedOutlet.position, { x: 0.45, y: 1 })
  assert.deepEqual(persistedOutlet.outward, { x: 0, y: 1 })

  // 8. Activate in SCADA Scene work and confirm clean placement & Scene v8 persistence.
  await page.goto(`${baseUrl}#/works`, { waitUntil: 'networkidle' })
  await button('+ 新建作品').click()
  await page.locator('.studio-shell.scada-studio-shell').waitFor()
  const paletteItem = page.locator('.component-item', { hasText: '锚点泵组件' })
  await paletteItem.waitFor()
  await paletteItem.click()
  await page.locator('.property-panel code', { hasText: 'custom.anchor-pump-smoke' }).waitFor()
  await saveSceneAndWait(page)
  const savedScene = await readPersistedScene(page)
  assert.ok(
    savedScene.document.nodes.some((node) => node.type === 'custom.anchor-pump-smoke'),
    'component with authored anchors persists cleanly inside Scene v8 work',
  )

  assert.deepEqual(pageErrors, [], `browser page errors: ${pageErrors.join(' | ')}`)
  console.log(`Component visual anchors smoke passed (${browserName}): 连接点 tab authoring, duplicate ID rejection, 4-side preset, interactive canvas drag with 1-step undo/redo, Shift+Arrow nudge, Escape drag cancel, read-only preview overlay, persistence across reload, and SCADA placement.`)
} finally {
  await context.close()
  await browser.close()
}
