import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { MODEL_CHECKS } from './run-model-checks.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const workflow = readFileSync(root + '.github/workflows/ci.yml', 'utf8')
const { scripts } = JSON.parse(readFileSync(root + 'package.json', 'utf8'))
const commands = workflow.split('\n').filter((line) =>
  /^\s+(?:run: )?(?:node |npx --yes tsx |npm (?:run |test\b))/.test(line),
)

// Follow only npm scripts actually invoked by CI, not unrelated package entries.
for (const command of Array.from(commands)) {
  const runMatch = command.match(/\bnpm run ([\w:-]+)/)
  if (runMatch && scripts[runMatch[1]]) {
    commands.push(scripts[runMatch[1]])
  } else if (/\bnpm test\b/.test(command) && scripts.test) {
    commands.push(scripts.test)
  }
}

const executed = new Set(commands.flatMap((command) =>
  [...command.matchAll(/(?:^|\s|&&\s*)\b(?:node|npx --yes tsx) (scripts\/check-[\w.-]+\.(?:ts|mjs))(?=\s|$)/g)]
    .map((match) => match[1]),
))

// When CI executes run-model-checks.mjs (directly or via `npm test`), include
// this registration guard and every check explicitly registered in MODEL_CHECKS.
const runsModelRunner = commands.some((command) =>
  /\bnode scripts\/run-model-checks\.mjs\b/.test(command),
)
if (runsModelRunner) {
  executed.add('scripts/check-model-check-registration.mjs')
  for (const checkPath of MODEL_CHECKS) {
    executed.add(checkPath)
  }
}

const checks = readdirSync(root + 'scripts')
  .filter((name) => /^check-.*\.(?:ts|mjs)$/.test(name))
  .map((name) => 'scripts/' + name)
const missing = checks.filter((path) => !executed.has(path))
assert.deepEqual(missing, [], 'Every deterministic check must execute in CI; node --check is syntax evidence only')
console.log('Model check registration passed: ' + checks.length + ' checks execute in CI or its lint command.')
