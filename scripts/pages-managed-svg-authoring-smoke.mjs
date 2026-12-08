import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import {
  readPersistedComponent,
  saveAndWait,
  writePersistedComponent,
} from './pages-component-fixture-storage.mjs'

const baseUrl = (process.env.SCADA_PAGES_URL ?? 'http://127.0.0.1:4173/')
  .replace(/\/?$/, '/')
const browser = await chromium.launch({ headless: true })
const authorContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const authorPage = await authorContext.newPage()
const importContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const importPage = await importContext.newPage()
const runtimeContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const runtimePage = await runtimeContext.newPage()
const pageErrors = []

for (const [label, page] of [
  ['author', authorPage],
  ['import', importPage],
  ['runtime', runtimePage],
]) {
  page.on('pageerror', (error) => pageErrors.push(`${label}: ${error.message}`))
}

const componentType = 'custom.pages.managed-svg-p1.4'
const componentTitle = 'Managed SVG P1.4'
const authoredPrimitiveName = '主背景'
const authoredFill = '#ef4444'
const runtimeRuleColor = '#7c3aed'
const svgSource = `
<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80" viewBox="0 0 120 80">
  <g id="status">
    <rect id="indicator" x="10" y="10" width="100" height="60" fill="#ef4444"/>
  </g>
</svg>
`.trim()
const unsafeSvgSource = `
<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20">
  <script>alert('blocked')</script>
  <rect width="20" height="20" fill="#ef4444"/>
</svg>
`.trim()
const pngBuffer = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
)

function findVisualLayer(document, kind, name) {
  return document.visual.layers.find((layer) => layer.kind === kind && layer.name === name)
}

function findManagedTag(document, tagId) {
  const visit = (node) => {
    if (!node || node.kind !== 'element') return null
    if (node.tagId === tagId) return node
    for (const child of node.children ?? []) {
      const found = visit(child)
      if (found) return found
    }
    return null
  }
  return visit(document.root)
}

function attributeValue(element, name) {
  return element?.attributes?.find((attribute) => attribute.name === name)?.value ?? null
}

function globalAssetImportControl(page) {
  return page.getByRole('region', { name: '组件创作素材' })
}

async function waitForGlobalAssetInputReady(page) {
  await page.waitForFunction(() => {
    const input = document.querySelector('.component-palette-resource-library .component-palette-resource-input')
    return input instanceof HTMLInputElement && !input.disabled && input.value === ''
  })
}

async function canvasHasColor(page, selector, matcher) {
  await page.waitForFunction(({ canvasSelector, expected }) => {
    const canvases = [...document.querySelectorAll(canvasSelector)]
    return canvases.some((canvas) => {
      const context = canvas.getContext('2d')
      if (!context || canvas.width <= 0 || canvas.height <= 0) return false
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
      for (let index = 0; index < pixels.length; index += 4 * 6) {
        const red = pixels[index]
        const green = pixels[index + 1]
        const blue = pixels[index + 2]
        const alpha = pixels[index + 3]
        if (
          alpha >= expected.alphaMin &&
          red >= expected.redMin && red <= expected.redMax &&
          green >= expected.greenMin && green <= expected.greenMax &&
          blue >= expected.blueMin && blue <= expected.blueMax
        ) return true
      }
      return false
    })
  }, { canvasSelector: selector, expected: matcher })
}

async function readSceneRecord(page, workId) {
  return page.evaluate(async (id) => {
    const database = await new Promise((resolve, reject) => {
      const request = window.indexedDB.open('scada-editor-lab', 2)
      request.addEventListener('success', () => resolve(request.result), { once: true })
      request.addEventListener(
        'error',
        () => reject(request.error ?? new Error('Failed to open IndexedDB')),
        { once: true },
      )
    })

    try {
      return await new Promise((resolve, reject) => {
        const transaction = database.transaction('scenes', 'readonly')
        const request = transaction.objectStore('scenes').get(id)
        request.addEventListener('success', () => resolve(request.result ?? null), { once: true })
        request.addEventListener(
          'error',
          () => reject(request.error ?? new Error('Failed to read Scene record')),
          { once: true },
        )
      })
    } finally {
      database.close()
    }
  }, workId)
}

