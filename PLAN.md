# SCADA Editor Lab Development Plan

## 1. Purpose

`PLAN.md` is the **authoritative current execution roadmap and architecture gate** for this repository.

Keep this file focused on current architecture, accepted boundaries and what happens next. Detailed evidence belongs under `docs/progress/`; detailed design belongs under `docs/architecture/`.

When this file and an older progress note disagree about the current execution gate, this file wins.

---

## 2. Product direction

This repository is a browser-first generic SCADA authoring and runtime experiment with two deliberately different authoring surfaces:

```text
Workspace
├─ SCADA Works
│   └─ SCADA Workbench
│       └─ business-oriented scene authoring
│           ├─ place reusable components
│           ├─ move / resize / rotate / connect
│           ├─ configure public Attributes
│           ├─ bind runtime Properties
│           ├─ define narrow presentation / interaction behavior
│           └─ preview
│
└─ Component Library
    └─ Component Workbench
        └─ advanced reusable-component development
            ├─ public contract
            ├─ layered visual composition
            ├─ rules / expressions
            ├─ animation / private visual behavior
            └─ preview / diagnostics
```

Guiding product rule:

> Increasing Component Workbench power must not increase normal SCADA scene-authoring complexity.

SCADA is not a general rule engine. Scene runtime semantics stay focused on presentation state and explicit user/component interactions.

The [CAM-ARCH final review](docs/architecture/adr-component-authoring-model.md)
uses a tank as the first product test. Start with a blank component, bind it
in a Scene and open the exported work on a fresh host. The level, threshold
and missing-data indication must agree across all three. See §11.5 for the
decision boundary and dependencies. This path is not yet implemented.

---

## 3. Accepted architecture invariants

References to CAM-ARCH below identify design questions and future proof
obligations. The currently accepted contracts apply until the corresponding
decisions are explicitly recorded under §11.

### 3.1 Public component contract vs private implementation

Reusable component public contract:

```text
Attributes + Properties + Actions + Events + Anchors
```

Semantics:

```text
Attribute = authored static presentation/configuration
Property  = externally/runtime-owned semantic state/input and binding target
Action    = typed discrete input intent / operation request
Event     = typed discrete occurrence/output, not its consumer's response
Anchor    = visual connection geometry
```

Private implementation remains component/host-owned by default:

```text
Visual Layers
SVG / Image / Vector / Text internals
Visual Rules
Visual animation / behavior
Internal transient state
Scripts / implementation details
Native renderer details
```

