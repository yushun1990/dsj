# Scene expressions and the DSL v1 experiment

[CAM-ARCH](adr-component-authoring-model.md) · [PLAN §11.5](../../PLAN.md#115-2d-component-authoring-and-scene-editing-stabilization-sequence) · architecture `accepted` · [T implementation](../../PLAN.md#t-implementation-order) `active`

**Meaning precedes grammar.** CAM-ARCH uses expressions for
data mapping and distinguishes viewing a panel from requesting an operation.
These examples are exploratory and do not describe the v1 parser.

```text
level = @["B/LT2"].levelFraction * 100%
high  = @["B/LIMIT9"].highPct
on requestFrequency(hz) -> @["A/VFD1"].setFrequencyHz(hz)
```

The tank requires a liquid-level reading. Scaling its fraction to percent
preserves unknown. Of the two readings above, only the high limit can
be supplied as a literal. This measurement rule leaves room for
[configurable presentation inputs](component-attributes-properties.md).
The third line belongs to a frequency control. Each reference identifies a member
of an external capability. Input names and occurrences are local to an instance. `hz` is
a number in Hz available only for that submission. No implicit argument
expansion, ambient event or mutable temporary Property is needed.

A Scene can also say `on pump.inspect() -> open(pumpDetails)`. The target
is a view in DSJ. It requires no operation dispatcher and sends no device
command. A local legend toggle can stay entirely in the Component.

The Component expression for a column can see `level` and `high`. It has no
device access. The Scene cannot name the column layer. Shared arithmetic
notation alone does not warrant one language engine.

Prefer editable text with diagnostics for authored logic.
Derived plans may be rebuilt. Evaluate spelling, formatting and reference
editing with real tasks before fixing persistence or grammar. The experiment's
`$self` / `$device` root restriction, one-primary-device assumption and
structured-only persistence do not constrain CAM-ARCH.

## T percentage comparisons

**R3 · Approved T scope.** Use one finite binary64 value in percentage
points for each T numeric input.
`29%` denotes 29. Direct percentage readings and limits use that scale.
Read decimal literals at the nearest representable value, with ties to even.
Only the validated fraction-to-percent mapping `levelFraction * 100%`
needs a unit conversion. It has these semantics before component evaluation.

1. Take the fraction's shortest round-trip decimal significand and exponent.
   For multiple shortest forms choose the closest, then the even significand
   on a tie, as in [ECMAScript Number::toString, Note 2](https://tc39.es/ecma262/multipage/ecmascript-data-types-and-values.html#sec-numeric-types-number-tostring).
   This is a numeric convention for the supplied value, independent of locale.
2. Increase the decimal exponent by two, including for scientific notation.
   Round the scaled decimal once to nearest binary64, ties to even. Thus
   `29 × 10⁻²` becomes `29 × 10⁰`. Zero stays zero. An unavailable input
   stays unavailable. Diagnose non-finite input or overflow as unavailable.
3. Check ranges and compare numeric values directly. Both the fill and band
   use the same `level >= high`. Only geometry clamps and only text formats.
   At `high = 29%`, `0.2899`, `0.29`, `0.2901` give normal, high, high,
   exactly as `28.99%`, `29%`, `29.01%` do. All three labels show `29.0 %`.

This keeps ordinary arithmetic unchanged. It avoids a tolerance or a fixed
number of decimal places. Equivalence means the same value after this
conversion. Rounding by the provider is irreversible and distinct decimals
can still map to one binary64 value. This rule does not infer sensor precision
or add a general unit system. See the [numerical comparison](../reviews/cam-t/source-audit.md#r3-换算与分段)
and [paired T1–T3 cases](../reviews/cam-t/README.md#r3-两种单位的临界值).

---

The record below describes the experiment at `ddca9fb`. Its original
decisions, mandatory wording, formats and sequencing apply only to that
experiment. They impose no compatibility or implementation requirements
on CAM-ARCH.

<details>
<summary>Previous experiment · SCADA DSL v1 Surface Contract</summary>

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
$self.reset()
```

`$self` does **not** expose public Attributes as runtime binding targets. An authored Attribute such as `runningColor` cannot become writable merely because the component implementation reads it.

Therefore, if `runningColor` is an Attribute, this is invalid Scene DSL:

```text
$self.runningColor = $device.color
```

The compiler/type checker must reject it as a non-Property target.

### `$device`

`$device` means the one device bound to the current component instance.

SCADA DSL v1 deliberately adopts a **one component → one bound device** authoring model. Device identity belongs to Scene structure, not DSL source text.

```text
component instance
    ↓ boundDeviceId
one device
    ↓
$device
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

Action request (existing call syntax):

```text
$self.reset()
$device.start()
```

Component Event interaction block retains the existing `on` concept, now using the reserved context roots:

```text
on $self.startRequested {
    $device.start()
}
```

The structured Scene model remains authoritative for the resolved component/device identity behind these readable references.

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

For `$device`, the stable identity comes from the component instance's device binding plus the selected device capability, not from persisting a fragile text symbol.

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

---

## 10. Migration from the exploratory M6.5 surface

The parser/compiler migration must be explicit.

| M6.5 exploratory form | DSL v1 |
| --- | --- |
| `component.state` | `$self.state` |
| `device.pressure` | `$device.pressure` |
| `outlet.pressure` arbitrary external symbol | not supported in v1 |
| `if x then a else b` expression | removed |
| `if x { ... } else { ... }` | retained |
| optional `;` / newline | retained |
| no `case` | add `case` with `_` fallback |

Because persisted Scene semantics are structured, existing persisted canonical scenes should migrate through semantic/schema migration authority rather than by rewriting persisted DSL strings as runtime truth.

Editor-only stored exploratory DSL source, if any, must either be migrated deliberately or rejected with a useful diagnostic; do not silently reinterpret old arbitrary roots.

---

## 11. M9 implementation boundary

This contract is frozen before M9A2 editor UI work.

Execution order:

```text
M9A1.0
    freeze Attribute / Property + DSL surface authority
        ↓
M9A1 schema / Scene migration work
        ↓
parser / analyzer / lowering migration to $self / $device + case
        ↓
M9A2 editor / completion UI consumes the frozen language
        ↓
M9B1 runtime proves Property-only mutation authority
```

Do not build production completion/editor UI around the old `component` / arbitrary source-symbol syntax.

</details>
