import { spawn } from 'node:child_process'
import { readdir } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const ROOT_DIR = fileURLToPath(new URL('../', import.meta.url))
const TSX_BIN = path.join(
  ROOT_DIR,
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'tsx.cmd' : 'tsx',
)

export const MODEL_CHECKS = [
  'scripts/check-component-create-mode.ts',
  'scripts/check-component-preparation.ts',
  'scripts/check-component-layer-navigation.ts',
  'scripts/check-component-layer-order.ts',
  'scripts/check-line-layer-interaction.ts',
  'scripts/check-component-visual-primitives.ts',
  'scripts/check-visual-runtime.ts',
  'scripts/check-managed-svg-assets.ts',
  'scripts/check-managed-svg-parser-authority.mjs',
  'scripts/check-managed-svg-doctype-compatibility.ts',
  'scripts/check-managed-svg-authoring.ts',
  'scripts/check-managed-svg-geometry-authoring.ts',
  'scripts/check-managed-svg-visual-rules.ts',
  'scripts/check-visual-asset-raster-budget.ts',
  'scripts/check-managed-svg-portability.ts',
  'scripts/check-animation-runtime-adapters.ts',
  'scripts/check-animation-model.ts',
  'scripts/check-animation-fade-model.ts',
  'scripts/check-animation-blink-model.ts',
  'scripts/check-controlled-runtime-contract.ts',
  'scripts/check-controlled-runtime-session.ts',
  'scripts/check-controlled-script-protocol.ts',
  'scripts/check-controlled-script-codec.ts',
  'scripts/check-controlled-script-engine-contract.ts',
  'scripts/check-portable-execution-boundary.ts',
  'scripts/check-layer-methods.ts',
  'scripts/check-component-capability-consistency.ts',
  'scripts/check-component-authoring-lifecycle.ts',
  'scripts/check-component-anchors.ts',
  'scripts/check-component-visual-rules-authoring.ts',
  'scripts/check-scada-behavior-contract.ts',
  'scripts/check-component-authority-migration.ts',
  'scripts/check-built-in-authority-migration.ts',
  'scripts/check-m9a2-authoring-authority.ts',
  'scripts/check-m9b1-runtime-authority.ts',
  'scripts/check-m9b2-package-scene-e2e.ts',
  'scripts/check-scada-dsl.ts',
  'scripts/check-scada-dsl-semantics.ts',
  'scripts/check-scada-dsl-analysis.ts',
  'scripts/check-scada-dsl-runtime.ts',
  'scripts/check-scada-dsl-propagation-session.ts',
  'scripts/check-scada-dsl-propagation-rollback.ts',
  'scripts/check-scada-dsl-hardening.ts',
  'scripts/check-preview-component-state.ts',
  'scripts/check-preview-scada-integration.ts',
  'scripts/check-typed-action-event-contract.ts',
  'scripts/check-component-interaction-schema.ts',
  'scripts/check-component-property-references.ts',
  'scripts/check-scada-semantics-persistence.ts',
  'scripts/check-scoped-scene-validation.ts',
  'scripts/check-m10a-scene3d-contracts.ts',
  'scripts/check-scada-work-package.ts',
  'scripts/check-scada-work-transfer.ts',
  'scripts/check-standalone-work-runtime.ts',
  'scripts/check-storage-repositories.ts',
  'scripts/check-local-storage-migration.ts',
  'scripts/check-user-component-activation.ts',
  'scripts/check-distributable-component-package.ts',
  'scripts/check-component-package-transfer.ts',
  'scripts/check-runtime-adapter-lifecycle.ts',
  'scripts/check-reusable-component-packages.ts',
  'scripts/check-component-publication-contract.ts',
  'scripts/check-remote-component-repository.ts',
  'scripts/check-remote-component-installation.ts',
  'scripts/check-component-publication-client.ts',
  'scripts/check-server-publication-contract.mjs',
  'scripts/check-workspace-list-model.ts',
]

