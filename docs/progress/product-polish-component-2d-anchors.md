# 2D-1C: Component visual anchors authoring and interactive canvas positioning

## Gate and authority

- Date: 2026-12-07
- Work item: `2D-1C` (Stage 1 of the 2D Component Authoring & Scene Editing stabilization sequence in `PLAN.md` §11.5)
- Deliverable status: `implemented` (exact-PR CI and browser checks recorded on the PR)
- Execution gate: 2D Component Authoring & Scene Editing stabilization under accepted M6–M9, M6.3P1, and M10-R0 boundaries (`M10A` remains `active`/paused after PR #229; `M10B`–`M10G` remain `not-started`)
- Architecture authority:
  - `PLAN.md` §3.4 (Visual Anchors are pure geometry, not runtime ports), §11.5 (`2D-1C` batch scope)
  - `docs/governance/m10-3d-delivery-governance.md` (R0 portable capability consistency)
  - `AGENTS.md` (one committed user gesture = one undoable command; renderer-independent domain logic)
- Base revision: `main@e742964` (PR #230 merge)
- Branch: `polish/component-2d-anchors-authoring`

## Implemented

- **Renderer-independent anchor authoring authority (`src/features/component-library/component-anchors.ts`)**:
  - Exports `ANCHOR_EDGE_PRESETS`, `clampNormalizedAnchorCoord`, `inferAnchorOutwardVector`, `pixelToNormalizedAnchorPosition`, `normalizedToPixelAnchorPosition`, `nextUniqueAnchorId`, `createDefaultVisualAnchor`, `addFourSideAnchors`, `updateAnchorAtIndex`, `moveAnchorById`, and `nudgeAnchorById`.
  - Enforces safe, unique anchor IDs (`^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$`), `[0..1]` normalized coordinate clamping, positive `snapRadius` guarding, edge/corner outward normal inference, and non-overlapping sequential default placement.
- **Component Contract Anchors tab (`src/features/component-library/ComponentEditorPage.tsx`, `ComponentContractEditor.tsx`)**:
  - Exposes the `{ value: 'anchors', label: '连接点' }` tab in both `TRUSTED_INSPECTOR_TABS` and `PORTABLE_INSPECTOR_TABS` without altering existing capability-boundary `Actions`/`Events` tab assertions.
  - Hardens the `anchors` tab with `ContractKeyInput` validation (inline `.contract-anchor-error` alert and input value rollback on rejected empty/invalid/duplicate IDs), finite clamped coordinate updates, `+ 添加连接点`, and `+ 添加四向连接点` one-click preset buttons.
- **Interactive 2D canvas anchor overlay (`src/features/component-library/ComponentAnchorOverlay.tsx`, `ComponentVisualCanvas.tsx`, `toolbar-icons.tsx`, `component-editor.css`, `src/editor-toolbar-context.css`)**:
  - Renders a positioned DOM overlay (`.component-anchor-overlay`) over `.component-artboard` using Base UI `Pressable` handles so edge anchors at normalized `0` or `1` never clip at the Konva stage border and never pollute Konva canvas pixels.
  - Displays role-coded anchor markers (`neutral`, `source`, `target`, `both`) and outward routing arrows, with pointer-capture dragging (optional `0.05` normalized snapping when canvas snap is enabled; `Shift` disables snap; `Escape` cancels without mutating), one-command commit on pointer-up, keyboard arrow nudging (`0.01` / `Shift` `0.05`), and read-only display in Preview and built-in read-only components.
  - Adds a 28px `显示连接点` toolbar toggle (`AnchorPortIcon`) inside `viewToolbarHost` (updating `.component-canvas-commands` third-column minimum width to `128px` in `src/editor-toolbar-context.css` so compact/desktop toolbar budgets stay single-row) and shows `{anchors.length} 个连接点` in the canvas status bar.
- **Verification & CI registration**:
  - Added deterministic production-export check `scripts/check-component-anchors.ts` (registered in `.github/workflows/ci.yml`), covering coordinate clamping, outward normal inference, pixel/normalized snap conversion, 4-side presets, malformed/duplicate ID rejection, move/nudge helpers, local document & distributable v2 package round-trips, portable capability neutrality, and scoped Scene v8 connection validation.
  - Added end-to-end Chromium/Firefox browser smoke `scripts/pages-component-anchors-smoke.mjs` (syntax-checked in `ci.yml` and executed in `.github/workflows/component-editor-smoke.yml`).
- **Roadmap update (`PLAN.md`)**:
  - Marks `2D-1A/1B` as `accepted` (`main@e742964`, PR #230) and updates `2D-1C` to `implemented`.

## Explicitly not implemented

- No declarative Visual Rules or Animations authoring UI (`2D-1D`).
- No `CIO-T2` Layer Operation transient preview / atomic apply refactor (Stage 2).
- No Scene Editor `D2/D3`, Workspace `E`, or `DSL-AUTH` §3 step 1 integration (Stage 3).
- No schema/package version changes, no runtime-port semantics on anchors, no `M10A` closeout, and no `M10B+` 3D implementation.

## Compatibility and migration

- Scene v8, Component Package v2, Work Package v1, and IndexedDB storage schemas are unchanged; `definition.anchors` was already part of the accepted ComponentDefinition schema and SCADA connection anchor resolver (`src/components/anchors.ts`, `src/scene/validation-core.ts`, `StandaloneSceneRuntime.tsx`).
- Existing capability-consistency DOM assertions on `操作（未开放）` / `事件（未开放）` tabs and Component Studio toolbar layout assertions remain preserved.

## Verification

- `npm run build` — PASS (`tsc -b && vite build`)
- `npm run lint` — PASS (`oxlint .` 0 errors / 24 pre-existing warnings; UI primitive, C1 token, and StudioShell audits passed)
- `node scripts/check-model-check-registration.mjs` — PASS (69 deterministic checks registered in CI)
- `node --check scripts/pages-component-anchors-smoke.mjs` — PASS
- `npx --yes tsx scripts/check-component-anchors.ts` — PASS
- Affected existing deterministic checks (`check-component-authoring-lifecycle.ts`, `check-component-capability-consistency.ts`, `check-distributable-component-package.ts`, `check-scoped-scene-validation.ts`, `check-user-component-activation.ts`) — PASS
- Remote PR CI (`CI` + `Component Editor Browser Checks`, including `pages-component-anchors-smoke.mjs`, `pages-component-toolbar-smoke.mjs`, and all existing browser smokes) — verified on PR head before merge.

## Risks and follow-up

- Anchors remain strictly geometric connection points (`PLAN.md` §3.4); deleting or renaming an anchor on a component already referenced by existing SCADA connections will fail closed in Scene v8 validation for those connections until reattached or reverted.
- Next author bottleneck is declarative Visual Rules & Animations authoring UI (`2D-1D`).

## Next eligible work item

- `2D-1D`: Component Workbench authoring UI for M9 Attribute/Property-aware `visual.rules` (including managed SVG tag targets) and `visual.animations` using existing reference reconciliation and single-command history (not started by this PR).
