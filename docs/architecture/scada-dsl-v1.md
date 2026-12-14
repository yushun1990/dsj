# SCADA DSL v1 Surface Contract

Status: **accepted M9A1 contract baseline; parser/compiler migration follows this contract**.

This document supersedes the exploratory surface syntax recorded in `docs/progress/m6.5.4-scada-dsl-surface.md` where the two disagree.

The M6.5 parser proved that a small text-first SCADA language can lower into structured Value / Behavior / Interaction semantics. M9 now freezes the public authoring surface around the Attribute / Property authority split and the one-component / one-device binding model.

The DSL remains an **authoring surface**, not persistence authority and not a general-purpose scripting runtime.

The [Component input/output amendment](adr-component-input-output-composition.md)
clarifies the meaning of the existing syntax without changing this accepted
grammar: `$self.reset()` lowers to a typed Action request; `$self.level = ...`
lowers to a host-owned declarative Value Binding. Neither grants mutable object
or method authority. An Event `on` block defines a consumer interaction,
separately from the Event contract. Public Action/Event names remain unchanged;
Message is internal runtime vocabulary only.

```text
SCADA DSL text
    ↓ parse / resolve / type-check / lower
structured Scene semantics
    ↓ persist / compile
runtime
```

---

## 1. Built-in context roots

SCADA DSL v1 has two reserved runtime/editor context roots:

```text
$self
$device
```

### `$self`

`$self` means the current component instance.

In the SCADA Scene DSL it exposes the current component's runtime-facing public capabilities:

- Properties
- Actions
- Events

Example:

```text
$self.level = $device.level
```

`$self` does **not** expose public Attributes as runtime binding targets. An authored Attribute such as `runningColor` cannot become writable merely because the component implementation reads it.

Therefore, if `runningColor` is an Attribute, this is invalid Scene DSL:

```text
$self.runningColor = $device.color
```

The compiler/type checker must reject it as a non-Property target.

### `$device`

`$device` means the one device bound to the current component instance.

DSL v1 resolves one primary device **relative to the component instance**.
[Scene v8](../../src/scene/schema.ts) carries no `boundDeviceId`. The host
supplies the concrete binding. The [standalone core](../../src/features/runtime/standalone-work-runtime-core.ts)
accepts `resolvePrimaryDevice(node)` and checks required host capabilities.

```text
$device.pressure → primary-device reference + pressure
                 → host resolves the current binding for this node
```

Changing/rebinding the component's device must not require textual replacement inside the DSL.

V1 therefore does not expose arbitrary user-named device roots such as:

```text
device1.pressure
outlet.pressure
pumpA.running
```

If future requirements prove multi-device scene logic is necessary, that must be introduced as an explicit later language/scene-contract extension rather than kept accidentally through the exploratory arbitrary-symbol model.

---

## 2. Reference examples

Property read:

```text
$device.pressure
$self.running
```

Property assignment:

```text
$self.pressure = $device.pressure
$self.running = $device.running
```

A Component Action request belongs inside a Behavior.

```text
if $device.fault {
    $self.flash()
}
```

Component Event interaction block retains the existing `on` concept, now using the reserved context roots:

```text
on $self.startRequested {
    $device.start()
}
```

The structured plan preserves the relative reference. Each v1 `on` block
lowers to one device Action. The host supplies the concrete device identity
and dispatcher. A standalone Action call has no trigger and fails lowering.

---

## 3. Statement termination

A statement does **not** require `;` at the end of a line.

Newline is the normal separator:

```text
$self.running = $device.running
$self.pressure = $device.pressure
```

A semicolon is permitted as an optional explicit separator:

```text
$self.running = $device.running;
$self.pressure = $device.pressure;
```

Multiple simple statements may therefore be separated by `;` on one physical line, although formatter/editor presentation should prefer readable line-oriented source.

The grammar must not make a trailing semicolon mandatory.

---

## 4. `if` syntax

`if` always uses a braced statement body.

```text
if $device.fault {
    $self.state = "fault"
}
```

`else if` and `else` also use the same braced statement form:

```text
if $device.fault {
    $self.state = "fault"
} else if $device.running {
    $self.state = "running"
} else {
    $self.state = "stopped"
}
```

The exploratory M6.5 expression form:

```text
$self.state = if $device.fault then "fault" else "normal"
```

is **not part of DSL v1**.

Consequences:

- `then` is removed from the v1 keyword surface;
- there is one `if` concept instead of separate expression-if and statement-if semantics;
- braces are required for every `if` / `else if` / `else` body.

---

## 5. `case` syntax

DSL v1 adds a compact `case` statement for value dispatch.

There is no `when` keyword.

A one-statement arm may be written directly after `:`:

```text
case $device.state {
    0: $self.state = "stopped"
    1: $self.state = "running"
    2: $self.state = "fault"
    _: $self.state = "unknown"
}
```

A multi-statement arm uses `{}`:

```text
case $device.mode {
    "auto": {
        $self.auto = true
        $self.manual = false
    }

    "manual": {
        $self.auto = false
        $self.manual = true
    }

    _: {
        $self.auto = false
        $self.manual = false
    }
}
```

The default/fallback arm is Rust-style wildcard `_`:

```text
_:
```

Normative v1 rules:

1. `case` has the form `case <expression> { <arms> }`.
2. V1 explicit arm patterns are scalar literals supported by the DSL value model.
3. A single-statement arm does not require `{}`.
4. A multi-statement arm requires `{}`.
5. `_` is the fallback arm.
6. `_` may appear at most once.
7. `_` must be the final arm.
8. `when`, `default`, `otherwise` and `=>` are not v1 syntax.