// Timing-sensitive checks (e.g. QuickJS WASM wall-clock timeout assertions) run
// isolated so parallel worker CPU contention cannot cause false interrupts.
const SERIAL_CHECKS = new Set([
  'scripts/check-layer-methods.ts',
])

function runCommand(command, args) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd: ROOT_DIR,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env,
    })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk) => { stdout += chunk })
    child.stderr.on('data', (chunk) => { stderr += chunk })
    child.on('error', (error) => {
      resolve({ code: 1, stdout, stderr: `${stderr}\n${error.message}`.trim() })
    })
    child.on('close', (code) => {
      resolve({ code: code ?? 1, stdout, stderr })
    })
  })
}

async function collectFiles(dir, extension) {
  const entries = await readdir(dir, { withFileTypes: true })
  const results = []
  for (const entry of entries) {
    const target = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...await collectFiles(target, extension))
    } else if (entry.isFile() && target.endsWith(extension)) {
      results.push(path.relative(ROOT_DIR, target).replace(/\\/g, '/'))
    }
  }
  return results.sort()
}

async function runPool(items, concurrency, worker) {
  const failures = []
  let cursor = 0
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++
      const item = items[index]
      const result = await worker(item)
      if (!result.ok) {
        failures.push(result)
      }
    }
  })
  await Promise.all(workers)
  return failures
}

async function main() {
  const startedAt = Date.now()

  // 1. Always enforce check registration first.
  const registration = await runCommand(process.execPath, ['scripts/check-model-check-registration.mjs'])
  if (registration.stdout) process.stdout.write(registration.stdout)
  if (registration.code !== 0) {
    if (registration.stderr) process.stderr.write(registration.stderr)
    process.exitCode = registration.code
    return
  }

  // 2. Run all deterministic model & contract checks with bounded concurrency.
  const configured = Number(process.env.SCADA_TEST_CONCURRENCY)
  const defaultConcurrency = Math.min(4, Math.max(1, os.availableParallelism()))
  const concurrency = Number.isInteger(configured) && configured > 0 ? configured : defaultConcurrency

  const parallelChecks = MODEL_CHECKS.filter((checkPath) => !SERIAL_CHECKS.has(checkPath))
  const serialChecks = MODEL_CHECKS.filter((checkPath) => SERIAL_CHECKS.has(checkPath))

  const runCheck = async (checkPath) => {
    const command = checkPath.endsWith('.ts') ? TSX_BIN : process.execPath
    const result = await runCommand(command, [checkPath])
    return { ok: result.code === 0, checkPath, ...result }
  }

  const modelFailures = [
    ...await runPool(parallelChecks, concurrency, runCheck),
    ...await runPool(serialChecks, 1, runCheck),
  ]

  if (modelFailures.length > 0) {
    for (const failure of modelFailures) {
      console.error(`\nFAILED: ${failure.checkPath} (exit ${failure.code})`)
      if (failure.stdout.trim()) console.error(failure.stdout.trim())
      if (failure.stderr.trim()) console.error(failure.stderr.trim())
    }
    process.exitCode = 1
    return
  }

  // 3. Syntax-check every .mjs script under scripts/ and every .js file under server/src/.
  const syntaxTargets = [
    ...await collectFiles(path.join(ROOT_DIR, 'scripts'), '.mjs'),
    ...await collectFiles(path.join(ROOT_DIR, 'server', 'src'), '.js'),
  ]
  const syntaxFailures = await runPool(syntaxTargets, concurrency, async (target) => {
    const result = await runCommand(process.execPath, ['--check', target])
    return { ok: result.code === 0, checkPath: target, ...result }
  })

  if (syntaxFailures.length > 0) {
    for (const failure of syntaxFailures) {
      console.error(`\nSYNTAX CHECK FAILED: ${failure.checkPath}`)
      if (failure.stderr.trim()) console.error(failure.stderr.trim())
    }
    process.exitCode = 1
    return
  }

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1)
  console.log(
    `All ${MODEL_CHECKS.length} model checks and ${syntaxTargets.length} syntax checks passed in ${elapsedSec}s (concurrency=${concurrency}).`,
  )
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main()
}
