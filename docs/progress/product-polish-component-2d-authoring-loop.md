# 2D-1A/1B: Component local lifecycle, metadata, and canvas-side preview debugging

## Gate and authority

- Date: 2026-12-07
- Work item: `2D-1A/1B` (Stage 1 of the 2D Component Authoring & Scene Editing stabilization sequence in `PLAN.md` §11.5)
- Deliverable status: `implemented` (exact-PR CI and browser checks recorded on the PR)
- Execution gate: 2D Component Authoring & Scene Editing stabilization under accepted M6–M9, M6.3P1, and M10-R0 boundaries (`M10A` remains `active`/paused after PR #229; `M10B`–`M10G` remain `not-started`)
- Architecture authority:
  - `PLAN.md` §§3.1–3.2, §3.11, §11.5
  - `docs/architecture/component-attributes-properties.md` (M9 Attribute / Property authority split)
  - `docs/governance/m10-3d-delivery-governance.md` (R0 portable capability consistency)
- Base revision: `main@e4d692cd14f2520f1b1e855c723f5affef4df79c` (PR #229 merge)
- Branch: `polish/component-2d-authoring-loop`

## Implemented

- **Pure lifecycle & preview normalization authority (`src/features/component-library/component-authoring-lifecycle.ts`)**:
  - `planComponentStatusTransition`: single production rule for local `draft ↔ ready` transitions; blocks built-in mutation and enforces `inspectPortableUserComponentCapability` so components declaring legacy Actions/Events fail closed and focus the offending contract tab.
  - `validateComponentCategoryEdit` and `validateComponentTypeEdit`: trims/validates non-empty category and safe type identifiers (`^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$`), locking `type` editing while `status === 'ready'` so active scenes are not silently broken.
  - `normalizeComponentPreviewAttributes`, `normalizeComponentPreviewProperties`, and `hasComponentPreviewOverrides`: keep M9 Attribute and Property namespaces strictly separate during transient preview sessions.
- **Component Editor local activation & metadata (`src/features/component-library/ComponentEditorPage.tsx`, `component-editor.css`)**:
  - Restores explicit local `草稿` / `可用` status switching via Base UI `Select` (`ariaLabel="组件状态"`) inside `.component-definition-header`, disabling `可用` whenever `!portableCapability.activatable`. Saving a new local component still defaults to `draft`; becoming `ready` is an explicit undoable command followed by Save, which refreshes live Studio activation and enables package export.
  - Adds compact `分类` and draft-only `类型` editing in `.component-definition-header` with Escape-cancel transaction protection and inline validation feedback.
- **Canvas Preview `attributeValues` fix & side-by-side Preview debugging (`ComponentEditorPage.tsx`, `ComponentPreviewValues.tsx`)**:
  - Passes normalized `previewAttributes` into `<ComponentVisualCanvas attributeValues={previewAttributes} />`, fixing the pre-existing bug where M9 Attribute-sourced Visual Rules failed to resolve in Component Workbench Preview.
  - Extends `ComponentPreviewValues` with a separate `.component-preview-attributes` section (using `ColorPickerInput` for color Attributes) and non-persisted `恢复默认` reset, while keeping `.component-preview-values` strictly for Properties.
  - Renders the live Preview panel exclusively on the active work page (`workPage === 'canvas'` → top of the right panel beside the canvas; `workPage === 'definition'` → inside the definition page), preventing duplicate DOM controls while letting authors inspect visual rules and animations live next to the canvas.
- **Roadmap update (`PLAN.md`)**:
  - Records PR #229 merge (`main@e4d692c`) and adds §11.5 establishing the 4-stage 2D Component Authoring & Scene Editing stabilization sequence ahead of resuming `M10A` closeout.
- **Verification & CI registration**:
  - Added deterministic production-export check `scripts/check-component-authoring-lifecycle.ts` (registered in `.github/workflows/ci.yml`).
  - Added end-to-end Chromium/Firefox browser smoke `scripts/pages-component-local-lifecycle-smoke.mjs` (syntax-checked in `ci.yml` and executed in `.github/workflows/component-editor-smoke.yml`).

## Explicitly not implemented

- No Component Anchors editor tab wiring or canvas anchor drag UI (`2D-1C`).
- No declarative Visual Rules or Animations authoring UI (`2D-1D`).
- No `CIO-T2` Layer Operation transient preview / atomic apply refactor (Stage 2).
- No Scene Editor `D2/D3`, Workspace `E`, or `DSL-AUTH` §3 step 1 integration (Stage 3).
- No schema/package version changes, no `M10A` closeout, and no `M10B+` 3D implementation.

## Compatibility and migration

- Scene v8, Component Package v2, Work Package v1, and IndexedDB storage schemas are unchanged.
- Existing new-draft save behavior remains `status: 'draft'` unless the user explicitly selects `可用`.
- Existing `.component-preview-values` DOM selectors and `.component-definition-page` button-count capability assertions remain preserved.

## Verification

- `npm run build` — PASS (`tsc -b && vite build`, 642 modules)
- `npm run lint` — PASS (`oxlint .` 0 errors / 24 pre-existing warnings; UI primitive, C1 token, and StudioShell audits passed)
- `node scripts/check-model-check-registration.mjs` — PASS (68 deterministic checks registered in CI)
- `node --check scripts/pages-component-local-lifecycle-smoke.mjs` — PASS
- `npx --yes tsx scripts/check-component-authoring-lifecycle.ts` — PASS
- Affected existing deterministic checks (`check-component-capability-consistency.ts`, `check-component-property-references.ts`, `check-component-interaction-schema.ts`, `check-portable-execution-boundary.ts`, `check-m9a2-authoring-authority.ts`, `check-m9b1-runtime-authority.ts`, `check-m9b2-package-scene-e2e.ts`, `check-user-component-activation.ts`, `check-distributable-component-package.ts`) — PASS
- Remote PR CI (`CI` + `Component Editor Browser Checks`, including `pages-component-local-lifecycle-smoke.mjs` and all 21 existing component editor browser smokes) — verified on PR head before merge.

## Risks and follow-up

- Changing a component's `category` or `type` in `draft` requires saving to persist; colliding with an existing component `type` fails closed on Save via `storage.ts`'s duplicate-type check with a user-visible message.
- Users still need UI authoring surfaces for Anchors (`2D-1C`) and Visual Rules / Animations (`2D-1D`) to author reactive multi-state components from scratch without SVG theme generation or manual fixtures.

## Next eligible work item

- `2D-1C`: expose the existing `ComponentContractEditor` Anchors tab in `ComponentEditorPage` and add interactive 2D anchor visualization/positioning on `ComponentVisualCanvas` (not started by this PR).
