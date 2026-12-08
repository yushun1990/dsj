import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const baseUrl = (process.env.SCADA_PAGES_URL ?? 'https://yushun1990.github.io/scada/')
  .replace(/\/?$/, '/')
const componentUrl = `${baseUrl}#/components/new`
const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
const page = await context.newPage()
const pageErrors = []

page.on('pageerror', (error) => pageErrors.push(error.message))

function layerRow(name) {
  return page.locator('.component-layer-row', { hasText: name }).first()
}

async function selectLayers(names) {
  assert.ok(names.length > 0, 'selection must contain at least one layer')
  await layerRow(names[0]).click()
  for (const name of names.slice(1)) {
    await layerRow(name).click({ modifiers: ['Control'] })
  }
}

// The right-panel geometry inspector trails the Navigator selection by one
// React render; wait until the clicked row is active and the input values
// settle before touching them, otherwise reads land on the previous layer.
async function waitForInspectorSelection(name) {
  await page.locator('.component-layer-row.active').filter({ hasText: name }).first().waitFor()
  const inputs = page.locator('.component-layer-geometry-grid input')
  let previous = await inputs.nth(0).inputValue()
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await page.waitForTimeout(60)
    const current = await inputs.nth(0).inputValue()
    if (current === previous) return
    previous = current
  }
}

async function setGeometry(name, x, y) {
  await layerRow(name).click()
  await waitForInspectorSelection(name)
  const inputs = page.locator('.component-layer-geometry-grid input')
  assert.equal(await inputs.count(), 7, `geometry inspector missing for ${name}`)
  await inputs.nth(0).fill(String(x))
  await inputs.nth(1).fill(String(y))
}

async function readGeometry(name) {
  await layerRow(name).click()
  await waitForInspectorSelection(name)
  const inputs = page.locator('.component-layer-geometry-grid input')
  return {
    x: Number(await inputs.nth(0).inputValue()),
    y: Number(await inputs.nth(1).inputValue()),
    width: Number(await inputs.nth(2).inputValue()),
    height: Number(await inputs.nth(3).inputValue()),
  }
}

function assertClose(actual, expected, message) {
  assert.ok(
    Math.abs(actual - expected) < 0.001,
    `${message}: expected ${expected}, received ${actual}`,
  )
}

async function resetGeometry() {
  await setGeometry('txt_1', 8, 8)
  await setGeometry('txt_2', 32, 20)
  await setGeometry('txt_3', 80, 56)
}

async function assertAxis(names, axis, expected, commandName) {
  for (const name of names) {
    const geometry = await readGeometry(name)
    assertClose(geometry[axis], expected, `${commandName} ${name} ${axis}`)
  }
}

