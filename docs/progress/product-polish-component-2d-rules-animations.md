# 2D-1D: Declarative visual rules and animations authoring UI

## Gate and authority

- Date: 2026-12-07
- Work item: `2D-1D` (final batch of Stage 1 in the 2D Component Authoring & Scene Editing stabilization sequence in `PLAN.md` §11.5)
- Deliverable status: `implemented` (exact-PR CI and browser checks recorded on the PR)
- Execution gate: 2D Component Authoring & Scene Editing stabilization under accepted M6–M9, M6.3P1, and M10-R0 boundaries (`M10A` remains `active`/paused after PR #229; `M10B`–`M10G` remain `not-started`)
- Architecture authority:
  - `PLAN.md` §§3.1–3.2, §3.11, §11.5
  - `docs/architecture/component-attributes-properties.md` (M9 Attribute / Property authority split)
  - `docs/architecture/adr-component-input-output-composition.md` (private visual implementation vs public contract vs editor-only Layer Operations)
  - `docs/governance/m10-3d-delivery-governance.md` (R0 portable capability consistency)
- Base revision: `main@5848a2e` (PR #231 merge)
- Branch: `polish/component-2d-visual-rules-animations`

## Implemented

- **Renderer-independent Visual Rules & Animations authoring authority (`src/features/component-library/component-visual-rules-authoring.ts`)**:
  - Pure helpers for Visual Rule creation (`appendVisualRule`, `createDefaultVisualRule`), type-safe updates (`updateVisualRuleInVisual`, `setVisualRuleValueSourceMode`), M9 Attribute/Property value-source compatibility filtering (`compatibleRuleValueSources`), per-layer rule ordering (`moveVisualRuleInLayer`), removal (`removeVisualRuleFromVisual`), and managed SVG `svgTagId` scope switching.
  - Pure helpers for all 5 declarative Visual Animation kinds (`spin`, `move`, `scale`, `fade`, `blink`): creation (`appendVisualAnimation`), validated timing updates (`updateVisualAnimationTimingInVisual`), parameter clamping (`updateVisualAnimationParamsInVisual`), property/always activation updates (`updateVisualAnimationActivationInVisual`), and removal (`removeVisualAnimationFromVisual`).
- **M9 Attribute reference reconciliation hardening (`src/features/component-library/component-property-references.ts`, `ComponentAttributeContractEditor.tsx`)**:
  - Extends `ContractKeyRename` with optional `namespace?: 'property' | 'attribute'` (preserving backwards compatibility) and forwards Attribute renames from `ComponentAttributeContractEditor`.
  - Updates `reconcileVisualPropertyReferences` to reconcile `rule.valueSource` when `namespace === 'attribute'` on rename, kind/default mismatch, or deletion so editing Attributes never leaves dangling references that fail Save.
- **Dedicated `规则` and `动画` Layer Inspector tabs (`src/features/component-library/ComponentEditorPage.tsx`, `ComponentVisualRuleEditor.tsx`, `ComponentVisualAnimationEditor.tsx`, `component-editor.css`)**:
  - Keeps `Coding 开发` focused on the public contract (`definition`) and keeps the `图层操作` (`behaviors`) tab strictly pure for editor-only Layer Operations (`ComponentLayerMethodInspector`), while adding dedicated `规则` and `动画` tabs on the Layer Inspector (`图层检查器`) for private declarative presentation.
  - Supports condition Property/operator/value editing, managed SVG part (`svgTagId`) selection synced with canvas highlight, M9 `固定值` / `静态配置 Attribute` / `运行属性 Property` target value source switching, `ColorPickerInput` for color fields, per-layer rule reordering, all 5 animation kinds with timing and `始终运行` / `按运行属性条件触发` activation, one-click CTA to define Properties when none exist, and single-command undo/redo via existing `updatePackage('visual', ...)`.
- **Roadmap & verification**:
  - Updates `PLAN.md` §11.5 to mark merged PR #231 (`2D-1C`) as `accepted` at `main@5848a2e` and records `2D-1D` as `implemented`.
  - Adds deterministic production-export check `scripts/check-component-visual-rules-authoring.ts` (registered in `.github/workflows/ci.yml`).
  - Adds end-to-end Chromium/Firefox browser smoke `scripts/pages-component-rules-animations-smoke.mjs` (syntax-checked in `ci.yml` and executed in `.github/workflows/component-editor-smoke.yml`), authoring an Attribute, a Property, an Attribute-sourced Visual Rule, and a Property-triggered Blink animation purely via UI without IndexedDB fixture seeding, then verifying live canvas preview and reload persistence.

## Explicitly not implemented

- No `CIO-T2` Layer Operation transient preview / atomic apply refactor (Stage 2).
- No Component multi-layer batch property editing (Stage 2).
- No Scene Editor `D2/D3`, Workspace `E`, or `DSL-AUTH` §3 step 1 integration (Stage 3).
- No schema/package version changes, no `M10A` closeout, and no `M10B+` 3D implementation.

## Compatibility and migration

- Scene v8, Component Package v2, Work Package v1, and IndexedDB storage schemas are unchanged.
- Existing `图层操作` (`behaviors`) tab assertions in `pages-component-inspector-scope-smoke.mjs` and `pages-layer-methods-smoke.mjs` remain preserved verbatim.
- `reconcileVisualPropertyReferences` retains full compatibility with existing Property-rename callers (`namespace` defaults to `'property'`).

## Verification

- `npm run build` — PASS (`tsc -b && vite build`)
- `npm run lint` — PASS (`oxlint .` 0 errors / 0 new warnings; UI primitive, C1 token, and StudioShell audits passed)
- `node scripts/check-model-check-registration.mjs` — PASS (70 deterministic checks registered in CI)
- `node --check scripts/pages-component-rules-animations-smoke.mjs` — PASS
- `npx --yes tsx scripts/check-component-visual-rules-authoring.ts` — PASS
- Affected existing deterministic checks (`check-component-property-references.ts`, `check-managed-svg-visual-rules.ts`, `check-animation-model.ts`, `check-animation-blink-model.ts`, `check-component-capability-consistency.ts`, `check-component-authoring-lifecycle.ts`, `check-distributable-component-package.ts`) — PASS
- Remote PR CI (`CI` + `Component Editor Browser Checks`, including `pages-component-rules-animations-smoke.mjs`, `pages-component-inspector-scope-smoke.mjs`, and all existing browser smokes) — verified on PR head before merge.

## Risks and follow-up

- Visual Rules remain Property-conditioned and read Attributes/Properties strictly through M9 separated namespaces; deleting an Attribute or Property referenced by a Visual Rule removes the dangling rule atomically in the same undoable command so `Ctrl+Z` restores both.
- Stage 1 (`2D-1A/1B`, `2D-1C`, `2D-1D`) completes the core 2D component creation & debugging loop; next eligible stage is Stage 2 (`CIO-T2` + Component multi-select & canvas polish).

## Next eligible work item

- Stage 2 (`CIO-T2` + Component multi-select & canvas polish): Layer Operation owner/scope validation, transient test preview overlay, stale-run cancellation fence, one-command explicit apply, plus Component multi-layer batch properties and high-frequency canvas editing polish (not started by this PR).
