import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium, firefox } from 'playwright'
import {
  readPersistedComponent,
  saveAndWait,
  writePersistedComponent,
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

try {
  await mkdir('artifacts', { recursive: true })
  const button = (name) => page.getByRole('button', { name, exact: true })

  // 1. Create a brand new local component and verify Save keeps it as draft.
  await page.goto(`${baseUrl}#/components/new`, { waitUntil: 'networkidle' })
  await page.locator('.studio-shell.component-studio-shell').waitFor()
  await page.getByRole('region', { name: '组件创作素材' }).getByRole('button', { name: '矩形', exact: true }).dblclick()
  await page.locator('.component-layer-row').first().waitFor()
  const initialDraft = await saveAndWait(page)
  assert.equal(initialDraft.document.status, 'draft', 'new local component starts as draft')

  // 2. Edit title, category, and draft type on Coding 开发 page; verify Escape cancels cleanly.
  await button('Coding 开发').click()
  const definitionPage = page.locator('.component-definition-page')
  await definitionPage.locator('.component-definition-title-display').click()
  const titleInput = definitionPage.locator('.component-definition-title-input')
  await titleInput.fill('本地生命周期阀门')
  await titleInput.press('Enter')

  const categoryInput = definitionPage.getByLabel('组件分类', { exact: true })
  await categoryInput.fill('临时取消分类')
  await categoryInput.press('Escape')
  assert.equal(await categoryInput.inputValue(), '自定义', 'Escape must cancel category edit')
  await categoryInput.fill('工艺阀门')
  await categoryInput.press('Enter')

  const typeInput = definitionPage.getByLabel('组件类型', { exact: true })
  await typeInput.fill('custom.local-lifecycle-valve')
  await typeInput.press('Enter')

  await saveAndWait(page)
  const metaSaved = (await readPersistedComponent(page)).document
  assert.equal(metaSaved.definition.title, '本地生命周期阀门')
  assert.equal(metaSaved.definition.category, '工艺阀门')
  assert.equal(metaSaved.definition.type, 'custom.local-lifecycle-valve')
  assert.equal(metaSaved.status, 'draft')

  // 3. Seed one Attribute (runningColor=#10b981), one Property (running=false),
  //    and one M9 Attribute-sourced Visual Rule driving layer fill from attribute.runningColor.
  const rectLayer = metaSaved.visual.layers[0]
  assert.ok(rectLayer, 'rect layer must exist')
  const seeded = structuredClone(metaSaved)
  seeded.definition.attributes = {
    runningColor: { title: '运行色', kind: 'color', defaultValue: '#10b981' },
  }
  seeded.definition.properties = {
    running: { title: '运行状态', kind: 'boolean', defaultValue: false, bindable: true },
  }
  seeded.visual.rules = [
    {
      id: 'rule-local-lifecycle-fill',
      enabled: true,
      propertyKey: 'running',
      operator: 'equals',
      compareValue: true,
      layerId: rectLayer.id,
      target: 'style.fill',
      value: '#000000',
      valueSource: { namespace: 'attribute', key: 'runningColor' },
    },
  ]
  await writePersistedComponent(page, seeded)
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('.studio-shell.component-studio-shell').waitFor()
  const persistedBeforePreview = (await readPersistedComponent(page)).document

  // 4. Stay on the graphics canvas (图形化设计) and switch to 预览:
  //    the live Preview panel must appear alongside the canvas with BOTH Properties and Attributes.
  await button('预览').click()
  const canvasPreviewPanel = page.locator('.component-canvas-preview-panel')
  await canvasPreviewPanel.waitFor()
  assert.equal(await page.locator('.component-preview-values').count(), 1, 'only one active preview values panel in DOM')
  assert.equal(await canvasPreviewPanel.locator('.component-preview-attributes').count(), 1)

  // Toggle Property running=true directly beside the canvas -> default Attribute color #10b981 renders!
  await canvasPreviewPanel.locator('.component-preview-values .ui-checkbox').click()
  await canvasHasColor('.component-canvas-stage.preview canvas', [16, 185, 129])

  // Override Attribute runningColor=#7c3aed live -> canvas updates to purple without persisting!
  const attrColorInput = canvasPreviewPanel.getByLabel('运行色 静态预览值', { exact: true })
  await attrColorInput.fill('#7c3aed')
  await canvasHasColor('.component-canvas-stage.preview canvas', [124, 58, 237])
  await page.screenshot({ path: `artifacts/component-local-canvas-preview-${browserName}.png` })

  // Reset preview overrides -> resets both running=false and runningColor=#10b981;
  // re-enabling running=true proves default #10b981 was restored without persisting.
  await canvasPreviewPanel.getByRole('button', { name: '恢复默认', exact: true }).click()
  await canvasPreviewPanel.locator('.component-preview-values .ui-checkbox').click()
  await canvasHasColor('.component-canvas-stage.preview canvas', [16, 185, 129])
  await canvasPreviewPanel.locator('.component-preview-values .ui-checkbox').click()
  assert.deepEqual(
    (await readPersistedComponent(page)).document,
    persistedBeforePreview,
    'canvas-side preview overrides must never mutate persisted component data',
  )

  // 5. Return to 设计 -> Coding 开发 -> explicitly mark component ready (可用),
  //    verify type locks, undo/redo works on status, and Save persists ready state.
  await button('设计').click()
  await button('Coding 开发').click()
  const statusSelect = definitionPage.getByRole('combobox', { name: '组件状态', exact: true })
  await statusSelect.click()
  await page.getByRole('option', { name: '可用', exact: true }).click()
  assert.equal(await definitionPage.getByLabel('组件类型', { exact: true }).count(), 0, 'ready status locks type input')
  await definitionPage.locator('.component-definition-meta-code', { hasText: 'custom.local-lifecycle-valve' }).waitFor()

  // Undo reverts status back to draft (re-enabling type input), redo restores ready.
  await button('图形化设计').click()
  await button('撤销').click()
  await button('Coding 开发').click()
  await definitionPage.getByLabel('组件类型', { exact: true }).waitFor()
  await button('图形化设计').click()
  await button('重做').click()
  await button('Coding 开发').click()
  await definitionPage.locator('.component-definition-meta-code', { hasText: 'custom.local-lifecycle-valve' }).waitFor()

  await saveAndWait(page)
  const readyPersisted = (await readPersistedComponent(page)).document
  assert.equal(readyPersisted.status, 'ready')

  // 6. Workspace shows ready badge + Export works, and SCADA Scene Palette activates it directly!
  await page.goto(`${baseUrl}#/components`, { waitUntil: 'networkidle' })
  const exportButton = page.getByRole('button', { name: '导出组件 本地生命周期阀门', exact: true })
  await exportButton.waitFor()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    exportButton.click(),
  ])
  const exportedArtifact = JSON.parse(await readFile(await download.path(), 'utf8'))
  assert.equal(exportedArtifact.packageVersion, 2)
  assert.equal(exportedArtifact.definition.type, 'custom.local-lifecycle-valve')
  assert.equal(exportedArtifact.definition.category, '工艺阀门')

  await page.goto(`${baseUrl}#/works`, { waitUntil: 'networkidle' })
  await button('+ 新建作品').click()
  await page.locator('.studio-shell.scada-studio-shell').waitFor()
  const paletteItem = page.locator('.component-item', { hasText: '本地生命周期阀门' })
  assert.equal(await paletteItem.count(), 1, 'locally marked-ready component activates into SCADA Scene Palette')
  await paletteItem.click()
  await page.locator('.property-panel code', { hasText: 'custom.local-lifecycle-valve' }).waitFor()
  await saveSceneAndWait(page)
  const savedScene = await readPersistedScene(page)
  assert.ok(
    savedScene.document.nodes.some((node) => node.type === 'custom.local-lifecycle-valve'),
    'locally activated component persists cleanly inside a Scene v8 work',
  )

  // 7. Negative guard: draft component with legacy Action cannot select 可用.
  await page.goto(`${baseUrl}#/components/new`, { waitUntil: 'networkidle' })
  await page.locator('.studio-shell.component-studio-shell').waitFor()
  const blockedDraft = await saveAndWait(page)
  await writePersistedComponent(page, {
    ...blockedDraft.document,
    definition: {
      ...blockedDraft.document.definition,
      actions: { legacyStart: { title: '旧操作' } },
    },
  })
  await page.reload({ waitUntil: 'networkidle' })
  await button('Coding 开发').click()
  await definitionPage.getByRole('combobox', { name: '组件状态', exact: true }).click()
  const readyOption = page.getByRole('option', { name: '可用', exact: true })
  assert.equal(
    await readyOption.getAttribute('aria-disabled'),
    'true',
    'legacy Action component must keep ready option disabled',
  )
  await page.keyboard.press('Escape')

  assert.deepEqual(pageErrors, [], `browser page errors: ${pageErrors.join(' | ')}`)
  console.log(`Component local lifecycle smoke passed (${browserName}): draft save, category/draft-type editing, canvas-side Attribute+Property live preview without persistence, undoable ready activation, package export, SCADA palette placement, and capability-gated ready rejection.`)
} finally {
  await context.close()
  await browser.close()
}