async function seedAnimationAuthoringFixture() {
  return page.evaluate(async () => {
    const componentId = decodeURIComponent(
      window.location.hash
        .replace(/^#\/components\//, '')
        .split('/')[0],
    )

    if (!componentId || componentId === 'new') {
      throw new Error(`Persisted component id missing from ${window.location.hash}`)
    }

    const database = await new Promise((resolve, reject) => {
      const request = window.indexedDB.open('scada-editor-lab', 2)
      request.addEventListener('success', () => resolve(request.result), { once: true })
      request.addEventListener(
        'error',
        () => reject(request.error ?? new Error('Failed to open IndexedDB fixture database')),
        { once: true },
      )
    })

    try {
      const record = await new Promise((resolve, reject) => {
        const transaction = database.transaction('components', 'readonly')
        const request = transaction.objectStore('components').get(componentId)
        request.addEventListener('success', () => resolve(request.result ?? null), { once: true })
        request.addEventListener(
          'error',
          () => reject(request.error ?? new Error('Failed to read component fixture record')),
          { once: true },
        )
      })

      if (!record || typeof record.document !== 'string') {
        throw new Error(`Persisted component ${componentId} missing`)
      }

      const entry = JSON.parse(record.document)
      entry.definition.properties = {
        ...entry.definition.properties,
        running: {
          title: 'Running',
          kind: 'boolean',
          defaultValue: false,
          bindable: true,
        },
      }
      entry.visual.layers = entry.visual.layers.filter(
        (layer) => layer.id !== 'animation-smoke-layer',
      )
      entry.visual.animations = (entry.visual.animations ?? []).filter(
        (animation) => animation.layerId !== 'animation-smoke-layer',
      )
      entry.visual.layers.push({
        id: 'animation-smoke-layer',
        name: 'Animation Smoke Rect',
        kind: 'vector',
        parentId: null,
        transform: {
          x: 190,
          y: 120,
          width: 120,
          height: 28,
          rotation: 0,
          scaleX: 1,
          scaleY: 1,
        },
        visible: true,
        opacity: 1,
        primitive: 'rect',
        style: {
          fill: '#2563eb',
          stroke: '#1e3a8a',
          strokeWidth: 2,
        },
      })
      // The dedicated animation authoring tab moved out of the inspector; seed
      // the declarative animation directly so the smoke keeps proving the
      // persisted model plus preview-only runtime overlay contract.
      entry.visual.animations.push({
        id: 'animation-smoke',
        kind: 'spin',
        enabled: true,
        layerId: 'animation-smoke-layer',
        degreesPerIteration: 180,
        timing: { durationMs: 800, delayMs: 50, iterations: 3, direction: 'reverse', easing: 'ease-in-out' },
        activation: { kind: 'property', propertyKey: 'running', operator: 'equals', compareValue: true },
      })

      const updatedAt = new Date().toISOString()
      entry.updatedAt = updatedAt
      await new Promise((resolve, reject) => {
        const transaction = database.transaction('components', 'readwrite')
        transaction.objectStore('components').put({
          ...record,
          document: JSON.stringify(entry),
          updatedAt,
        })
        transaction.addEventListener('complete', () => resolve(), { once: true })
        transaction.addEventListener(
          'abort',
          () => reject(transaction.error ?? new Error('Failed to persist component fixture')),
          { once: true },
        )
        transaction.addEventListener(
          'error',
          () => reject(transaction.error ?? new Error('Failed to persist component fixture')),
          { once: true },
        )
      })

      return entry.visual.layers.find(
        (layer) => layer.id === 'animation-smoke-layer',
      ).transform.rotation
    } finally {
      database.close()
    }
  })
}

async function readPersistedAuthoredAnimation() {
  return page.evaluate(async () => {
    const componentId = decodeURIComponent(
      window.location.hash.replace(/^#\/components\//, '').split('/')[0],
    )
    const database = await new Promise((resolve, reject) => {
      const request = window.indexedDB.open('scada-editor-lab', 2)
      request.addEventListener('success', () => resolve(request.result), { once: true })
      request.addEventListener(
        'error',
        () => reject(request.error ?? new Error('Failed to open IndexedDB fixture database')),
        { once: true },
      )
    })

    try {
      const record = await new Promise((resolve, reject) => {
        const transaction = database.transaction('components', 'readonly')
        const request = transaction.objectStore('components').get(componentId)
        request.addEventListener('success', () => resolve(request.result ?? null), { once: true })
        request.addEventListener(
          'error',
          () => reject(request.error ?? new Error('Failed to read component fixture record')),
          { once: true },
        )
      })
      const entry = record && typeof record.document === 'string'
        ? JSON.parse(record.document)
        : null
      const layer = entry?.visual?.layers?.find(
        (candidate) => candidate.id === 'animation-smoke-layer',
      )
      const animation = entry?.visual?.animations?.find(
        (candidate) => candidate.layerId === 'animation-smoke-layer',
      )

      return {
        rotation: layer?.transform?.rotation ?? null,
        animation: animation ?? null,
      }
    } finally {
      database.close()
    }
  })
}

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
  assert.equal(
    await page.locator('.component-layer-row.active').count(),
    0,
    'blank canvas click must clear Navigator layer selection',
  )
  await page.locator('.component-canvas-status .status-selection')
    .getByText('未选择图层', { exact: true })
    .waitFor()
}

async function saveAndWait() {
  await page.getByRole('button', { name: '保存' }).click()
  await page.getByText('组件已保存', { exact: true }).waitFor()
}

const layerNames = ['txt_1', 'txt_2', 'txt_3']
const alignCases = [
  ['左对齐', 'x', 8],
  ['水平居中', 'x', 44],
  ['右对齐', 'x', 80],
  ['顶对齐', 'y', 8],
  ['垂直居中', 'y', 32],
  ['底对齐', 'y', 56],
]

try {
  console.log(`Opening deployed Component Editor: ${componentUrl}`)
  await page.goto(componentUrl, { waitUntil: 'networkidle' })
  await page.locator('.studio-shell.component-studio-shell').waitFor()

  const canvasToolbar = page.getByRole('toolbar', { name: 'Studio 主工具栏' })
  assert.equal(await canvasToolbar.count(), 1, 'shared Studio toolbar must exist')
  assert.equal(
    await page.locator('.component-layer-root').count(),
    0,
    'Navigator must not render a synthetic component-root row',
  )
  await page.locator('.component-canvas-status .status-selection')
    .getByText('未选择图层', { exact: true })
    .waitFor()

  const snapButton = page.getByRole('button', { name: '吸附' })
  assert.equal(await snapButton.isEnabled(), true, 'snap must be available in design mode')
  assert.equal(await snapButton.getAttribute('aria-pressed'), 'true', 'snap defaults on')
  await snapButton.click()
  assert.equal(await snapButton.getAttribute('aria-pressed'), 'false', 'snap toggle turns off')
  await snapButton.click()
  assert.equal(await snapButton.getAttribute('aria-pressed'), 'true', 'snap toggle turns back on')

  assert.equal(
    await page.getByRole('button', { name: '组', exact: true }).count(),
    0,
    'Palette must not expose standalone Group creation',
  )
  const palette = page.getByRole('region', { name: '组件创作素材' })
  const addText = palette.getByRole('button', { name: '文本', exact: true })
  for (let index = 1; index <= 3; index += 1) {
    await addText.dblclick()
    await layerRow(`txt_${index}`).waitFor()
  }
  assert.equal(await page.locator('.component-layer-row').count(), 3, 'three top-level sibling layers created from Palette')

  await resetGeometry()

  await selectLayers(['txt_1', 'txt_2'])
  assert.equal(await page.locator('.component-layer-row.active').count(), 2, 'Navigator multi-selection selects two layers')
  assert.equal(await page.getByRole('button', { name: '左对齐' }).isEnabled(), true, 'align enabled for 2 layers')
  assert.equal(await page.getByRole('button', { name: '水平等距分布' }).isDisabled(), true, 'distribute disabled for 2 layers')
  assert.equal(await page.getByRole('button', { name: '组合选中图层' }).isEnabled(), true, 'group enabled for sibling layers')

  await selectLayers(layerNames)
  assert.equal(await page.locator('.component-layer-row.active').count(), 3, 'Navigator multi-selection selects three layers')
  assert.equal(await page.getByRole('button', { name: '水平等距分布' }).isEnabled(), true, 'horizontal distribute enabled for 3 layers')
  assert.equal(await page.getByRole('button', { name: '垂直等距分布' }).isEnabled(), true, 'vertical distribute enabled for 3 layers')

  for (const [commandName, axis, expected] of alignCases) {
    await resetGeometry()
    await selectLayers(layerNames)
    const command = page.getByRole('button', { name: commandName })
    assert.equal(await command.isEnabled(), true, `${commandName} enabled`)
    await command.click()
    await assertAxis(layerNames, axis, expected, commandName)
  }

  await resetGeometry()
  await selectLayers(layerNames)
  await page.getByRole('button', { name: '水平等距分布' }).click()
  let middle = await readGeometry('txt_2')
  assertClose(middle.x, 44, 'horizontal distribution middle x')

  await resetGeometry()
  await selectLayers(layerNames)
  await page.getByRole('button', { name: '垂直等距分布' }).click()
  middle = await readGeometry('txt_2')
  assertClose(middle.y, 32, 'vertical distribution middle y')

  await resetGeometry()
  const beforeGroup = {}
  for (const name of layerNames) {
    beforeGroup[name] = await readGeometry(name)
  }
  await selectLayers(layerNames)
  await page.getByRole('button', { name: '组合选中图层' }).click()
  assert.equal(await page.locator('.component-layer-row').count(), 4, 'group wrapper added')
  assert.equal(await layerRow('grp_1').count(), 1, 'deterministic explicit group wrapper created')
  assert.equal(await page.getByRole('button', { name: '拆分组合' }).isEnabled(), true, 'new group becomes selection')

  await page.getByRole('button', { name: '保存' }).click()
  await page.waitForFunction(() => window.location.hash !== '#/components/new')
  const savedUrl = page.url()
  assert.match(savedUrl, /#\/components\/component-/, 'save navigates to persisted component id')

  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('.studio-shell.component-studio-shell').waitFor()
  assert.equal(await page.locator('.component-layer-row').count(), 4, 'group hierarchy survives reload')
  assert.equal(await layerRow('grp_1').count(), 1, 'saved explicit group survives reload')

  await layerRow('grp_1').click()
  await page.getByRole('button', { name: '拆分组合' }).click()
  assert.equal(await page.locator('.component-layer-row').count(), 3, 'ungroup removes wrapper')

  for (const name of layerNames) {
    const actual = await readGeometry(name)
    const expected = beforeGroup[name]
    assertClose(actual.x, expected.x, `ungroup preserves ${name} x`)
    assertClose(actual.y, expected.y, `ungroup preserves ${name} y`)
    assertClose(actual.width, expected.width, `ungroup preserves ${name} width`)
    assertClose(actual.height, expected.height, `ungroup preserves ${name} height`)
  }

  await selectLayers(['txt_1', 'txt_2'])
  await page.getByRole('button', { name: '预览' }).click()
  assert.equal(await page.getByRole('button', { name: '左对齐' }).isDisabled(), true, 'preview disables align')
  assert.equal(await page.getByRole('button', { name: '组合选中图层' }).isDisabled(), true, 'preview disables group')
  assert.equal(await page.getByRole('button', { name: '吸附' }).isDisabled(), true, 'preview disables snap')

  await layerRow('txt_3').click({ modifiers: ['Control'] })
  assert.equal(await page.locator('.component-layer-row.active').count(), 3, 'preview keeps Navigator selection navigation')

  await page.getByRole('button', { name: '设计', exact: true }).click()
  await saveAndWait()
  assert.equal(await seedAnimationAuthoringFixture(), 0, 'animation fixture persists zero base rotation')
  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('.studio-shell.component-studio-shell').waitFor()
  await clearLayerSelection()

  const authored = await readPersistedAuthoredAnimation()
  assert.equal(authored.rotation, 0, 'authored animation must not mutate base rotation')
  assert.equal(authored.animation?.kind, 'spin', 'inspector persists spin kind')
  assert.equal(authored.animation?.degreesPerIteration, 180, 'inspector persists degrees')
  assert.equal(authored.animation?.timing?.durationMs, 800, 'inspector persists duration')
  assert.equal(authored.animation?.timing?.delayMs, 50, 'inspector persists delay')
  assert.equal(authored.animation?.timing?.iterations, 3, 'inspector persists finite iterations')
  assert.equal(authored.animation?.timing?.direction, 'reverse', 'inspector persists direction')
  assert.equal(authored.animation?.timing?.easing, 'ease-in-out', 'inspector persists easing')
  assert.equal(authored.animation?.activation?.kind, 'property', 'inspector persists property activation')
  assert.equal(authored.animation?.activation?.propertyKey, 'running', 'inspector targets public property')
  assert.equal(authored.animation?.activation?.compareValue, true, 'inspector persists property compare value')

  await page.reload({ waitUntil: 'networkidle' })
  await page.locator('.studio-shell.component-studio-shell').waitFor()
  await clearLayerSelection()

  const staticFrameA = await readSceneCanvasDataUrl()
  await page.waitForTimeout(250)
  const staticFrameB = await readSceneCanvasDataUrl()
  assert.equal(staticFrameA, staticFrameB, 'design mode must remain visually static after authored animation reload')

  await page.getByRole('button', { name: '预览' }).click()
  await page.waitForTimeout(120)
  const inactiveFrameA = await readSceneCanvasDataUrl()
  await page.waitForTimeout(260)
  const inactiveFrameB = await readSceneCanvasDataUrl()
  assert.equal(inactiveFrameA, inactiveFrameB, 'property=false must keep authored spin inactive')

  // Preview values live on the Coding 开发 work page; toggle there, then
  // return to the canvas page to sample the animated frames.
  await page.getByRole('button', { name: 'Coding 开发', exact: true }).click()
  await page.locator('.component-preview-values .ui-checkbox').click()
  await page.waitForTimeout(120)
  await page.getByRole('button', { name: '图形化设计', exact: true }).click()
  // Finite tracks use the Preview session clock, not a per-Property clock.
  // Navigation/auto-waiting can consume all 3 iterations before this sample.
  // Restart the session after setting the Property, then sample in-browser.
  await page.getByRole('button', { name: '设计', exact: true }).click()
  await page.getByRole('button', { name: '预览', exact: true }).click()
  await page.waitForTimeout(120)
  const animated = await page.locator('.konvajs-content canvas').first().evaluate(async (canvas) => {
    const before = canvas.toDataURL()
    await new Promise((resolve) => window.setTimeout(resolve, 300))
    return canvas.toDataURL() !== before
  })
  assert.equal(animated, true, 'property=true must visibly activate authored preview spin')
  assert.equal(
    (await readPersistedAuthoredAnimation()).rotation,
    0,
    'preview animation frames must not persist rotation back into component data',
  )

  assert.deepEqual(pageErrors, [], `browser page errors: ${pageErrors.join(' | ')}`)
  console.log('Pages smoke passed: Navigator is a real visual-layer forest; top-level component authoring, explicit grouping and blank-canvas selection clearing remain stable; spin is authored, persisted, property-gated and previewed without geometry mutation.')
  console.log(`Persisted test component URL: ${savedUrl}`)
} finally {
  await browser.close()
}