async function localDatabaseNames(page) {
  return page.evaluate(async () => {
    if (!('databases' in window.indexedDB)) return []
    return (await window.indexedDB.databases())
      .map((database) => database.name)
      .filter(Boolean)
  })
}

async function clearAuthorLayerSelectionFromCanvas() {
  const stage = authorPage.locator('.component-artboard .konvajs-content').first()
  const box = await stage.boundingBox()
  assert.ok(box, 'component stage must be measurable for blank-canvas selection clearing')
  await authorPage.mouse.click(box.x + box.width * 0.95, box.y + box.height * 0.95)
  assert.equal(
    await authorPage.locator('.component-layer-row.active').count(),
    0,
    'blank canvas click clears Navigator layer selection',
  )
  await authorPage.locator('.component-canvas-status .status-selection')
    .getByText('未选择图层', { exact: true })
    .waitFor()
}

try {
  console.log(`Authoring UX1.6 dogfood component from Palette through standalone: ${baseUrl}#/components/new`)
  await authorPage.goto(`${baseUrl}#/components/new`, { waitUntil: 'networkidle' })
  await authorPage.locator('.studio-shell.component-studio-shell').waitFor()
  assert.equal(
    await authorPage.locator('.component-layer-root').count(),
    0,
    'Navigator dogfood surface contains only real visual layers',
  )

  // UX1.6 discoverability proof: Palette creates, Canvas places, Navigator locates,
  // Inspector configures. None of these steps require knowing VisualLayerKind or assetRef.
  await authorPage.getByRole('button', { name: '矩形', exact: true }).click()
  await authorPage.locator('.component-create-mode-hint', { hasText: '绘制矩形' }).waitFor()
  await authorPage.locator('.component-artboard').click({ position: { x: 80, y: 60 } })

  const createdPrimitiveRow = authorPage.locator('.component-layer-row', { hasText: 'rect_1' }).first()
  await createdPrimitiveRow.waitFor()
  assert.equal(await createdPrimitiveRow.getAttribute('class').then((value) => value?.includes('active')), true)

  await clearAuthorLayerSelectionFromCanvas()
  assert.equal(
    await createdPrimitiveRow.getAttribute('class').then((value) => value?.includes('active')),
    false,
    'blank Canvas interaction leaves the created primitive unselected in Navigator',
  )
  await createdPrimitiveRow.click()
  await authorPage.locator('.component-layer-row.active', { hasText: 'rect_1' }).waitFor()

  // Layer renaming now happens through the inline name editor in the layer
  // inspector header.
  await authorPage.locator('.component-layer-name-text').click()
  const primitiveNameField = authorPage.getByLabel('图层名称')
  await primitiveNameField.fill(authoredPrimitiveName)
  await authorPage.getByRole('button', { name: '确认重命名' }).click()
  await authorPage.locator('.component-layer-row', { hasText: authoredPrimitiveName }).waitFor()

  const importControl = globalAssetImportControl(authorPage)
  const importInput = importControl.locator('.component-palette-resource-library input[type="file"]')
  await importInput.waitFor({ state: 'attached' })
  await waitForGlobalAssetInputReady(authorPage)

  await importInput.setInputFiles({
    name: 'unsafe-p1.4.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(unsafeSvgSource),
  })
  const unsafeMessage = importControl.locator('.component-palette-message')
  await unsafeMessage.waitFor()
  assert.ok((await unsafeMessage.textContent())?.trim(), 'unsafe SVG import exposes a visible failure')
  assert.equal(
    await authorPage.locator('.component-layer-row').count(),
    1,
    'unsafe SVG rejection does not mutate the existing visual tree',
  )
  await waitForGlobalAssetInputReady(authorPage)

  await globalAssetImportControl(authorPage).locator('.component-palette-resource-library input[type="file"]').setInputFiles({
    name: 'p14-status.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(svgSource),
  })
  await authorPage.locator('.component-palette-resource-item', { hasText: 'p14-status' }).dblclick()
  await authorPage.locator('.component-layer-row', { hasText: 'p14-status' }).waitFor()
  await waitForGlobalAssetInputReady(authorPage)

  await globalAssetImportControl(authorPage).locator('.component-palette-resource-library input[type="file"]').setInputFiles({
    name: 'p14-image.png',
    mimeType: 'image/png',
    buffer: pngBuffer,
  })
  await authorPage.locator('.component-palette-resource-item', { hasText: 'p14-image' }).dblclick()
  await authorPage.locator('.component-layer-row', { hasText: 'p14-image' }).waitFor()
  await waitForGlobalAssetInputReady(authorPage)

  await authorPage.getByLabel('预览', { exact: true }).click()
  await authorPage.locator('.status-mode', { hasText: '预览' }).waitFor()
  await canvasHasColor(authorPage, 'canvas', {
    alphaMin: 200,
    redMin: 220,
    redMax: 250,
    greenMin: 40,
    greenMax: 95,
    blueMin: 40,
    blueMax: 95,
  })
  await authorPage.getByLabel('设计', { exact: true }).click()

  await saveAndWait(authorPage)
  const savedUrl = authorPage.url()
  const firstSaved = await readPersistedComponent(authorPage)
  const firstSavedPrimitive = findVisualLayer(firstSaved.document, 'vector', authoredPrimitiveName)
  const firstSavedSvg = findVisualLayer(firstSaved.document, 'svg', 'p14-status')
  const firstSavedImage = findVisualLayer(firstSaved.document, 'image', 'p14-image')
  assert.ok(firstSavedPrimitive, 'Palette/Canvas primitive survives normal component persistence')
  assert.ok(firstSavedSvg?.document)
  assert.ok(firstSavedImage)
  assert.equal(
    attributeValue(findManagedTag(firstSavedSvg.document, 'svg-tag-000003'), 'fill'),
    authoredFill,
  )
  assert.match(firstSavedSvg.assetRef, /^data:image\/svg\+xml;charset=utf-8,/)
  assert.match(firstSavedImage.assetRef, /^data:image\/png;base64,/)

  await authorPage.goto(savedUrl, { waitUntil: 'networkidle' })
  await authorPage.locator('.studio-shell.component-studio-shell').waitFor()
  await authorPage.locator('.component-layer-row', { hasText: authoredPrimitiveName }).waitFor()
  await authorPage.locator('.component-layer-row', { hasText: 'p14-status' }).click()

  const reloaded = await readPersistedComponent(authorPage)
  const reloadedSvg = findVisualLayer(reloaded.document, 'svg', 'p14-status')
  assert.ok(findVisualLayer(reloaded.document, 'vector', authoredPrimitiveName))
  assert.ok(reloadedSvg?.document)
  const readyDocument = {
    ...reloaded.document,
    definition: {
      ...reloaded.document.definition,
      type: componentType,
      title: componentTitle,
      category: 'P1.4 acceptance',
      attributes: {
        ...reloaded.document.definition.attributes,
        runningColor: {
          title: 'Running color',
          kind: 'color',
          defaultValue: runtimeRuleColor,
        },
      },
      properties: {
        ...reloaded.document.definition.properties,
        state: {
          title: 'State',
          kind: 'select',
          defaultValue: 'running',
          bindable: true,
          options: [
            { label: 'Stopped', value: 'stopped' },
            { label: 'Running', value: 'running' },
          ],
        },
      },
    },
    visual: {
      ...reloaded.document.visual,
      rules: [
        ...(reloaded.document.visual.rules ?? []),
        {
          id: 'p1.4-running-indicator',
          enabled: true,
          propertyKey: 'state',
          operator: 'equals',
          compareValue: 'running',
          layerId: reloadedSvg.id,
          svgTagId: 'svg-tag-000003',
          target: 'style.fill',
          value: '#000000',
          valueSource: {
            namespace: 'attribute',
            key: 'runningColor',
          },
        },
      ],
    },
    status: 'ready',
  }
  await writePersistedComponent(authorPage, readyDocument)

  console.log('Exporting the authored component package')
  await authorPage.goto(`${baseUrl}#/components`, { waitUntil: 'networkidle' })
  await authorPage.getByText('组件库开发', { exact: true }).first().waitFor()
  await authorPage.locator('.component-table-row', { hasText: componentTitle }).waitFor()
  const exportButton = authorPage.getByRole('button', {
    name: `导出组件 ${componentTitle}`,
    exact: true,
  })
  const [componentDownload] = await Promise.all([
    authorPage.waitForEvent('download'),
    exportButton.click(),
  ])
  const componentDownloadPath = await componentDownload.path()
  assert.ok(componentDownloadPath)
  const exportedComponentDocument = await readFile(componentDownloadPath, 'utf8')
  const exportedComponent = JSON.parse(exportedComponentDocument)
  assert.equal(exportedComponent.packageVersion, 2)
  assert.equal(exportedComponent.definition.type, componentType)
  assert.equal(exportedComponent.definition.attributes.runningColor.defaultValue, runtimeRuleColor)
  assert.equal(exportedComponent.definition.properties.state.defaultValue, 'running')
  assert.equal(exportedComponent.visual.version, 4)
  assert.equal(exportedComponent.visual.rules.length, 1)
  assert.equal(exportedComponent.visual.rules[0].svgTagId, 'svg-tag-000003')
  assert.deepEqual(exportedComponent.visual.rules[0].valueSource, {
    namespace: 'attribute',
    key: 'runningColor',
  })
  const exportedPrimitive = findVisualLayer(exportedComponent, 'vector', authoredPrimitiveName)
  const exportedSvg = findVisualLayer(exportedComponent, 'svg', 'p14-status')
  const exportedImage = findVisualLayer(exportedComponent, 'image', 'p14-image')
  assert.ok(exportedPrimitive, 'component package preserves the Palette-authored primitive')
  assert.ok(exportedSvg?.document)
  assert.ok(exportedImage)
  assert.equal(
    attributeValue(findManagedTag(exportedSvg.document, 'svg-tag-000003'), 'fill'),
    authoredFill,
    'component package retains the authored base fill independently from the runtime rule',
  )
  assert.match(exportedSvg.assetRef, /^data:image\/svg\+xml;charset=utf-8,/)
  assert.match(exportedImage.assetRef, /^data:image\/png;base64,/)
  assert.doesNotMatch(exportedSvg.assetRef, /^(?:blob:|https?:|\/(?!\/)|\.\.?\/)/)
  assert.doesNotMatch(exportedImage.assetRef, /^(?:blob:|https?:|\/(?!\/)|\.\.?\/)/)

  console.log('Importing the component package in a fresh browser')
  await importPage.goto(`${baseUrl}#/components`, { waitUntil: 'networkidle' })
  await importPage.getByText('组件库开发', { exact: true }).first().waitFor()
  let componentConfirmationSeen = false
  importPage.once('dialog', async (dialog) => {
    componentConfirmationSeen = true
    assert.equal(dialog.type(), 'confirm')
    await dialog.accept()
  })
  await importPage.getByLabel('选择组件包文件', { exact: true }).setInputFiles({
    name: `${componentType}.scada-component.json`,
    mimeType: 'application/json',
    buffer: Buffer.from(exportedComponentDocument),
  })
  await importPage.waitForFunction(() => /#\/components\/component-/.test(window.location.hash))
  await importPage.locator('.studio-shell.component-studio-shell').waitFor()
  assert.equal(componentConfirmationSeen, true)

  const importedComponent = await readPersistedComponent(importPage)
  const importedPrimitive = findVisualLayer(importedComponent.document, 'vector', authoredPrimitiveName)
  const importedSvg = findVisualLayer(importedComponent.document, 'svg', 'p14-status')
  const importedImage = findVisualLayer(importedComponent.document, 'image', 'p14-image')
  assert.ok(importedPrimitive, 'fresh component import preserves the Palette-authored primitive')
  assert.ok(importedSvg?.document)
  assert.ok(importedImage)
  assert.equal(
    attributeValue(findManagedTag(importedSvg.document, 'svg-tag-000003'), 'fill'),
    authoredFill,
  )
  assert.equal(importedComponent.document.visual.rules[0].svgTagId, 'svg-tag-000003')
  assert.deepEqual(importedComponent.document.visual.rules[0].valueSource, {
    namespace: 'attribute',
    key: 'runningColor',
  })
  assert.match(importedImage.assetRef, /^data:image\/png;base64,/)

  console.log('Activating the imported component inside a normal SCADA Workbench')
  await importPage.goto(`${baseUrl}#/works`, { waitUntil: 'networkidle' })
  await importPage.getByText('组态作品', { exact: true }).first().waitFor()
  await importPage.getByRole('button', { name: '+ 新建作品', exact: true }).click()
  await importPage.locator('.studio-shell.scada-studio-shell').waitFor()
  // New works contain a selected starter component. Remove it through the
  // normal command so this fixture has exactly one portable dependency.
  await importPage.getByRole('button', { name: '删除选中对象', exact: true }).click()
  const paletteItem = importPage.locator('.component-item', { hasText: componentTitle })
  assert.equal(await paletteItem.count(), 1)
  await paletteItem.click()
  // The fill viewport intentionally crops the artboard at this aspect ratio.
  // Place the fixture centrally through Inspector in both editor and runtime.
  for (const [label, value] of [['X', '580'], ['Y', '320']]) {
    const input = importPage.locator('.property-field').filter({
      has: importPage.locator('span', { hasText: new RegExp(`^${label}$`) }),
    }).locator('input')
    await input.fill(value)
    await input.press('Enter')
  }
  await canvasHasColor(importPage, 'canvas', {
    alphaMin: 200,
    redMin: 110,
    redMax: 140,
    greenMin: 40,
    greenMax: 80,
    blueMin: 220,
    blueMax: 255,
  })
  await importPage.getByRole('button', { name: '保存', exact: true }).click()
  await importPage.getByText('场景已保存', { exact: true }).waitFor()

  const workId = decodeURIComponent(importPage.url().split('#/scada/')[1] ?? '')
  assert.match(workId, /^work-/)
  const sceneRecord = await readSceneRecord(importPage, workId)
  assert.ok(sceneRecord)
  const sceneDocument = JSON.parse(sceneRecord.document)
  const componentNode = sceneDocument.nodes.find((node) => node.type === componentType)
  assert.equal(sceneDocument.nodes.length, 1, 'fixture excludes starter dependencies')
  assert.ok(componentNode, 'SCADA Scene persists an instance of the imported managed-SVG component')
  assert.equal(componentNode.attributes.runningColor, runtimeRuleColor)
  assert.equal(componentNode.propertyFallbacks.state, 'running')
  const workName = sceneDocument.name

  console.log('Exporting the SCADA work with exact managed-SVG dependency closure')
  await importPage.goto(`${baseUrl}#/works`, { waitUntil: 'networkidle' })
  await importPage.getByText('组态作品', { exact: true }).first().waitFor()
  const workExportButton = importPage.getByRole('button', {
    name: `导出作品 ${workName}`,
    exact: true,
  })
  const [workDownload] = await Promise.all([
    importPage.waitForEvent('download'),
    workExportButton.click(),
  ])
  const workDownloadPath = await workDownload.path()
  assert.ok(workDownloadPath)
  const exportedWorkDocument = await readFile(workDownloadPath, 'utf8')
  const exportedWork = JSON.parse(exportedWorkDocument)
  assert.equal(exportedWork.packageVersion, 1)
  assert.deepEqual(
    exportedWork.dependencies.map((dependency) => dependency.definition.type),
    [componentType],
  )
  assert.equal(exportedWork.dependencies[0].visual.rules[0].svgTagId, 'svg-tag-000003')
  assert.deepEqual(exportedWork.dependencies[0].visual.rules[0].valueSource, {
    namespace: 'attribute',
    key: 'runningColor',
  })
  const workDependencyPrimitive = findVisualLayer(
    exportedWork.dependencies[0],
    'vector',
    authoredPrimitiveName,
  )
  const workDependencySvg = findVisualLayer(exportedWork.dependencies[0], 'svg', 'p14-status')
  const workDependencyImage = findVisualLayer(exportedWork.dependencies[0], 'image', 'p14-image')
  assert.ok(workDependencyPrimitive, 'work dependency preserves the Palette-authored primitive')
  assert.ok(workDependencySvg?.document)
  assert.ok(workDependencyImage)
  assert.equal(
    attributeValue(findManagedTag(workDependencySvg.document, 'svg-tag-000003'), 'fill'),
    authoredFill,
  )
  assert.match(workDependencySvg.assetRef, /^data:image\/svg\+xml;charset=utf-8,/)
  assert.match(workDependencyImage.assetRef, /^data:image\/png;base64,/)

  const exportedWorkNode = exportedWork.scene.nodes.find((node) => node.type === componentType)
  assert.ok(exportedWorkNode)
  assert.equal(exportedWorkNode.attributes.runningColor, runtimeRuleColor)
  assert.equal(exportedWorkNode.propertyFallbacks.state, 'running')

  console.log('Loading the exact exported work directly in a fresh standalone runtime')
  await runtimePage.goto(`${baseUrl}#/runtime`, { waitUntil: 'networkidle' })
  await runtimePage.getByText('DSJ', { exact: true }).waitFor()
  await runtimePage.getByText('独立只读运行器', { exact: true }).waitFor()
  assert.equal((await localDatabaseNames(runtimePage)).includes('scada-editor-lab'), false)
  await runtimePage.getByLabel('选择独立运行作品包文件', { exact: true }).setInputFiles({
    name: `${workName}.scada-work.json`,
    mimeType: 'application/json',
    buffer: Buffer.from(exportedWorkDocument),
  })
  await runtimePage.getByText(workName, { exact: true }).waitFor()
  await runtimePage.locator('.standalone-runtime-canvas canvas').first().waitFor({ state: 'visible' })
  await canvasHasColor(runtimePage, '.standalone-runtime-canvas canvas', {
    alphaMin: 200,
    redMin: 110,
    redMax: 140,
    greenMin: 40,
    greenMax: 80,
    blueMin: 220,
    blueMax: 255,
  })
  assert.equal(await runtimePage.locator('.workspace-shell').count(), 0)
  assert.equal(await runtimePage.locator('.studio-shell').count(), 0)
  assert.equal(
    (await localDatabaseNames(runtimePage)).includes('scada-editor-lab'),
    false,
    'standalone rendering remains package-scoped and does not install the dependency',
  )

  assert.deepEqual(pageErrors, [], `browser page errors: ${pageErrors.join(' | ')}`)
  console.log(
    'UX1.6 dogfood acceptance passed: a new user starts from the Palette, places a primitive on Canvas, clears selection through blank Canvas space without a pseudo-root, relocates it through Navigator, configures it in Inspector, imports and customizes managed SVG plus PNG, previews, saves/reopens, exports/imports the component package in a fresh browser, places it in SCADA Workbench, exports exact work-package dependency closure, and renders the exact artifact in a fresh standalone runtime without learning VisualLayerKind, assetRef or renderer internals.',
  )
} catch (error) {
  // Preserve each isolated surface without masking the original assertion.
  await mkdir('artifacts', { recursive: true })
  await Promise.allSettled([
    authorPage.screenshot({ path: 'artifacts/managed-svg-authoring-failure.png' }),
    importPage.screenshot({ path: 'artifacts/managed-svg-import-failure.png' }),
    runtimePage.screenshot({ path: 'artifacts/managed-svg-runtime-failure.png' }),
  ])
  console.error('Managed SVG page errors:', pageErrors)
  throw error
} finally {
  await authorContext.close()
  await importContext.close()
  await runtimeContext.close()
  await browser.close()
}
