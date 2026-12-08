import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import ts from 'typescript'

const SRC_DIR = path.resolve('src')

const ALLOWED_LAYER_DEPS = {
  shared: new Set([]),
  geometry: new Set([]),
  assets: new Set([]),
  styles: new Set([]),
  storage: new Set(['shared']),
  'component-system': new Set(['shared', 'assets']),
  scene: new Set(['shared', 'geometry', 'component-system']),
  'scene3d-draft': new Set(['shared', 'component-system', 'scene']),
  runtime: new Set(['shared', 'component-system', 'scene']),
  packages: new Set(['shared', 'component-system', 'scene', 'storage']),
  persistence: new Set(['shared', 'component-system', 'scene', 'storage', 'packages']),
  ui: new Set(['shared', 'styles']),
  editor: new Set(['shared', 'geometry', 'component-system', 'scene', 'persistence', 'ui', 'styles']),
  renderer: new Set(['shared', 'geometry', 'component-system', 'scene', 'runtime', 'ui', 'editor', 'styles']),
  'features/runtime': new Set(['shared', 'component-system', 'scene', 'runtime', 'packages', 'renderer', 'ui', 'editor', 'styles']),
  'features/scada-editor': new Set(['shared', 'geometry', 'component-system', 'scene', 'runtime', 'packages', 'persistence', 'renderer', 'ui', 'editor', 'styles']),
  'features/component-library': new Set(['shared', 'geometry', 'component-system', 'scene', 'runtime', 'packages', 'persistence', 'ui', 'editor', 'styles']),
  'features/ui-states': new Set(['ui', 'editor', 'styles']),
  'features/workspace': new Set(['shared', 'component-system', 'scene', 'packages', 'persistence', 'ui', 'editor', 'styles', 'features/scada-editor', 'features/component-library']),
  root: new Set(['styles', 'ui', 'editor', 'persistence', 'features/workspace', 'features/runtime', 'features/ui-states']),
}

function walk(dir) {
  const results = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) results.push(...walk(full))
    else results.push(full)
  }
  return results
}

function layerOf(relPath) {
  const parts = relPath.split('/')
  if (parts[0] !== 'src') return null
  if (parts.length === 2) return 'root'
  if (parts[1] === 'features' && parts.length >= 3) return `features/${parts[2]}`
  return parts[1]
}

function resolveImport(fromFile, spec) {
  const clean = spec.split('?')[0]
  if (!clean.startsWith('.')) return null
  const base = path.resolve(path.dirname(fromFile), clean)
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.css`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
  ]
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return path.relative(process.cwd(), candidate).replace(/\\/g, '/')
    }
  }
  return null
}

const violations = []

// 1. Structural hygiene guards
for (const retiredDir of ['src/components', 'src/features/scada-works']) {
  if (existsSync(retiredDir)) {
    violations.push(`Retired directory must stay removed: ${retiredDir}`)
  }
}
for (const entry of readdirSync(SRC_DIR, { withFileTypes: true })) {
  if (entry.isFile() && entry.name.endsWith('.css')) {
    violations.push(`Root stylesheet must live in src/styles/: src/${entry.name}`)
  }
}

// 2. Layer dependency direction + acyclicity checks
const observedEdges = new Map()
const codeFiles = walk(SRC_DIR).filter((file) => /\.(ts|tsx)$/.test(file) && !file.endsWith('.d.ts'))

for (const absFile of codeFiles) {
  const relFile = path.relative(process.cwd(), absFile).replace(/\\/g, '/')
  const fromLayer = layerOf(relFile)
  if (!fromLayer || !(fromLayer in ALLOWED_LAYER_DEPS)) {
    violations.push(`Unrecognized src layer for ${relFile}: ${fromLayer ?? '<none>'}`)
    continue
  }

  const allowed = ALLOWED_LAYER_DEPS[fromLayer]
  const source = readFileSync(absFile, 'utf8')
  const sf = ts.createSourceFile(absFile, source, ts.ScriptTarget.Latest, false)

  function checkSpec(spec) {
    const resolved = resolveImport(absFile, spec)
    if (!resolved) return
    const toLayer = layerOf(resolved)
    if (!toLayer || toLayer === fromLayer) return

    if (!observedEdges.has(fromLayer)) observedEdges.set(fromLayer, new Set())
    observedEdges.get(fromLayer).add(toLayer)

    if (!allowed.has(toLayer)) {
      violations.push(`Disallowed cross-layer import: ${relFile} (${fromLayer}) -> ${resolved} (${toLayer})`)
    }
  }

  function visit(node) {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      checkSpec(node.moduleSpecifier.text)
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length === 1 &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      checkSpec(node.arguments[0].text)
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
}

// 3. Cycle detection on the observed layer graph
const color = new Map() // 0 = unvisited, 1 = visiting, 2 = done
const stack = []
function dfs(node) {
  color.set(node, 1)
  stack.push(node)
  for (const next of observedEdges.get(node) ?? []) {
    const state = color.get(next) ?? 0
    if (state === 1) {
      const cycleStart = stack.indexOf(next)
      violations.push(`Layer dependency cycle detected: ${[...stack.slice(cycleStart), next].join(' -> ')}`)
    } else if (state === 0) {
      dfs(next)
    }
  }
  stack.pop()
  color.set(node, 2)
}
for (const layer of observedEdges.keys()) {
  if ((color.get(layer) ?? 0) === 0) dfs(layer)
}

if (violations.length > 0) {
  console.error('Module boundary audit failed:')
  for (const violation of violations) console.error(`- ${violation}`)
  process.exitCode = 1
} else {
  console.log(
    `Module boundary audit passed: ${codeFiles.length} src modules respect acyclic unidirectional layer boundaries.`,
  )
}