The [Component input/output and composition ADR](docs/architecture/adr-component-input-output-composition.md)
(`accepted` · PR #221 → `main@5791cdc`) freezes public Action/Event meaning,
private Layer Operation ownership, JA-001/JA-002 public input and response
boundaries, future child contract preservation/read-only consumption and
explicit Event re-export. It amends the old callable/mutable-object
interpretation; Message remains an internal runtime concept. Public Chinese
Action UI converges to “操作”; private operations use “图层操作” (`CIO-T1`,
`accepted` · PR #222 → `main@370981c`). This does not authorize portable public
execution, nested Component layers or a new Scene interaction implementation.

The [Component-authored private Update runtime ADR](docs/architecture/adr-component-authored-update-runtime.md)
(`accepted` architectural direction baseline · PR #223 → `main@fade117`) records
the three-role authoring/runtime direction: a fixed host, component-owned
private Model/Update logic authored in Component Workbench, standardized internal
messages and bounded results, and an eventually portable implementation asset.
Update is private component implementation, **not** a public Action; author-authored
scripts are **not yet admitted** to portable execution. Exact runtime protocol,
source format, capability model and package schema require the separately
accepted `CAR-1` execution ADR before any `CAR-2`–`CAR-4` work.

Update is optional for declarative components. CAM-ARCH Q5 asks
whether to remove the presumption of a future Update asset and a scheduled
script phase. The accepted public contract and the CAR-1 execution safeguards
remain in force while that decision is open.

### 3.2 Attribute / Property authority split

A generic component may combine static authored configuration and dynamic runtime state:

```text
Property.running
+ Attribute.runningColor
+ Attribute.stoppedColor
        ↓
component-private rule
        ↓
visual state
```

Normative rules:

- Attributes are authored/persisted configuration.
- Properties are runtime-capable semantic values.
- Value Binding targets Properties only.
- runtime telemetry must not overwrite authored Attributes.
- Attribute changes happen through authoring/configuration flows, not runtime propagation.
- component-private rules read authored Attributes and effective Properties through explicit separate namespaces.
- Actions, private Layer Operations and configuration steps do not directly
  write public semantic Properties; private transient/visual state is separate.
  Accepted host-owned declarative derived writes remain supported.
- component type identity represents a genuinely different component, not a running/alarm/fault/color combination.

The accepted design authority is:

`docs/architecture/component-attributes-properties.md`

### 3.3 Renderer-independent runtime boundary

User-authored behavior must not receive raw React, DOM or `Konva.Node` objects as its programming contract.

```text
Scene Value / Behavior / Interaction semantics
        ↓
Compiled runtime model
        ↓
Host-owned runtime state and effects
        ↓
Component / Visual Runtime
        ↓
Renderer
```

Runtime evaluation produces deterministic state/effects; host code owns side effects.

### 3.4 Visual connection and runtime behavior remain separate

```text
SceneConnection
= visible pipe / wire / process line

Value / Behavior / Interaction Binding
= runtime semantics
```

Visual Anchors are not runtime ports.

### 3.5 One effective Component Property truth

Renderer and Component Action handlers must observe the same effective Component Property snapshot.

Authored/default fallback, external binding and derived layers may be separate internally, but final effective Property state has deterministic ownership and ordering.

JA-001 applies even if the scalar never changes. A confirmed measurement
requires evidence from the current binding. The host must distinguish
fallback, simulation, confirmation and loss for each monitored input, including
same-valued renewal and rebind. Neither a component flag nor a notification
alone supplies that evidence. See [observation rules](docs/architecture/adr-component-authoring-model.md#2-组件与观测)
for the proposed delivery contract. The scalar store alone cannot provide it.

### 3.6 Declarative semantics fail closed

- one Component Property has at most one declarative Value Binding writer in one compiled component program
- missing/unresolved derived values use explicit invalidation
- cycles are authoring errors, not fixed-point programs
- primary-device rebind is transactional
- persisted Scene v8 semantics are structured/canonical; DSL text is not persistence authority
- accepted persisted semantics must not be silently ignored by a runtime host that claims to run the Scene
- missing mandatory host runtime capabilities fail closed rather than degrading silently

### 3.7 Local-first persistence remains authoring authority

```text
Workbench repositories
        ↓
Storage abstraction
        ├─ IndexedDB       browser/local authoring authority
        └─ Memory          deterministic fixtures
```

`localStorage` is migration input only. Save succeeds only after repository persistence succeeds.

A standalone runtime consuming a distribution artifact is **not** an authoring repository client and must not persist merely to become runnable.

### 3.8 Backend remains optional infrastructure

The publication backend must not own SCADA runtime evaluation, rendering, DSL execution or device presentation state.

Production publication deployment remains deferred by the accepted M6.7B3 decision until an explicit deploy-now gate is opened.

### 3.9 Component distribution is not local authoring identity

```text
ComponentLibraryEntry
= local editable document + local metadata

Distributable component package
= transport-neutral validated artifact

Published / installed remote record
= distribution artifact + immutable remote provenance
```

Local IndexedDB identity, publication identity and protocol-specific configuration do not belong in reusable component packages.

### 3.10 Runtime adapter lifecycle is host-owned

```text
RuntimeDataSource                  inbound telemetry/value state
ScadaDeviceActionDispatcher       outbound device/platform effects
```

Protocol connection/reconnect state is infrastructure, not Component or Scene semantics.

Reconnect may resume inbound telemetry but must not silently replay outbound commands. Stronger delivery guarantees require explicit protocol-level correlation/idempotency semantics.

Do not invent MQTT/WebSocket/HTTP/vendor contracts without a real integration target.

Under JA-002, Event publication, host acceptance, adapter handoff, device
acknowledgement and observed state are separate facts. No implicit response
route exists. CAM-ARCH proposes checking authorization and current evidence
at activation and dispatch. A local rollback cannot undo external delivery.

### 3.11 Portable user execution remains explicit

Current ready user composite activation supports declarative visuals/rules/animations and intentionally rejects packages declaring Actions/Events because no accepted portable executable implementation contract exists.

Ready authoring, export/publication and activation must agree on runnable capability. Work-package validation currently repeats part of the check and requires a placeholder renderer. R proposes to remove both gaps without widening admission. Legacy Action/Event-bearing transport packages import as drafts for explicit cleanup. SVG theme binding generates a Property plus private visual rules, with no public Actions. Current public Action `implementation` source is rejected at the definition/package boundary.

`implementationDraft` remains inert.

Trusted built-ins may implement Actions/Events. Do not silently turn draft text into executable portable behavior.

### 3.12 Work portability is dependency-complete

A raw Scene v8 document references component types but does not contain user-component definitions.

A runnable work artifact carries exact portable user-component dependency closure while trusted built-in/native components remain explicit host capabilities.

Portable SVG/Image resources are resource-closed at the distribution boundary:

- accepted distributable image refs are self-contained supported `data:image/...`
- relative/root-relative/remote/blob/non-image refs fail closed
- local authoring may retain unresolved/local refs until explicit distribution

Browser import preserves the artifact contract without partial persistence. Standalone loading keeps bundled dependencies runtime-scoped instead of silently installing them into Studio.

Current work packages check direct component types. Before admitting
composition, both component and work packages must resolve the exact transitive
closure, including child contracts, resources and host requirements. No new
format number is assigned here.

### 3.13 Standalone runtime is package-scoped

```text
trusted host registrations
+ bundled portable dependencies
        ↓
package-scoped ComponentRegistry
        ↓
package-scoped PreviewRuntime
        ↓
package-scoped canonical semantic attachments
```

Current canonical Scene v8 semantics use the accepted runtime chain:

```text
PersistedScadaSemantics
    ↓ restoreScadaSemanticPlan
ScadaDslSemanticPlan
    ↓ compileScadaDslRuntime
ScadaDslCompiledRuntime
    ↓ runtime activation
attachPreviewScadaSemantics
```

The standalone path does not require Studio registry mutation, local component installation, authoring persistence or editor mock telemetry.

Real data sources, primary-device resolution and outbound device-action dispatch remain explicit host capabilities. The generic host does not infer a protocol.

For the proposed CAM path, distinguish a missing required host capability
(reject startup), a configured source with no usable sample (show unknown) and
a user without permission (disable the operation). A preview recorder proves intent only.

### 3.14 Dimension-specific Scenes share one semantic runtime

2D and 3D are separate versioned spatial documents and presentation adapters:

```text
Scene2D v8 ─┐
            ├─ RuntimeSceneProjection ─ one Preview / Standalone runtime
Scene3D v1 ─┘                         ├─ Konva 2D presentation
                                     └─ Three/R3F 3D presentation
```

Scene v8 remains the canonical 2D document. Do not turn it into a mixed-dimensional schema by adding optional `z`, camera, quaternion, material or lighting fields.

The two Scene kinds reuse one Attribute/Property authority, canonical semantic model, data-source boundary and device/platform effect boundary. 3D does not authorize a second Property store, DSL, runtime compiler, component Action implementation path or standalone runtime.

Component contract identity is renderer-independent. 2D and 3D component presentations own their respective size, visual and Anchor geometry. Package/Scene validation must not require Konva, Three or a dummy renderer.

### 3.15 Binary resources are explicit and resource-closed

3D models and textures require content-addressed binary asset authority. Persisted documents reference stable SHA-256 resource identities; browser object URLs remain session-owned renderer details.

Portable work/component artifacts carry an exact manifest and binary resource closure. External model/texture fetching, hidden network dependencies and executable model content fail closed. Existing self-contained 2D SVG/Image handling remains valid until its versioned migration into the generalized resource model.

The M10 design authority is `docs/architecture/3d-scene-editor.md`.

---

## 4. Milestone status

```text
M0 Application shell / Workspace                               complete enough
M1 Canvas / viewport / fixed artboard                          usable
M2 Editing commands / history / hierarchy                      usable
M3 Generic visual connections                                  usable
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

## 5. Current runtime semantic model

```text
Value Binding
runtime values
    ↓ pure expression
Component Property

Behavior Binding
runtime transition / condition
    ↓
Component Action
    ↓
component-private transient behavior

Interaction Binding
Component / user Event
    ↓
Device / Platform Action
```

Accepted rules:

- Value Binding is declarative and reconstructible.
- Value Binding targets runtime semantic Properties.
- Behavior Binding reacts to runtime state and may invoke Component Actions.
- Interaction Binding routes Component/user Events to Device/Platform Actions.
- data-driven device orchestration remains outside this narrow SCADA layer.
- `$device.*` is relative to the component instance's one primary device.
- `$self.*` exposes Scene-DSL runtime Properties / Actions / Events, never Attributes.
- propagation settles affected Value Bindings before affected Behaviors.
- one `RuntimeValueStore` publication is one source transaction.
- Preview owns the settled Property snapshot consumed by Renderer and Action handlers.
- runtime evaluation produces effects; host code executes them.

QuickJS is not the current product center. Existing controlled-runtime experiments remain evidence only unless a later requirement proves general-purpose scripting necessary.

Future Scene Workbench interaction authoring follows **Behavior = Trigger →
Effect**, initially Component Event Trigger → Invoke Component Action Effect.
Trigger names the source occurrence; Effect names the target operation request.
Keep discriminated `kind` for dispatch without inventing additional effect or
target families. This is roadmap/design only. Current canonical
Value/Behavior/Interaction semantics, Scene v6 compatibility `behaviors` carried
by Scene v8, and compiled-route suppression of legacy auto-dispatch remain;
their migration must be an explicit later PR under the
[ADR](docs/architecture/adr-component-input-output-composition.md#6-scene-workbench-interaction-direction).

In particular, the current compiled claim suppresses legacy dispatch for the
entire source node. Even adding a read can change the active routes. Preserve
the effective legacy plan or stop for explicit reconciliation. Retain initial
and subsequent branch-entry behavior. See [CAM-ARCH §§4–5](docs/architecture/adr-component-authoring-model.md#4-提交与反馈)
for the proposed non-reentrant order, one path per occurrence and route, and
the boundary between local commit and host delivery. None is a new DSL v1
feature.

---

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

## 10. M10 3D Scene Editor program — governed · 2026-09-25

The 2026-09-25 readiness review authorizes a staged 3D program but does **not** declare a 3D product capability implemented.

Authority:

- review and finding register: `docs/reviews/2026-09-25-3d-editor-readiness-review.md`;
- architecture: `docs/architecture/3d-scene-editor.md`;
- execution/status protocol: `docs/governance/m10-3d-delivery-governance.md`;
- required evidence: `docs/acceptance/m10-3d-acceptance-matrix.md`.

Accepted direction:

- preserve Scene v8 and the Konva path as the 2D authority;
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

```text
M6 browser-first authoring/runtime foundation                   accepted · 2026-08-30
M7 packaging / adapter foundation                              accepted · 2026-08-31
M8 Portable SCADA Work + Standalone Runtime                    accepted · 2026-09-02
M9A1 schema / Scene v8 / DSL v1 / migration authority          accepted · 2026-09-02
M9A2 Workbench + Inspector separation                          accepted · 2026-09-02
M9B1 runtime Attribute / Property authority split              accepted · 2026-09-03
M9B2 package / Scene compatibility + acceptance                accepted · 2026-09-03
M9 Component Attribute / Property Authority Split              accepted · 2026-09-03
M6.3P1 Component Visual Asset Authoring Patch                  accepted · 2026-09-05
M10 governance / architecture / acceptance baseline            accepted · 2026-09-25
M10-R0 readiness remediation                                   accepted · 2026-09-27
M10A architecture contract + measured spike                    active
```

**Current execution gate: stabilize 2D Component Creation and Scene Editing (§11.5) under accepted M6–M9 / M6.3P1 / M10-R0 boundaries before resuming `M10A` closeout. `M10A` remains `active` (paused after PR #229); `M10B` and all later 3D gates remain `not-started` until `M10A` is accepted.**

Post-PR #221–#224 governance reconciliation and exact-main evidence are recorded in
[`docs/progress/component-input-output-t1-closeout.md`](docs/progress/component-input-output-t1-closeout.md).

**CAM-ARCH is `active` for documentation review only.** Review the
[decision table](docs/architecture/adr-component-authoring-model.md#1-需要拍板的事项)
and §11.5 together. Rows without an explicit decision keep their existing
authority. Neither PR #233 nor #237 is an implementation plan. No migration,
feature retirement, portable execution or 3D work starts on merge.

### 11.1 Component I/O, Layer Operations, and Composition (`CIO` program)

Authority: [Component inputs, outputs and composition ADR](docs/architecture/adr-component-input-output-composition.md) and [source audit](docs/progress/component-input-output-audit.md).

| Work item | Status | Evidence and boundary |
| --- | --- | --- |
| `CIO-ARCH` (`CIO-001`, `CIO-003`, `CIO-008`, `JA-001`, `JA-002`) | `accepted` | PR #221 merged at `main@5791cdc107db7fec9d243bc747f13e455a99954b`; [review correction](docs/governance/component-contract-review-correction.md). Freezes public 操作/事件 vs private 图层操作, host Property ownership, JA-001/JA-002 boundaries, and future child-contract preservation/explicit Event re-export. |
| `CIO-T1` (incl. `CIO-T1-BROWSER`, `CIO-T1-DELIVERY`, `PR222-R1`) | `accepted` | PR #222 merged at `main@370981cadb0089cb3b27e8bcec6b245fa119d36b` (PR CI #1234, Component Editor Browser Checks #187; exact-main CI #1235, Deploy #354, Pages Browser Smoke #345). Aligns public 操作 vs private 图层操作 UI, read-only Action/Event schema display, source-matched raster decoding, and atomic Property reference reconciliation ([T1 handoff](docs/progress/component-input-output-t1-contract-ui.md), [browser fixtures](docs/progress/component-input-output-t1-browser-fixtures.md), [delivery](docs/progress/component-input-output-t1-delivery.md), [review fix](docs/progress/component-input-output-t1-review-fix.md), [closeout](docs/progress/component-input-output-t1-closeout.md)). |
| `CIO-T2` (`CIO-004`, `CIO-005`) | `not-started` | Editor Layer Operation owner/scope/kind/input validation, transient test preview overlay, stale-run cancellation fence, and explicit one-command atomic apply. Q2 may replace this batch only after approved, verified retirement of every execution and write-back path. Otherwise require separate authorization and evidence under [ADR §7](docs/architecture/adr-component-input-output-composition.md#7-migration-order-and-acceptance-boundary). |
| `CIO-T3` (`CIO-006`, `CIO-007`) | `not-started` | Narrow Scene `Behavior = Trigger -> Effect` authoring, canonical/compatibility single-route migration, and typed payload-to-argument mapping. Under the §11.5 proposal, assess legacy conflicts at T, prove single dispatch at S, and gate device arguments at V. Cross-node Component arguments need a separate addressing decision. |
| `CIO-T4` (`CIO-008` composition) | `not-started` | Nested reusable Component Layer, read-only child contract consumption, parent-private child Event triggers, and explicit parent Event re-export. P adds recursive closure and two-instance isolation as acceptance conditions. |

### 11.2 Component Authoring Runtime (`CAR` program)

Authority: [Component-authored private Update runtime ADR](docs/architecture/adr-component-authored-update-runtime.md) and [review correction](docs/governance/component-authored-update-review-correction.md).

| Stage | Status | Evidence and boundary |
| --- | --- | --- |
| `CAR-ARCH` / `CAR-0` | `accepted` | PR #223 merged at `main@fade11782b8dc8a3c36b4f869a2197d3e91a7fd1` after PR #221 (`5791cdc`); [handoff](docs/progress/component-authored-update-runtime-arch.md). Freezes the three-role direction (fixed Engine, Component Workbench private Model/Update authoring, public-contract Scene consumption) and JA-001/JA-002 PumpSwitch obligations. Approves no executable schema or runtime capability. |
| `CAR-1` | `not-started` | Independent Portable Component Execution ADR required before CAR runtime/editor/package work. It must settle unknown/usable input delivery and lifecycle, one Model/commit boundary, presentation composition ordering, generation fencing, optional public outcome route, sandbox/ABI/capability budgets, and versioned admission. |
| `CAR-2`–`CAR-4` | `not-started` | Narrow production-runtime prototype (`CAR-2`), Component Workbench Logic authoring (`CAR-3`), and portable component/work/standalone parity (`CAR-4`) remain gated behind `CAR-1` acceptance. |

Q5 would replace the scheduled private-program path with evidence from real
author tasks. [CAR obligations by batch](docs/architecture/adr-component-authored-update-runtime.md#cam-arch-review)
apply even if the same scenarios need no script. A portable Event needs its
own accepted execution contract before S. If it takes on any CAR-1 duties,
the corresponding amendment must be explicit. Retain the existing CAR-1
prerequisites until then. No CAM-5 or QuickJS dependency is scheduled.

### 11.3 Scene DSL Text-First Authoring (`DSL-AUTH` program)

Authority: [Scene DSL text-first authoring proposal ADR](docs/architecture/adr-scene-dsl-text-first-authoring.md) and [SCADA DSL v1](docs/architecture/scada-dsl-v1.md).

| Stage | Status | Evidence and boundary |
| --- | --- | --- |
| `DSL-AUTH-ARCH` (`DSLA-R1`–`R10`) | `accepted` | PR #224 merged at `main@1c7e4f604ea666b4cf2a67370cfe5dfde18c6f16` (exact-main CI #1238, Deploy #355, Pages Browser Smoke #346). Establishes the verified source baseline (`src/scene/scada-dsl*.ts` has no production UI/persistence/editor-Preview consumer) and freezes the staged work order without amending DSL v1 or M9A1.4. |
| `DSL-AUTH` §3 step 1 | `not-started` | Requires separate authorization. Decide Q6 (selector or text first) and Q7 (host mapping or versioned Scene selection), then wire existing DSL v1 (`$self` / `$device`) into Scene authoring, `scadaSemantics` persistence, editor Preview, primary-device selection, and one-command undo. |
| `DSL-AUTH` §4 / §5 extensions | `not-started` | Named device slots (`$pump1`) and typed Event payload references (`$event.<field>`) remain candidate extensions requiring observations after §3 step 1 and independent ADRs with versioned migration. V would first scope payloads to device arguments only. Preserve v1 rejection fixtures. |

### 11.4 UI rollout and product-polish status

The 2026-09-10 UI review delivers a [source audit](docs/design/ui-audit-2026-09-10.md), a corrected [industrial Designer UI specification](docs/design/industrial-designer-spec.md), and a [rollout plan](docs/design/industrial-designer-rollout.md). Its A–F work packages are delivery batches, not new architecture milestones:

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

The current product phase prioritizes stabilizing 2D Component Creation and Scene Editing before resuming `M10A` closeout. Preserve accepted M6–M9, M6.3P1, and M10-R0 ([closeout record](docs/progress/m10-r0-closeout.md)) boundaries: do not reopen flattened `props`, Attribute binding, hidden package installation, standalone authoring state, a second renderer/runtime authority, or M10B+ contracts through incidental polish work.

### 11.5 2D Component Authoring and Scene Editing stabilization sequence

The 2D baseline remains in effect. PR #232 merged at `54db6f8`. Its
2D-1D work still needs separate acceptance evidence.

| Stage | Batch | Status | Scope and acceptance boundary |
| --- | --- | --- | --- |
| Stage 1 | `2D-1A/1B` Component local lifecycle & canvas preview | `accepted` | PR #230 merged at `main@e742964`; capability-gated local `draft ↔ ready` switch, `category`/draft-`type` editing, canvas preview `attributeValues` fix, and side-by-side Preview debugging ([handoff](docs/progress/product-polish-component-2d-authoring-loop.md)). |
| Stage 1 | `2D-1C` Component Anchors authoring | `accepted` | PR #231 merged at `main@5848a2e`; exposed the `连接点` contract tab with four-side presets/validation and added interactive 2D canvas anchor visualization, pointer-drag positioning, and keyboard nudging ([handoff](docs/progress/product-polish-component-2d-anchors.md)). |
| Stage 1 | `2D-1D` Declarative Visual Rules & Animations UI | `implemented` | Component Workbench dedicated `规则` and `动画` layer inspector tabs for M9 Attribute/Property-aware `visual.rules` (including managed SVG tag targets and Attribute reference reconciliation) and `visual.animations` (all 5 kinds) with single-command history ([handoff](docs/progress/product-polish-component-2d-rules-animations.md)). |

**Until an explicit sequencing decision**, Stage 2 (T2 and component polish),
Stage 3 (Scene D2/D3, Workspace E, simulation and DSL-AUTH step 1 with T3
alignment) and Stage 4 (F) remain `not-started`. The following is the proposed
replacement order for the affected work. Each row requires separate scope,
authorization and evidence. Each letter identifies a reviewable 2D delivery within this gate.

| Batch | Status | Prerequisite | Deliverable and stop condition |
| --- | --- | --- | --- |
| R · Compatibility | `not-started` | Decide A01–A08 and Q2. List current and reserved format versions. Explicitly accept the narrow 2D validation prerequisite under [M10 sequencing](docs/governance/m10-3d-delivery-governance.md#pr-graph). | Preserve R0 admission at every entry. Require renderer-free contract checks, recoverable old assets and T2 safeguards or complete retirement. No broader M10C split. |
| T · Tank | `not-started` | R, Q1/Q3/Q6/Q7, observation delivery and minimum format decisions. Stay within M6.3P1 while Q4 is open. | Wire existing single-device DSL v1 reads, structured save, undo, simulation and Preview before continuous geometry, text and thresholds. Prove a fresh export with no false reading or changed legacy route. |
| M · Pump and gauge | `not-started` | T, units and time contract. | Verify variable speed, transition retargeting, invalidation and old animation parity with a fixed clock. Measure idle work, decoding and release. Stop on timing drift or resource leaks. |
| S · Start/stop | `not-started` | T plus accepted portable Event, authorization and single-route decisions. Independent of M. | One valid release produces one request. Validate order, permissions, fresh feedback, legacy routing and cancellation. No device writes from previews or replay on reconnect. |
| V · Setpoint | `not-started` | S, completed DSL-AUTH §3 step 1, authoring observations and a separately accepted payload/semantics version. | Deliver explicit target, argument and unit mapping with the gesture. No silent payload loss, conversion or submission on cancellation. |
| P · Pump station | `not-started` | M, S, V and recursive contract/package decisions. | Deliver CIO-T4 composition and both distribution paths. Reject incomplete closure, identity leaks and stale callbacks. |
| F · 2D acceptance | `not-started` | Approved scope above plus retained Stage 2/3 polish and browser evidence. | Prove the local-first creation → SVG/rules/animation/anchors → canvas preview → ready → place/connect/bind/preview → save/reopen/export → fresh standalone path in Chromium and Firefox. A separate decision is needed to resume M10A closeout. |

Keep component multi-select, batch properties and canvas polish independent.
Retain Scene name/background, `PropertyRow`, Inspector search and mixed values
(D2/D3), Workspace work/component CRUD, search and diagnostics (E), and live
Preview simulation controls. Assess existing work against the original
acceptance conditions. Scripts are not a prerequisite for F.

**Next eligible action** is to review [CAM-ARCH](docs/architecture/adr-component-authoring-model.md),
record the owner choices and scope R separately. The fallback for each
undecided item is in §1 of that ADR.

---

## 12. Verification policy

A milestone is not accepted merely because TypeScript compiles.

Use the narrowest relevant verification set:

- deterministic model/runtime scripts for semantic behavior;
- CI Build + runtime/model checks + Lint;
- deployed Pages smoke when browser/UI/public distribution behavior changes materially;
- storage migration fixtures when persistence formats change;
- publication contract and PostgreSQL/API integration when remote publication behavior changes;
- component-package fixtures for codec/transfer/persistence/activation;
- runtime-adapter fixtures for lifecycle/reconnect/fencing/no-replay;
- registry-scoped Scene fixtures for isolated validation/migration;
- work-package fixtures for exact dependency closure and fail-closed validation;
- browser-transfer fresh-browser fixtures;
- standalone-runtime package/session fixtures;
- portable visual-resource fixtures;
- canonical persisted-semantics fixtures.

For the §11.5 proposal use the [2D component acceptance table](docs/acceptance/cam-2d.md).
Keep old and new expected results separate. Use production exports, actual
editor output and clean hosts. Simulated observations and recorded requests
cannot establish field behavior. Require failure recovery and exact-revision
evidence for each batch before a separate closeout.

The accepted M9 verification baseline includes:

- schema migration fixtures proving Attribute vs Property authority classification;
- explicit ambiguous-legacy behavior tests;
- Attribute-binding rejection/absence tests;
- runtime tests proving telemetry cannot mutate Attributes;
- Renderer/Action tests proving one effective Property snapshot and separate Attribute context;
- component/work package compatibility fixtures;
- fresh-browser standalone proof that authored Attributes survive while runtime Properties drive visual state.

The accepted M6.3P1 verification baseline includes:

- deterministic SVG sanitization/target-identity fixtures;
- malformed/unsafe SVG fail-closed fixtures;
- import/replace + undo/redo + save/reload browser proof;
- component/work package resource-closure proof with no persisted `blob:` or hidden remote dependency;
- fresh-browser/standalone proof that authored SVG target state survives distribution;
- deployed Pages smoke that performs a real local-file SVG import and verifies an internal target edit in preview.

M10 gate acceptance follows `docs/acceptance/m10-3d-acceptance-matrix.md`. In particular:

- R0 requires proof that imported/current portable definitions cannot execute Action source and that normal declarative component activation works end to end;
- schema/package stages require versioned migrations and malformed-input/resource-closure fixtures;
- runtime/presentation decoupling requires the accepted M9 parity suite and 2D browser regression evidence;
- 3D stages require named Chromium/Firefox, fresh-browser, bundle, resource-disposal and measured reference-scene evidence;
- quantitative 3D budgets are fixed by M10A measurements, not invented after implementation.

Prefer explicit deterministic state/snapshots over timing-sensitive renderer inspection whenever possible.

---

## 13. Current non-goals / reopening conditions

Do not reopen accepted M6–M9 boundaries through unrelated expansion:

- production publication-backend provisioning while M6.7B3 remains deferred;
- speculative MQTT/WebSocket/HTTP/SSE/vendor adapter implementation;
- protocol-specific Component, Scene or work-package fields;
- outbound command replay/exactly-once claims without protocol idempotency support;
- executable `implementationDraft`;
- portable user Actions/Events without an accepted executable contract;
- automatic remote dependency fetching;
- hidden local installation of bundled runtime dependencies;
- runtime authoring/persistence in standalone mode;
- editor mock telemetry in standalone mode;
- broad asset-manager/media-library UX beyond M6.3P1's local component asset import/replace flow;
- component marketplace/catalog expansion;
- large starter component catalogs without a concrete product requirement;
- unrestricted JavaScript;
- arbitrary DOM / React / Konva authored access;
- full vector illustration/path-point tooling beyond M6.3P1's narrow safe SVG tag presentation editing;
- collaborative editing.

CAM-ARCH review grants no general author language, second semantic writer,
portable Action/Event activation, hidden script execution, speculative
protocol or M10 version assignment. Preserve the current interpreters and
authored source until approved migration, recovery and exit evidence exists.

M10 additionally does not authorize:

- nullable 3D fields added to Scene v8 or a mixed 2D/3D canvas;
- a second 3D Property/DSL/data-source/Action/standalone runtime;
- WebGPU-only rendering;
- arbitrary Three object or shader access from authored content;
- external GLB/texture fetching;
- general mesh modeling, BIM/IFC/CAD import, physics, WebXR or process simulation;
- automatic collision-aware pipe/cable routing;
- 3D production dependencies or persistence before their active gate.

These are deferred or separate concerns, not rejected forever.
