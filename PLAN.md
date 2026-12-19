# SCADA Editor Lab Development Plan

## 1. Purpose

`PLAN.md` is the **authoritative current execution roadmap and architecture gate** for this repository.

Keep this file focused on current architecture, accepted boundaries and what happens next. Detailed evidence belongs under `docs/progress/`; detailed design belongs under `docs/architecture/`.

When this file and an older progress note disagree about the current execution gate, this file wins.

---

## 2. Product direction

DSJ lets an author draw a reusable component, place it in a 2D Scene, connect
it to external information, preview it and open that work on another host.
An operator can inspect a view or deliberately request an external
operation. A drawing with no device is already useful.

**CAM-ARCH is `accepted`.** The project owner accepted the [2D authoring
architecture](docs/architecture/adr-component-authoring-model.md) merged in
[#239](https://github.com/yushun1990/dsj/pull/239) at
[`1cdf0a1`](https://github.com/yushun1990/dsj/commit/1cdf0a1713d460b8afc6f59289ac11396a27a6bf).
The architectural proposals in [#233](https://github.com/yushun1990/dsj/pull/233)
and [#237](https://github.com/yushun1990/dsj/pull/237) are `superseded` by #239.
[Experimental findings](docs/architecture/adr-component-authoring-model.md#4-逐项审视已有设计)
remain evidence only.

**Current work** is T · Tank. On 2026-12-19 the project owner approved the
[implementation scope](docs/reviews/cam-t/README.md) after
[#240](https://github.com/yushun1990/dsj/pull/240) merged at `62ec8d9`.
[Implementation](#115-2d-component-authoring-and-scene-editing-stabilization-sequence)
is `active`. Product acceptance requires the [2D evidence matrix](docs/acceptance/cam-2d.md)
on a candidate that authors, saves and runs the work.

## 3. Accepted design constraints

The project owner has set a greenfield direction.

- Derive each capability from the task it enables. The implementation and
  prior ADRs document experiments. Historical acceptance records remain
  useful evidence of what was tried.
- Experimental artifacts impose no compatibility obligations. Replace or
  remove a design when warranted. Drop the R phase, legacy migrations,
  compatibility adapters, dual interpreters, old-format editing and package
  upgrade paths.
  Validate the artifact being opened and the capabilities actually available.
- A component instance can use zero, one or many devices from the first
  binding task. Justify each reference by the value or operation it names.
- Start with precise DSL expressions for logic. Use spatial editing,
  discovery, completion, diagnostics and debugging where they help. Compare
  alternatives on real tasks before adding another way to author logic.
- Keep device management, freshness policy, authorization, automation and
  industrial control with external providers. Missing external guarantees
  limit what DSJ can offer.
- Use the minimum authoring and execution model each task needs. Neither a
  common language nor a private program per component is a prerequisite.

The following constraints apply across the tasks.

- One committed edit produces one undoable command. Local drafts, selection,
  Preview input and display state stay separate from the deliverable.
- Authored logic cannot run unrestricted code or access host objects.
  Validate contracts without a renderer. Validate exact resource closure
  before opening portable content. No hidden installation or remote fetch.
- Keep 2D and 3D geometry separate. Scene v8 is the current 2D experiment.
  This decision leaves document shapes unchanged. Both dimensions use one
  semantic runtime. Keep Konva and any future lazy Three/R3F inside presentation.
- Preview has no external operation access. Standalone execution uses only
  the supplied work and explicitly provided external capabilities.

## 4. Milestone status

The entries here and the closeouts in §§6–9 record past experiments.
Their format numbers, migration work and implementation choices do not
constrain the new 2D design. §10 records the separate, paused 3D program.

Early prototypes covered the Workspace shell, canvas, editing history and
visual connections (M0–M3).

```text
M4 Generic component kernel / registry                         accepted
M5 SCADA Runtime v0.1                                          accepted
M6 Component Workbench + scene semantics                       accepted · 2026-08-30
M7 Packaging / adapter foundation / reusable components         accepted · 2026-08-31
M8 Portable SCADA Work + Standalone Runtime                     accepted · 2026-09-02
M9A1 Attribute / Property schema + migration authority          accepted · 2026-09-02
M9A2 Workbench + Inspector authority separation                 accepted · 2026-09-02
M9B1 Runtime Attribute / Property authority split               accepted · 2026-09-03
M9B2 Package / Scene compatibility + end-to-end acceptance      accepted · 2026-09-03
M9 Component Attribute / Property Authority Split               accepted · 2026-09-03
M6.3P1 Component Visual Asset Authoring Patch                   accepted · 2026-09-05
M10 3D Scene Editor governance/design baseline                  accepted · 2026-09-25
M10-R0 Readiness remediation                                    accepted · 2026-09-27
M10A 3D architecture contract + measured spike                   active
M10B–M10G 3D implementation gates                               not-started
```

Detailed evidence: `docs/progress/`.

---

## 5. Accepted 2D responsibility boundaries

| Owner | State or operation | Example |
| --- | --- | --- |
| Component | Input constraints, appearance, local gestures and typed intentions. A parent can map public inputs and handle or forward intentions | Station supplies Pump with measured speed and forwards a frequency request in Hz |
| Scene | Placement, a suitable source for each input, explicit view or operation destinations | A drive supplies feedback while a separate PLC exposes the operation |
| Editor | Source edits, diagnostics, undo, isolated simulation | Inspect every read and operation affected by a device change |
| Runtime | Evaluate current inputs, isolate state per live instance, commit a gesture before its single possible external call | A 32.5 Hz draft survives a 20 to 21 Hz readback change. An outcome belongs only to its originating attempt |
| External facilities | Identity, capability meaning, current usable values or invalidation, permissions, execution and outcomes | A request can be refused. Only new feedback updates a measured value |

A public operation intention may be intentionally unbound. The affected
control is unavailable and issues zero external calls. A declared mapping
must resolve unambiguously at each authored step. Reject duplicate,
ambiguous, dangling or incompatible mappings. A valid reference to a
capability missing in this environment affects only its dependents (O1).
See [execution boundaries](docs/architecture/adr-component-authoring-model.md#3-责任边界).
The existing experiments can behave differently. Grammar, schemas, host
APIs and implementation remain outside this decision.

<details>
<summary>Historical evidence for M7, M8, M9 and M6.3P1</summary>

## 6. M7 closeout — accepted · 2026-08-31

Accepted boundaries:

- M7A1 transport-neutral distributable component package codec
- M7A2 explicit browser component export/import
- M7B1 protocol-neutral `ManagedRuntimeAdapter` lifecycle
- M7B2 concrete transport selection decision: **defer until a real target exists**
- M7C1 reusable portable starter packages

Final M7 accepted revision:

`main@247b66feb48195c25f43c82b6e07d22975e447ff`

Record: `docs/progress/m7-closeout.md`.

---

## 7. M8 Portable SCADA Work + Standalone Runtime — accepted · 2026-09-02

M8 product path:

```text
saved SCADA work
+ required portable dependencies
    ↓
dependency-complete work artifact
    ↓ explicit browser transfer
fresh browser
    ↓ direct standalone load
read-only runnable SCADA surface
```

Accepted gates:

- M8A1 Registry-scoped Scene validation
- M8A2 Portable SCADA work package codec
- M8A3 Explicit browser work transfer
- M8B1 Standalone/read-only runtime shell
- M8A4 Portable visual resource closure
- M8B2 Standalone canonical semantic parity

The first M8 closeout review correctly blocked closure after M8B1 on two demonstrated gaps:

1. component dependency closure was not yet full SVG/Image resource closure
2. standalone rendering did not yet execute accepted persisted Scene v7 semantics

M8A4 and M8B2 repaired those gaps directly at the existing package/runtime authority boundaries.

Final M8 accepted revision:

`main@b967c0f515e3b4e52a4ecab5c56e275f1a63c6ea`

Final evidence:

- PR #110 final head `2d1328a637d9acafc3d9d5806c39b2b0e315981f`
- PR CI #770 passed
- main CI #771 (`33591388326`) passed
- Deploy GitHub Pages #245 (`33591388105`) passed
- Pages Browser Smoke #196 (`33591427942`) passed

The deployed standalone proof covered the then-current Scene v7 path:

```text
.scada-work.json
    ↓ exact portable dependency closure
self-contained SVG/Image resource renders
    ↓
canonical Scene v7 semantics restored / compiled / attached
    ↓
authored valve state=closed → effective runtime state=open
    ↓
existing component-private Visual Rule renders green
    ↓
no authoring chrome
no Studio IndexedDB initialization
```

Closeout record: `docs/progress/m8-closeout.md`.

Historical blocked review: `docs/progress/m8-closeout-review.md`.

Do not create M8B3 merely to continue numbering.
Concrete runtime transport remains separately deferred by M7B2.

---

## 8. M9 Component Attribute / Property Authority Split — accepted · 2026-09-03

Architecture authority:

`docs/architecture/component-attributes-properties.md`

M9 corrects the previously conflated public Property namespace so authored presentation/configuration and runtime semantic state have distinct authority.

Accepted public contract:

```text
Component
├─ Attributes      authored static configuration
├─ Properties      runtime semantic values / binding targets
├─ Actions
├─ Events
└─ Anchors
```

### M9A1 Schema / SDK + versioned migration authority — accepted · 2026-09-02

M9A1 established the structural authority required before UI/runtime migration:

- first-class `attributes` and `properties` in `ComponentDefinition`;
- deterministic legacy field classification with ambiguous cases failing closed;
- Scene v8 separates instance `attributes` from `propertyFallbacks`;
- component/package codecs normalize legacy input through explicit migration rather than dual live authority;
- component-private authored-state migration hook handles safe component-specific value evolution while final current-schema validation remains mandatory;
- built-ins/starter packages use the current Attribute-aware contract;
- Pump `state` is semantic (`stopped/running/manual/warning/alarm`) instead of encoding palette names;
- Pump presentation colors are authored Attributes;
- SCADA DSL v1 uses only `$self` / `$device`, cannot target Attributes, and lowers to structured persisted semantics.

Key records:

- `docs/progress/m9a1-0-contract-freeze.md`
- `docs/progress/m9a1.4-dsl-symbol-contract.md`
- PR #117 DSL v1 migration
- PR #118 built-in / starter migration

### M9A2 Component Workbench + SCADA Inspector separation — accepted · 2026-09-02

Goal:

> Make the schema authority visible and enforceable in normal authoring without changing runtime execution authority prematurely.

Accepted surface:

- Component Workbench exposes independent `Attributes` and `Properties` contract sections;
- Attribute contract editing has no `bindable` control;
- SCADA Inspector renders `组件配置 · Attributes` separately from `运行属性 · Properties`;
- Attribute edits write `SceneNode.attributes` only;
- Property fallback edits write `SceneNode.propertyFallbacks` only;
- binding controls are generated only from `definition.properties[key].bindable`;
- Pump provides representative proof: `runningColor` is authored configuration while `state` is a bindable runtime Property.

Record: `docs/progress/m9a2-authoring-authority-ui.md`.

M9A2 intentionally stopped before changing runtime execution authority. M9B1 carries that accepted authoring split through Preview, Renderer, Actions and private visual evaluation.

### M9B1 Runtime Attribute / Property authority split — accepted · 2026-09-03

Goal:

> Carry the already-separated authored/runtime authorities through Preview, Renderer, Component Actions and component-private visual evaluation.

Accepted surface:

- Value Binding continues to write Properties only;
- runtime telemetry/derived updates cannot mutate authored Attributes;
- Preview/runtime owns an immutable authored Attribute snapshot separately from the effective Property store;
- Renderer receives explicit `attributes` plus one deterministic effective `properties` snapshot;
- Component Action handlers observe the same effective Property truth as Renderer and receive authored Attributes through an explicit separate namespace;
- component-private Visual Rules evaluate with explicit Attribute and Property namespaces;
- rule target values can explicitly source authored Attributes or effective Properties without flattening;
- missing private visual sources fail validation;
- Pump authored color Attributes are an end-to-end runtime proof: semantic `state` selects an authored presentation Attribute instead of a hard-coded runtime palette;
- Attribute edits remain authoring operations and do not enter telemetry propagation/history paths;
- legacy persistence fixtures remain migration inputs rather than becoming a second live runtime authority.

Do not flatten Attributes back into `ComponentProps`. The runtime API itself expresses the distinction.

Accepted merge: PR #120 → `main@9afa0f7fa543e00aa39c88c75b82a5beab4fe964`.

Record: `docs/progress/m9b1-runtime-authority.md`.

### M9B2 Package / Scene compatibility + end-to-end acceptance — accepted · 2026-09-03

Goal:

> Prove the M9 authority split survives every accepted M7/M8 distribution and standalone-runtime boundary without reopening runtime design.

Accepted in PR #121 and final deployed acceptance completed after PR #122 repaired one stale pre-M9 Pages assertion:

- portable `starter.process-valve` exposes authored `closedColor/openColor/faultColor` Attributes while `state` remains the bindable semantic Property;
- private Visual Rules source presentation color from explicit Attribute `valueSource` while activation remains Property-driven;
- component package v2 canonical export/import preserves Attribute / Property contract authority;
- canonical Scene v8 resolves Attribute defaults while preserving instance authored overrides and keeps `propertyFallbacks` separate;
- SCADA Work Package serialize/parse preserves both authorities and exact dependency closure;
- browser component and work transfer preserve the split in fresh browsers;
- standalone runtime exposes immutable authored Attribute and effective Property snapshots independently;
- persisted semantics derive `Property.state` without mutating authored Attribute or Property fallback state;
- private visual evaluation proves derived `state=open` selects instance-authored `openColor=#7c3aed` and renders purple;
- deployed reusable starter packages are v2 artifacts with explicit Attribute / Property namespaces.

Record: `docs/progress/m9b2-package-scene-e2e.md`.

### M9 closeout — accepted · 2026-09-03

Final M9 accepted revision:

`main@1584337ab620bed4a611b22257c85c1774548d60`

Final exact-main evidence:

- main CI #892 (`33733268754`) passed
- Deploy GitHub Pages #258 (`33733268872`) passed
- Pages Browser Smoke #209 (`33733329792`) passed

The final fresh-browser run passed component package transfer, SCADA work package transfer, standalone authored-Attribute/runtime-Property purple rendering, and reusable starter-package v2 import/activation against the exact deployed revision.

Closeout record: `docs/progress/m9-closeout.md`.

Do not create M9B3 merely to continue numbering.

---

## 9. M6.3P1 Component Visual Asset Authoring Patch — accepted · 2026-09-05

M6 already accepted the Component Workbench layered visual model, including SVG / Image internals, and M8 later accepted portable visual-resource closure. The missing file-ingest and SVG internal-element authoring flow was therefore treated as an **M6.3 completeness defect**, not a new numbered product milestone.

Detailed execution authority:

`docs/progress/m6.3p1-component-visual-asset-authoring-patch.md`

Closeout record:

`docs/progress/m6.3p1-closeout.md`

Accepted gates:

```text
M6.3P1.0 SVG asset/tag authority freeze                accepted
M6.3P1.1 local asset ingest + replace                  accepted
M6.3P1.2 SVG structure/tag authoring                   accepted
M6.3P1.3 SVG target + Visual Rule integration          accepted
M6.3P1.4 portability + deployed acceptance             accepted
```

Patch boundaries remain authoritative:

- Component Workbench local SVG/Image authoring only; do not turn this into a global media library;
- preserve the existing Component Visual Runtime boundary and do not expose arbitrary DOM / React / Konva authored access;
- imported distributable assets remain self-contained and compatible with M8 resource closure;
- SVG executable content, arbitrary script/event handlers and hidden network dependencies fail closed;
- do not build a full vector/path-point editor;
- Attribute / Property authority remains exactly as accepted by M9;
- normal SCADA Workbench complexity must not increase merely because Component Workbench gains richer private visual authoring.

Final accepted revision:

`main@ae5ae5253a00067b9ad27ade0c227b0b39ea7650`

Final exact-main evidence:

- main CI #947 (`33951665312`) passed;
- Deploy GitHub Pages #284 (`33951665307`) passed;
- Pages Browser Smoke #235 (`33951693075`) passed.

The deployed browser proof completed the normal local SVG/Image authoring path, stable internal tag editing, undo/redo, save/reload, explicit component-package transfer, normal SCADA placement, exact work-package dependency closure and fresh standalone rendering without manual JSON editing or Studio persistence.

Detailed P1.4 audit trail:

`docs/progress/m6.3p1.4-portability-deployed-acceptance.md`

No additional M6.3P1 sub-gate is authorized merely to continue numbering.

---

</details>

## 10. M10 3D Scene Editor program — governed · 2026-09-25

The 2026-09-25 readiness review authorizes a staged 3D program but does **not** declare a 3D product capability implemented.

Authority:

- review and finding register: `docs/reviews/2026-09-25-3d-editor-readiness-review.md`;
- architecture: `docs/architecture/3d-scene-editor.md`;
- execution/status protocol: `docs/governance/m10-3d-delivery-governance.md`;
- required evidence: `docs/acceptance/m10-3d-acceptance-matrix.md`.

Direction at the time of the 3D review, subject to a fresh check before
resuming. Its prototype shapes impose no conversion work on 2D.

- keep 2D geometry separate and Konva within presentation, as in Scene v8.
- introduce a distinct Scene3D v1 behind a discriminated Work envelope;
- share one renderer-independent RuntimeSceneProjection and semantic runtime;
- separate component contract registration from 2D/3D presentation registration;
- add content-addressed binary assets and resource-closed packages before persisted GLB authoring;
- lazy-load the 3D presentation stack and keep it outside the 2D route;
- validate WebGL2 as the initial production baseline; keep WebGPU optional/experimental until evidence supports more;
- deliver read-only package/runtime parity before a complex 3D authoring surface.

Gates:

```text
R0    current portable-execution/capability/test correction      accepted · 2026-09-27
M10A  architecture contract + measured technology spike          active
M10B  Work/Scene3D/resource foundation                            not-started
M10C  runtime and presentation decoupling                         not-started
M10D  read-only 3D vertical slice                                 not-started
M10E  3D authoring MVP                                            not-started
M10F  3D Anchors and visual connections                           not-started
M10G  distribution, performance and hardening                     not-started
```

R0 is accepted. It removed the unaccepted public Action `implementation`/`new Function` path, restored truthful declarative component activation and authoring, repaired SVG theme generation and brought checks/documentation back under one authority, without installing Three/R3F or adding Scene3D persistence. Closeout record with exact fixing revisions and evidence: `docs/progress/m10-r0-closeout.md`.

R0 work-item tracking (final):

| Work item | Status | Evidence |
| --- | --- | --- |
| R0.1 — R3D-001 | `accepted` | PR #200 merged at `d591f348512b0ce9639372e0267ad826b664fb17`. |
| R0.2 — R3D-002/003 | `accepted` | PR #201 merged at `79a89d581997134e1eb8e4a8f1247c7861b8aff5`; deployed-acceptance completion in PR #203 at `9c8c3471af53dd051c8456ff1eaacc3df593e34c`. |
| R0.3 — R3D-008/009 | `accepted` | PR #202 merged at `7eebd81bc28055602b232a4ac39c6c07638c2a8f`; [test/authority handoff](docs/progress/m10-r0.3-test-authority.md). |
| R0 closeout | `accepted` | Exact-main evidence at `9c8c347`: CI #1182, Deploy #336, Pages Browser Smoke #287; [closeout record](docs/progress/m10-r0-closeout.md). |

Within M10, only M10A is `active`. Further work is paused under §11.5. Its scope remains isolated schema drafts (WorkContent envelope, Scene3D v1, Component Package v3), the GLB/resource threat-model decision record, a disposable rendering spike, and measured 2D/3D baselines that set M10D–M10G budgets. M10A must not create user-facing 3D work, canonical Scene3D persistence, or promote spike code into the product editor.

M10A evidence and remaining decisions:

- Schema/projection drafts: PR #226 merged at `main@9b483b5962c1ca6fcdabda3628b96eee7cfd7aa0`; [implementation evidence](docs/progress/m10a-scene3d-contract-drafts.md). This merge does not close M10A.
- `M10A-RESOURCE`: [GLB/resource profile proposal](docs/architecture/adr-m10a-glb-resource-profile.md) and [corpus contract](docs/acceptance/m10a-glb-resource-corpus.md), merged in PR #227 and still `active` for decision review. Candidate limits await accepted measurements; production admission and the executable negative corpus are not implemented by these documents.
- `M10A-RENDER-SPIKE`: isolated rendering/capability harness `implemented`, merged in PR #228 at `main@77b588a715082d5e5ad3b175897dca36b224f118`; [handoff and retained measurements](docs/progress/m10a-rendering-spike.md). This does not accept M10A.
- `M10A-BOUNDARY-MEASURE`: fixed node/image scale matrix and repeatable development-machine observations `implemented`, merged in PR #229 at `main@e4d692cd14f2520f1b1e855c723f5affef4df79c`; [handoff and summary evidence](docs/progress/m10a-boundary-measurements.md). Covers selected node and single-image ceilings only. Target-device qualification, remaining limits and quantitative budgets remain incomplete.
- The accepted M10A closeout must resolve the resource profile, container, decoder versions and quantitative budgets before M10B may begin. Further 3D closeout work is intentionally paused while the 2D Component Authoring and Scene Editing stabilization sequence (§11.5) completes.

Each later gate becomes active only through an accepted closeout of its prerequisites. A branch, mock, spike, dependency installation or local build does not advance the gate.

---

## 11. Immediate execution sequence

**CAM-ARCH `accepted` · T implementation scope `accepted` · T product implementation `active`.**
M10A remains `active` and paused after PR #229. M10B and later 3D gates
remain `not-started`.

The following experiments provide evidence. Their unfinished stages are
outside the execution sequence. See the [prior handoff](docs/progress/component-input-output-t1-closeout.md)
and [disposition of prior designs](docs/architecture/adr-component-authoring-model.md#4-逐项审视已有设计).

### 11.1 Component I/O, Layer Operations, and Composition (`CIO` program)

[PRs #221–222](docs/architecture/adr-component-input-output-composition.md)
separated public intent from private edits. Retain the distinction between a
fact, a user request and a result (JA-001/002). The [four complete pumps](docs/architecture/adr-component-authoring-model.md#o4-两座站里的四台完整泵)
establish feasibility of [full behavioral reuse](docs/architecture/adr-component-input-output-composition.md#one-component-model)
in one runtime. Preserve measured inputs, typed routes and origin, private
state per placement, and exact transitive dependencies. Child placement
stays outside T and initial P. No CIO-T2–T4 or composition phase follows.

### 11.2 Component Authoring Runtime (`CAR` program)

[PR #223](docs/architecture/adr-component-authored-update-runtime.md)
explored private Model/Update programs. Authors can use direct expressions
and intentions. The [Elm-inspired guarantees](docs/architecture/adr-component-authoring-model.md#五个风险如何约束)
apply where relevant. Derive presentation from one snapshot, keep one owner
per state and output, separate facts from results, commit before effects and
cross instance boundaries only through explicit contracts. [Local implementation
choices](docs/architecture/adr-component-authored-update-runtime.md#implementation-choices)
remain open. No CAR-1–4, framework phase or scripting milestone follows.

### 11.3 Scene DSL Text-First Authoring (`DSL-AUTH` program)

[PR #224](docs/architecture/adr-scene-dsl-text-first-authoring.md)
examined text authoring. Keep that priority. Drop the one-device integration
step. Test references to two independent devices in T. Scope an argument
to a single user submission in V. No slot mechanism or common expression
framework is assumed.

### 11.4 UI rollout and product-polish status

The 2026-09-10 UI review includes a [source audit](docs/design/ui-audit-2026-09-10.md), a corrected [industrial Designer UI specification](docs/design/industrial-designer-spec.md), and a [rollout plan](docs/design/industrial-designer-rollout.md). Its A–F work packages track UI delivery.

- `B1`–`B3` (transactions, save/leave, mode/selection scope), `C1`/`C2` (tokens/primitives, shared [StudioShell](docs/progress/ui-c2-studio-shell.md) in PRs #194/#195), and `D1` ([Scene Navigator and Palette search](docs/progress/ui-d1-scene-navigation.md) in PRs #196/#197) are merged on `main`.
- The [Web editor simplification](docs/design/web-editor-simplification.md) and [Component editor redesign](docs/design/component-editor-redesign.md) are merged on `main`, followed by targeted dogfooding polish batches:
  - [searchable/collapsible layer navigation and Preview history lock](docs/progress/product-polish-component-navigation.md)
  - [toolbar disabled-state unification](docs/progress/product-polish-toolbar-disabled-state.md)
  - [canvas selection pass-through](docs/progress/product-polish-canvas-selection-pass-through.md)
  - [inspector fill/stroke group split](docs/progress/product-polish-inspector-fill-stroke-split.md)
  - [line endpoint style group](docs/progress/product-polish-line-endpoint-style-group.md)
  - [SVG layer inspector simplification](docs/progress/product-polish-svg-inspector-simplify.md)
  - [issue #209 SVG interaction optimization and controlled private Layer Operations](docs/progress/issue-209-svg-interaction-optimization.md) ([ADR](docs/architecture/adr-proposal-controlled-layer-methods.md))
  - [Attribute / Property contract compact row editing](docs/progress/product-polish-contract-compact-rows.md)
- `D2`/`D3` and `E`/`F` remain outstanding.

### 11.5 2D Component Authoring and Scene Editing stabilization sequence

Prior 2D evidence is recorded below. PR #232 merged at `54db6f8`.
2D-1D still lacks separate acceptance evidence. These results do not
establish implementation of CAM-ARCH.

| Stage | Batch | Status | Scope and acceptance boundary |
| --- | --- | --- | --- |
| Stage 1 | `2D-1A/1B` Component local lifecycle & canvas preview | `accepted` | PR #230 merged at `main@e742964`; capability-gated local `draft ↔ ready` switch, `category`/draft-`type` editing, canvas preview `attributeValues` fix, and side-by-side Preview debugging ([handoff](docs/progress/product-polish-component-2d-authoring-loop.md)). |
| Stage 1 | `2D-1C` Component Anchors authoring | `accepted` | PR #231 merged at `main@5848a2e`; exposed the `连接点` contract tab with four-side presets/validation and added interactive 2D canvas anchor visualization, pointer-drag positioning, and keyboard nudging ([handoff](docs/progress/product-polish-component-2d-anchors.md)). |
| Stage 1 | `2D-1D` Declarative Visual Rules & Animations UI | `implemented` | Component Workbench dedicated `规则` and `动画` layer inspector tabs for M9 Attribute/Property-aware `visual.rules` (including managed SVG tag targets and Attribute reference reconciliation) and `visual.animations` (all 5 kinds) with single-command history ([handoff](docs/progress/product-polish-component-2d-rules-animations.md)). |

### Capability audit and delivery sequence

**D · Decorative arrow** was an audit of the existing product at
`52e8e79466be96f329b85332ea60112d17fc5675`. The [browser evidence](docs/acceptance/cam-2d.md#d-现有能力核对)
covers drawing, two placements, independent rotation, one-step undo and redo,
persistence, export and a clean standalone host with no device service.
Reuse those paths. There is no D implementation batch. This finding does
not close any unrelated 2D gate or establish dynamic binding support.

[O1–O4](docs/architecture/adr-component-authoring-model.md#5-收口结论)
are accepted design conclusions. The table describes product dependencies
and evidence. Each implementation needs separate authorization.

| Task | Status | Requires | Author-visible outcome and evidence |
| --- | --- | --- | --- |
| [T · Tank](docs/reviews/cam-t/README.md) | `active` | Existing D path and suitable external read capabilities | Declare the level as measured and allow a literal or independent reading for the high limit. Reject invented feedback. Show unaffected values when an external member is unavailable (O1). Save, reopen and export the authored work. Execute the same expressions in a fresh standalone host |
| M · Variable-speed pump | `not-started` | A measured numeric input as in T and a display clock | Express a visible rate. Check speed changes, pause, unknown input and local phase against fixed times. No control capability needed |
| I · Inspect and request start | `not-started` | A view target for inspection. Only start needs feedback and an authorized operation | Open details without issuing a command. Exercise available navigation, visibility and trend targets independently of control. Read and start on separate devices. Missing operations leave views available (O1). Copy references unchanged and show destinations for review (O2). Check one explicit submission, cancellation and refusal |
| V · Typed setpoint | `not-started` | I and a typed operation | Keep the absolute 32.5 Hz candidate through a 20 to 21 Hz readback change. Check a single confirmation, units, bounds and unavailable operations. Contrast a request based on the previous measurement (O3) |
| P · Reusable station | `not-started` | T, I and V for the two-site example | Reuse a station at two sites. Verify isolated readings, edits and request hints, partial presentation and visible copied targets (O1, O2) |

Each task carries its own artifact, authoring and negative tests. A detail
panel does not require a history service. Use history when provided and check the
unavailable case separately. Navigation can use an existing destination.
These examples add no infrastructure projects.

**Other 2D work** stays independently scoped. Preserve the outstanding
multi-select, batch editing and canvas polish, Scene name/background,
Inspector search and mixed values (D2/D3), Workspace CRUD, search and
diagnostics (E), and Preview simulation tasks. F assembles evidence for
the approved 2D scope. It neither requires old-format parity nor advances
M10A. Revisit M10 only by separate decision.

### T implementation order

The [production baseline and first increment](docs/progress/cam-t-preparation.md)
start at `main@62ec8d9`. Each row is independently reviewable. T1–T9 are
[acceptance scenarios](docs/reviews/cam-t/README.md#4-产品验收) spanning rows.

| Order | Capability | Depends on |
| --- | --- | --- |
| 1 | **Prepare authored content** · `implemented` in the domain. Check a selected drawing, Input declarations, local formulas and each placement's assignments. List exact read dependencies before host access | Existing drawing and anchor validation |
| 2 | **Derive one display snapshot** from prepared sources. Preserve unknown, zero, diagnostics, branch choice and same-value recovery. Apply R3 at conversion and determine complete fill ownership for R4 | 1 |
| 3 | **Save a component and work with their selected content**. Use explicit formats, validate source again, preserve resource closure and reject mixed or damaged artifacts without partial replacement or library installation | 1 |
| 4 | **Run a read-only session**. Acquire only prepared members (R2), isolate unavailability (O1), stage initial values and release owned resources on exit and rollback (R1) | 2 |
| 5 | **Draw prepared results**. Share the 2D presentation path, including bottom alignment, zero height, unknown and gradient replacement (R4) | 2 |
| 6 | **Author and simulate a component**. Edit declarations and formulas, locate errors, try unknown and save a ready drawing. Retire competing dynamic writers on this path | 3, 5 |
| 7 | **Place and wire the selected drawing**. Keep selection with history and persistence. Edit the same assignment text by hand, controls or completion. Preview isolated placements | 3, 4, 6 |
| 8 | **Move the work to another host**. Export the saved selection, import independently of the library and open in standalone with explicit read capabilities. Retire bypasses and verify failure retention | 3, 4, 5, 7 |

**Next eligible increment** is 2. T remains `active` through integration.
Acceptance needs T1–T9, R1–R4 and the D regression in Chromium and Firefox
on the same candidate. External provider guarantees require separate evidence.
Workspace redesign ([#238](https://github.com/yushun1990/dsj/pull/238)) proceeds independently.

---

## 12. Verification policy

Use the [2D evidence matrix](docs/acceptance/cam-2d.md). Report precisely
which capability each increment exposes and which entry points still lack it.
Use production exports and actual editor output. Record revision, command,
result, risks and remaining work. Exercise malformed and unsupported
content, bounded resources, isolated loading and failure without partial
replacement. No historical conversion fixtures are part of these tasks.

For UI or renderer changes add deterministic semantic tests and the
specified Chromium and Firefox evidence. For affected distribution paths
open the exported work in a fresh host. Distinguish simulation, actual
platform behavior and deployed verification. Tests for other programs
stay with their respective gates, including the [paused M10 matrix](docs/acceptance/m10-3d-acceptance-matrix.md).
Compilation alone cannot establish product acceptance.

## 13. Current non-goals / reopening conditions

- Implement T only. Keep M, I, V, P, nesting and unrelated Workspace UI
  outside this sequence. Replace the experimental paths as their callers
  switch. No legacy conversion, parallel execution or compatibility phase.
- No device registry, polling or protocol stack, freshness service,
  permission system, delivery guarantees, command replay, rule engine,
  cross-device transaction or industrial controller in DSJ.
- No general scripting, automatic behavior chaining, common DSL framework,
  mandatory nested components, speculative caches or visual rule builder.
  Revisit only against a task that demonstrates the need.
- No publication backend provisioning, marketplace, collaborative editing,
  broad media library, full vector editor or expanded catalog.
- No mixed 2D/3D schema, second runtime, 3D dependencies, modeling, physics,
  camera persistence or M10 gate change.
