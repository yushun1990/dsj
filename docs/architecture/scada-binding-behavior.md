# SCADA Binding and Component Behavior Direction

This note originated as M6.5 design exploration. Current accepted
Value/Behavior/Interaction and DSL contracts belong to [PLAN](../../PLAN.md) and
[SCADA DSL v1](scada-dsl-v1.md); their implementation and M6–M9 acceptance are
not reopened by the remaining exploratory sections below. Public discrete
input/output and the later Scene authoring direction are refined by the
`accepted` [Component input/output amendment](adr-component-input-output-composition.md) (`CIO-T1` `accepted`, `CIO-T2`–`T4` `not-started`).
Old scheduling/checkpoints here cannot authorize new runtime or scripting work.

The key correction is:

> **SCADA is not a rule engine. It may compute rich presentation state from multiple data points and map discrete changes/user interactions to actions, but device orchestration, process sequencing, automation rules, and business state machines belong outside the SCADA layer.**

For ClinkZ, richer automation DSL/state-machine capabilities may exist at the platform level. They must not be pushed into normal SCADA scene authoring merely because the runtime can support them.

---

## 1. Product boundary

The SCADA Workbench primarily connects three things:

```text
runtime data
    ↓
component public Properties / Actions / Events
    ↓
component-private visual behavior
```

Its ordinary responsibilities are:

1. derive a component value/state from one or more data points;
2. invoke a component Action when a local condition/transition requires a visual behavior;
3. map a component/user Event to a device/platform Action;
4. keep the scene author outside component-private layers and renderer details.

It is **not** responsible for general automation such as:

```text
Device A changes
    ↓
wait / retry / count / sequence / process state
    ↓
control Device B
```

If a derived value has business meaning beyond the current SCADA presentation — for example it drives alarms, history, cross-service automation, or multiple consumers — it should normally become a platform/ClinkZ virtual value or automation result instead of remaining a page-local SCADA calculation.

---

## 2. Component public contract remains the scene boundary

A reusable component exposes:

```text
Attributes  — authored static configuration
Properties  — what the component currently represents
Actions     — typed discrete input intent / operation request
Events      — typed discrete occurrence/output; no consumer response attached
Anchors     — visual connection geometry
```

The SCADA Workbench should operate against that public contract only.

A complex visual transition should therefore be encapsulated as a component Action rather than forcing a scene author to manipulate private layers.

Example:

```text
Component Action: enterFault(severity)
```

may internally perform:

```text
body fill change
+ warning layer visibility
+ pulse animation
+ blink contribution
+ text transition
```

The scene author sees only `enterFault`, not the private layers or Visual Runtime targets.

In this example `enterFault` requests a transient presentation transition; it
does not write semantic `Property.fault` or prove a device fault occurred.
Prefer Properties for sustained semantic input and Actions for discrete intent.
The example is not an accepted portable user Action implementation capability.

This preserves the established rule:

> **The Component Workbench owns complexity; the SCADA Workbench consumes a stable public contract.**

---

## 3. Three scene-level binding families