The `_` wildcard is an intentional small Rust influence: concise and semantically clear without turning the DSL into Rust.

---

## 6. Attribute / Property authority in the DSL

The M9 public component contract is:

```text
Attributes + Properties + Actions + Events + Anchors
```

SCADA Scene DSL participates in the runtime semantic side of that contract.

```text
Attribute
    authored configuration
    Inspector / component authoring authority
    NOT a Value Binding target

Property
    runtime semantic value
    read from one host-owned snapshot; derived writes owned by the host
    Value Binding target
```

Therefore ordinary Scene DSL assignment is structurally:

```text
$self.<Property> = <expression>
        ↓
Value Binding / derived runtime value
```

It is never:

```text
$self.<Attribute> = runtime value
```

Component-private visual rules are a different execution/authoring context. They may read resolved Attributes and effective Properties through explicit separate namespaces. They must not flatten both authorities back into one ambiguous `props` namespace.

The exact private-rule surface is not frozen by this document.

[CAM-ARCH](adr-component-authoring-model.md#5-场景接线) does not add a
freshness function, visual target, event payload or child path to v1.
A private visual expression and a Scene expression may share pure operations
while retaining separate reference scopes.

---

## 7. Capability discovery

Completion/click-to-insert remains one capability-discovery model, but the v1 Scene DSL catalog is constrained by the reserved roots.

Expected roots:

```text
$self
$device
```

Examples:

```text
$self.sh
    ↓ completion
$self.showFault()
$self.showRunning()

$device.pr
    ↓ completion
$device.pressure
```

The M6.5 arbitrary `symbol` catalog was exploratory. V1 migration must not keep arbitrary external root symbols merely because the old completion model supported them.

Attributes may still be displayed in Inspector/Component Workbench capability UI, but they must not be advertised as writable Scene DSL Properties.

---

## 8. Persistence and stable identity

Readable DSL roots are not stable persisted identity.

```text
$self.running
$device.pressure
```

must resolve/lower to structured semantic references before persistence/runtime execution.

The persisted reference to `$device` retains the relative scope and capability.
Storing a selection or role key on a Scene requires an accepted version change.
Old `external` references remain explicitly addressed compatibility inputs.
A new primary binding cannot silently remap them.

Existing accepted rule remains:

> DSL text is not the canonical persisted runtime behavior model.

---

## 9. Grammar baseline

The v1 surface baseline is intentionally small:

```text
program       := statement*

statement     := assignment
               | action-call
               | if-statement
               | case-statement
               | on-statement

assignment    := $self . property = expression

action-call  := reference ( arguments? )

if-statement  := if expression block
                 (else if expression block)*
                 (else block)?

case-statement := case expression {
                    case-arm*
                  }

case-arm      := scalar-literal : statement
               | scalar-literal : block
               | _ : statement
               | _ : block

on-statement  := on $self . event block

block         := { statement* }

reference     := $self . capability
               | $device . capability
```

Newline and `;` are statement separators where the grammar is not already delimited by braces/punctuation.

This is a surface grammar baseline, not a parser-generator specification. Operator precedence and the already accepted scalar/arithmetic/boolean expression model remain defined by implementation/tests unless changed by a later explicit architecture decision.

The grammar describes parsing. [Semantic lowering](../../src/scene/scada-dsl-semantics.ts)
also enforces the trigger and target restrictions in §2. Action-only
branches trigger local operations on entry. Declarative branches must cover
the same Property targets, including a fallback arm, without mixing Actions.

---

## 10. Migration from the exploratory M6.5 surface

The parser/compiler migration must be explicit.

| M6.5 exploratory form | DSL v1 |
| --- | --- |
| `component.state` | `$self.state` |
| `device.pressure` | `$device.pressure` |
| `outlet.pressure` arbitrary external symbol | not supported in v1 |
| `$pump1.pressure` or any other device root | rejected by the v1 parser and absent from completion |
| `$event.hz` | rejected in v1, including within `on` |
| `if x then a else b` expression | removed |
| `if x { ... } else { ... }` | retained |
| optional `;` / newline | retained |
| no `case` | add `case` with `_` fallback |

Because persisted Scene semantics are structured, existing persisted canonical scenes should migrate through semantic/schema migration authority rather than by rewriting persisted DSL strings as runtime truth.

Editor-only stored exploratory DSL source, if any, must either be migrated deliberately or rejected with a useful diagnostic; do not silently reinterpret old arbitrary roots.

---

## 11. M9 implementation boundary

The following order records the M9 design sequence. Actual editor wiring
is tracked separately in [DSL-AUTH §3](adr-scene-dsl-text-first-authoring.md#3-proposed-order-of-work).
Its absence does not change the M9 parser contract.

```text
M9A1.0
    freeze Attribute / Property + DSL surface authority
        ↓
M9A1 schema / Scene migration work
        ↓
parser / analyzer / lowering migration to $self / $device + case
        ↓
M9A2 Attribute / Property editor split
        ↓
M9B1 runtime proves Property-only mutation authority
```

Do not build production completion/editor UI around the old `component` / arbitrary source-symbol syntax.

Keep the [M9A1.4 fixtures](../progress/m9a1.4-dsl-symbol-contract.md) for
reserved roots, one source, completion, invalid Attribute targets and
one device call per `on`. [Semantics v1](../../src/scene/scada-semantics-persistence.ts)
admits only `component-property` and `source-property` references. Even if
V later adds payload-bearing arguments, old readers must reject new references.
Any extension needs a versioned codec, malformed-input tests and rollback.