Keep all three families. The examples below illustrate the relationships.
For executable source use [DSL v1](scada-dsl-v1.md), with `$self` and
`$device` only. [CAM-ARCH §§4–5](adr-component-authoring-model.md#4-提交与反馈)
proposes a delivery order without merging the families.

### 3.1 Value Binding

Maps one or more runtime inputs to a component Property.

```text
Data Snapshot
    ↓
Pure Expression
    ↓
Component Property
```

Examples:

```text
${running}
    → component.running

${level} / ${maxLevel} * 100
    → component.levelPercent
```

A more complex component state may depend on multiple points:

```text
case
  ${fault} -> "fault"
  ${running} and ${pressure} < 0.3 -> "warning"
  ${running} -> "running"
  else -> "stopped"
```

This is still presentation logic, not a rule engine, because it is a pure mapping:

```text
inputs → value
```

It has no device-side business side effect.

For monitored inputs, track the validity of the condition and selected
branch together with the result. A fallback released by invalidation remains
a fallback. No visual target, gesture or child outcome can supply an
observation. An invalid condition cannot manufacture a confirmed false value.

### 3.2 Behavior Binding

Maps a local data transition/condition to a **Component Action**.

```text
Data transition / condition edge
    ↓
Component Action
    ↓
component-private transient behavior
```

Example:

```text
${fault}: false → true
    → component.enterFault("critical")
```

This exists because not every UI change is a stable Property assignment. Some component capabilities are inherently transient or behavioral:

```text
pulse()
flash()
playTransition()
enterFault()
resetVisual()
```

The runtime must distinguish a continuously true condition from a transition so that repeated telemetry values do not accidentally replay a one-shot Action on every update.

Preserve the initial selected branch and subsequent branch entries.
Re-evaluating the same branch, including on a same-valued renewal, must
not replay the Action. Settle Value Bindings before invoking it.

### 3.3 Interaction Binding

Maps a user/component Event to an external Action.

```text
User interaction
    ↓
Component Event
    ↓
Device / Platform Action
```

Example:

```text
pump.startRequested
    → ${device.start}()
```

A reusable component should not need to know which real device it controls. It emits a semantic Event; the scene binding decides which device/platform Action receives it.

Current canonical routing consumes the Event name. [The attachment](../../src/runtime/preview-scada-semantics.ts)
does not pass its payload to the session, and [dispatch](../../src/runtime/device-action-dispatcher.ts)
returns no device outcome. S tests a request with no arguments. V requires
a versioned mapping from this occurrence to a specific typed argument.
Preserve intent on the host and update the indicator only on valid feedback.

---

## 4. Ordinary users should configure conditions + actions, not scripts

For normal SCADA authors, the intended interaction is not a blank script editor.

A behavior may be represented as a small structured configuration:

```text
Conditions
  [running] = true
  AND
  [pressure] < 0.3

Action
  [Component] → [Show warning]
```

The implementation may have an AST/expression representation, but the user should normally choose variables, operators, values, component Actions, and device Actions directly from the UI.

Data references, typed Action inputs and Event outputs must be selected from
known schemas/contracts. Textual references remain useful authoring forms;
current canonical persistence uses resolved structured semantics. Users should
not be required to memorize or manually type identifiers.

The editor should provide direct insertion via selection, search, click, or drag.

[CAM-ARCH Q6](adr-component-authoring-model.md#1-需要拍板的事项) asks which
entry to present first. Both must lower into one validated plan. An
unrepresentable expression may be inspected or explicitly replaced, never
silently simplified by switching views.

---

## 5. Expression capability may be rich while side effects remain narrow

The SCADA expression layer may need to combine multiple values and therefore should not be restricted to one-point bindings.

Reasonable expression capabilities include:

```text
boolean composition
comparison
arithmetic
case/conditional mapping
small pure helper functions
multiple point references
component/public values
```

The architectural constraint is not "expressions must be weak".

It is:

> **SCADA computation may be expressive, but its side effects must remain deliberately narrow.**

A computation can derive a sophisticated UI state from several points. It must not quietly become a general process automation language with timers, arbitrary loops, device-to-device orchestration, network access, or hidden business state.

If ordinary expression/configuration is insufficient, an advanced script may eventually exist as a last-resort escape hatch, but its contract should be reviewed as a compute/update mechanism rather than assumed to be an unrestricted command API.

---

## 6. Elm/Iced-inspired runtime separation

Elm/Iced is useful here as an architectural influence, not as an API to copy.

The useful separation is:

```text
current inputs/state
    ↓
View / derived presentation
```

and for discrete behavior:

```text
Message
    ↓
Update
    ├─ new/transient component state
    └─ explicit Effects
```

For SCADA this suggests a hybrid model:

```text
High-frequency runtime data
    ↓
Current Input Snapshot
    ↓
Value Binding / Expression
    ↓
Component Properties
    ↓
View
    ↓
Visual Runtime
```

while discrete transitions and interactions use:

```text
Data transition / user interaction / Component Action
    ↓
Message
    ↓
Update
    ├─ transient component runtime state
    └─ Effects
```

The scene/component behavior implementation should prefer "calculate what should happen" over arbitrary code directly mutating browser/renderer objects.

Effects should remain explicit and host-executed.

Message is **internal runtime vocabulary**. It does not replace public
Action/Event names, merge their ownership, or make an Event definition contain
the response to that Event. The update may change private transient state and
produce effect requests; it cannot directly overwrite semantic Properties or
authored Attributes. The host owns validation, publication and effects.

In the proposed S/V order one input batch yields one settled snapshot
and bounded pending records. Finish notifying subscribers before processing
nested Events, child calls or callbacks. Revalidate each queued request
against current permission, target, observation and generation without
recomputing the intent. Failure after handoff cannot roll back the device.
Keep candidate values transient and separate from returned measurements.

---

## 7. State ownership

To avoid multiple competing sources of truth, component runtime state should be conceptually separated into:

```text
Authored State
  component/package definition and defaults

External Inputs
  values supplied by scene bindings/runtime data

Derived State
  pure results computed from current inputs

Transient Runtime State
  hover/pressed state, transition progress, pulse/blink epochs, one-shot visual behavior
```

If `running` is bound to a device Property, the component should not silently create a second authoritative `running` value through arbitrary script mutation.

Transient state is appropriate for visual behavior that has no independent device/business truth, such as "the enter-fault pulse is currently 240 ms into its animation".

---

## 8. Primary device context and copy/rebind ergonomics

A major scene-authoring assumption worth exploring is:

> **One component instance commonly represents one primary device instance.**

This is not an absolute restriction, but it should be the optimized path.

Instead of hard-coding every binding against a concrete device ID, most bindings can be relative to the component instance's **primary device context**:

```text
${device.running}
${device.fault}
${device.speed}
${device.start}()
${device.stop}()
```

The persisted representation should use stable structured references rather than fragile display-name string replacement.

This makes copy/reuse dramatically simpler.

Example workflow:

```text
1. Configure Pump01 component once.
2. Copy / paste the component.
3. Change primary device: Pump01 → Pump02.
4. Relative Property/Action/Event references resolve against Pump02 automatically.
```

The copy should retain:

```text
Value Bindings
Behavior Bindings
Interaction Bindings
conditions
component Actions
external Action parameters
trigger semantics
```

Only the primary device context normally changes.

A copy needs a fresh node ID and a confirmed compatible mapping. Resolve
relative references together after successful preflight. On failure retain
the prior mapping, respecting any intervening loss. On success invalidate
old observations and pending gestures, fence old callbacks and require new
samples, even for equal readings. Never infer compatible units or meaning
from matching field names.

The [Q7 decision](adr-component-authoring-model.md#1-需要拍板的事项) concerns
deployment mapping versus a versioned persisted selection. Scene v8 has no
device ID field. Until explicitly extended, the host resolves the binding.

### 8.1 External references remain possible

Some components legitimately consume other points, for example a pump plus an external pressure sensor.

The model should therefore distinguish:

```text
relative primary-device references
external explicit references
```

Changing the primary device rebinds only relative references. Existing
`external` references remain compatibility data with explicit targets.
DSL v1 cannot author them. Named slots need a separate decision.

---

## 9. Copy is a first-class authoring capability

Ease of use is not achieved only by making one behavior easy to configure.

Users should not have to repeat already completed work.

Therefore copy/duplicate behavior should preserve the complete component binding bundle. Rebinding should operate over structured references rather than string substitution.

This suggests a reusable internal concept such as:

```text
Component Instance
├─ primary device context
├─ authored scene props
├─ value bindings
├─ behavior bindings
├─ interaction bindings
└─ external references
```

Copy + primary-device rebind becomes the normal high-frequency workflow for repeated equipment of the same model.

---

## 10. Relationship to M6.4 Visual Runtime

The accepted M6.4 Visual Runtime remains valuable and should not be replaced by this model.

Its canonical renderer-independent targets and composition semantics continue to answer:

> how should private visual state be represented and composed?

The intended layering becomes:

```text
SCADA runtime data
    ↓
Bindings / expressions / transitions
    ↓
Component Public Contract
    ↓
Component Behavior / View
    ↓
Visual Runtime
    ↓
Renderer
```

Named visual effects and base visual targets remain component-private implementation capabilities unless deliberately exposed through a component Property or Action.

Preserve old composition on old assets. In the proposed T/M model, private
presentation consumes committed inputs and may own a transition or phase.
Drawing cannot feed a value back into the semantic plan or advance its clock.

---

## 11. Relationship to M6.5 Controlled Script work

The work already completed in M6.5 is not automatically discarded.

Useful pieces include:

```text
host-owned runtime state
JSON-safe protocol values
sandbox boundary validation
engine-neutral execution abstraction
resource/host capability boundaries
```

The editor-only Layer Operation engine is now a separate accepted controlled
execution path; see [its amended scope](adr-proposal-controlled-layer-methods.md).
It neither integrates the general script protocol nor supplies portable public
Action/Event execution. Future runtime execution still requires its own ADR.

Q2 governs retention or verified exit of the private editor trial. Q5
governs demand for portable author logic. A decision on one cannot authorize
the other. The generic writable experiment cannot become another input store.

The earlier experimental shape (not an authorized portable API):

```text
script
  → runtime.properties.set(...)
  → runtime.visual.set(...)
  → runtime.actions.invoke(...)
```

must not be adopted as the semantic ownership model. In particular the generic
Property setter does not grant authored components ownership of external
semantic state. Existing host derived-store commits remain valid; component
updates produce private state and explicit requests.

The stronger direction to evaluate is:

```text
Binding / Message
    ↓
Compute / Update
    ↓
Derived/Transient State + explicit Effects
    ↓
Host / Visual Runtime
```

Advanced scripting, if retained, becomes an implementation/escape-hatch mechanism inside this behavior model rather than the product-facing center of SCADA dynamics.

QuickJS therefore remains a possible execution engine, not an architectural dependency or user-facing programming model.

---

## 12. Current design checkpoints

Before further sandbox-engine implementation, the next architecture pass should settle at least:

1. the minimal persisted forms for Value, Behavior, and Interaction Bindings;
2. how condition groups represent AND/OR/NOT without becoming a rule-engine language;
3. transition semantics for one-shot Component Actions;
4. how Component Actions map internally to component behavior/transient state;
5. what Effects are permitted and which layer executes them;
6. how primary device context and stable relative references are represented;
7. copy/duplicate/rebind behavior;
8. which existing M6.5 capability APIs remain host internals versus user-script APIs;
9. whether an advanced script is needed for SCADA v1 at all, and if so whether it is compute/update-oriented rather than imperative.

These are historical M6.5 checkpoints, not current execution gates. Accepted
canonical persistence, transition semantics and host effect behavior already
have M6–M9 evidence. Remaining advanced-execution questions must follow PLAN
and the input/output ADR rather than restarting this checklist implicitly.

## 13. Later Scene interaction authoring: Trigger → Effect

The first future UI/model baseline is **Behavior = Trigger → Effect**:
Component Event Trigger names a source instance and occurrence; Invoke
Component Action Effect names a target instance and typed operation request.
Keep discriminated `kind` for validated runtime dispatch. The Event definition
contains neither this target nor the Effect.

This is a roadmap decision, not a new Scene schema or implemented interaction
panel. The current v6 `behaviors` compatibility path is Event → Component
Action, with implicit owning-node source and no argument mapping. Canonical
`scadaSemantics` remains Value derivation, condition/edge → local Component
Action, and Event → Device/Platform Action. Compiled claims currently suppress
legacy auto-dispatch for a source node. Later unification must decide an
explicit canonical extension/migration and retain one execution path, type
validation and package-scoped standalone parity.

For each mixed node, inventory active and suppressed routes **before**
attaching a read or migrating a consumer. Preserve each effective path once.
Flag suppressed paths for explicit review, keeping the original intact.
Require a versioned decision before addressing another component with
payload-derived arguments. Never replay requests on rebind or restart.

Do not expand this direction into a generic rule engine, arbitrary script,
timers/retries, unrestricted target/effect variants or Property-assignment
effects. Nested child Event consumption remains parent-private unless the
parent explicitly declares a public re-export. Ordinary visual layers never
become Components because they offer private visual operations.
