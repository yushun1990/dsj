# T · Preparing a selected drawing and its instance inputs

2026-12-19 · [PLAN §11.5](../../PLAN.md#t-implementation-order) · [Approved scope](../reviews/cam-t/README.md) · [Product evidence](../acceptance/cam-2d.md#t-补充验收)

| Decision or work item | Status and boundary |
| --- | --- |
| CAM-ARCH and T implementation scope | `accepted`. The owner authorized T after #240 merged |
| T implementation | `active`. The existing editors and runtime still use the experimental paths |
| First increment | `implemented` for independent review. A caller can validate the complete drawing and both placements offline, identify bad assignments and obtain the exact members needed |
| Product acceptance | No T1–T9 scenario has complete candidate evidence. The D regression is still required |

Base `62ec8d9cfc4c7e5e11685c0a77f990d32f3dd9a2` (#240).
Implementation head `7bf1b803f06c3d6583dfdd7299f9d90f9cc7b3f4`.
The following tracking commit only changes documentation. The PR records its head separately.

## What main actually provided

`git rev-parse 1cdf0a1:src 62ec8d9:src` returned `e7a9969ea0247dbd70842ceb2657cc91b9dc1012` twice.
`git diff --name-only 1cdf0a1..62ec8d9` listed 13 Markdown files. I traced the
[production paths](../reviews/cam-t/source-audit.md#实际路径) and replayed the
audit's JS, MJS and JavaScript blocks using `node --import tsx --input-type=module`
and its two shell blocks for R1–R3 on the base. These used hand-built data.

| Product task | Observation on main | Gap |
| --- | --- | --- |
| Draw once and select the same content twice | The existing canvas, anchors and history support D. Node creation and reopen fill defaults. The same saved scene packed a label of `65.0 %`, then `B` after a library edit | Capture A from placement through history, persistence, import, export and standalone. Keep the library independent |
| Declare and connect inputs | Omitted and explicit 65/85 became identical. The text parser rejected a direct external reference. A hand-built plan could read two devices | Keep source text and measurement constraints, support independent members, validate type, purpose, unit and source before running |
| Compute the current display | Removing readings restored 65/85. A 0.65 → absent → 0.65 sequence made zero final Property notifications. Sample height stayed at 0.65 and text at `65.0 %` | Use a single current snapshot with explicit unavailability, short-circuit branches, local diagnostics and same-value recovery (JA-001, O1) |
| Read only what this work needs | Starting a failing second source stopped the first. Even two unbound arrows started both sources | Acquire the prepared list only. Stage startup reports, invalidate callbacks and release every acquired handle on failure or exit (R1, R2) |
| Compare and draw consistently | Binary multiplication classified 1,053 of 8,500 equal pairs below the threshold. The [existing pixel evidence](../reviews/cam-t/source-audit.md#r4-渐变遮蔽填充) shows a gradient masking solid fills | Implement decimal exponent shifting at the validated conversion (R3). Deliver one complete fill result to the adapter (R4). Neither is proven by validation |

## Production boundary delivered

- [Component preparation](../../src/component-system/authored-component.ts) uses the shared profile, anchor and static drawing checks in `definition.ts`, `validation.ts` and `visual.ts`. Pass the definition and drawing as data. The selection includes original source, layer order, geometry, styles and inline resources. It excludes repository metadata, mutable library references, scripts, rules and animations. Managed SVG must match its data URL. Raster checks cover the inline envelope, without decoding pixels.
- [Inputs](../../src/component-system/inputs.ts) and [formulas](../../src/component-system/formulas.ts) accept the [component example](../reviews/cam-t/README.md#在组件工作台画一次) in `definition.source`. Declare inputs before assignments. The component reads local inputs only. Targets are rectangle height and fill, text content and layer visibility. An ID can be quoted. One formula owns each target. The optional fill or text placeholder stays outside the expression. Each formula lists its possible input dependencies. Actual branch reads depend on evaluation.
- [Selection and placement preparation](../../src/scene/prepare-components.ts) capture validated, frozen copies. Equal content can be reused regardless of object key order. Same-type changes conflict. A complete selection rejects duplicate, reserved, missing and unused types. Each placement has its own ID, source and expected member descriptions. A rejected candidate cannot change an earlier result.
- [Scene input assignments](../../src/scene/input-assignments.ts) have a narrower grammar than component formulas. The scope examples use shorthand. This increment spells the three identity fields separately, including when a name contains punctuation.

```text
level = @["B","LT2","levelFraction"] * 100%
high = @["B","LIMIT9","highPct"]
warningColor = #FFFF00
```

An explicit reference requires matching metadata. A missing provider meaning
stays `null`. A declared conflict fails. Only a direct percentage or a measured
fraction with the indicated conversion can supply a measurement. No live
read, permission or freshness is inferred. Omission selects a declared ordinary
default once. An explicit literal or member remains selected. A `50%` literal
on measured level reports the placement, input, source range and four affected
outputs. [Source offsets](../../src/component-system/authoring-source.ts) count
UTF-16 code units from zero and exclude the end.

The preparation limits are 16,384 code units per program, 64 inputs, 128
targets, 64 operands including parentheses per formula, 256 layers per drawing,
128 definitions and 1,024 placements. The definition and placement batches
each have a copy budget of 100,000 values, 48 levels and 8,388,608 string
code units. These implementation limits bound work during validation.
They establish no performance or image decoding guarantee.

[Existing package validation](../../src/packages/scada-work-package.ts) uses the
[same type uniqueness and reservation checks](../../src/scene/component-selection.ts).
`registry-view.ts` and `scene/validation-core.ts` allow definition-only lookups.
The older component and Scene readers reject mixed source and member fields.
No Scene version, transport format or editor action has changed. The new
in-memory model acquires no host resources and runs no authored code.

## Evidence on the implementation head

Node 22.23.1 with locked dependencies installed by `npm ci --no-audit --no-fund`.

| Command | Observed result |
| --- | --- |
| `node_modules/.bin/tsx scripts/check-component-preparation.ts` | Passed. One shared selection, five inputs and five targets. Two placements need three members with an external limit, two with a literal limit. A two-arrow work needs zero. A progress bar preserves a zero default. The R2 collision pair remains independent. Malformed programs, bad units, false measurements and conflicting selections fail |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed, including 221 modules in the dependency audit |
| `npm test` | Passed all 67 model checks and 56 syntax checks, including scoped Scene and work-package validation with no renderer |
| `npm run build` | Passed TypeScript and Vite production build |
| `node_modules/.bin/vite preview --host 127.0.0.1 --port 4296 --strictPort` and `node --input-type=module < /tmp/dsj-t-package-probe.mjs` | Local Playwright probe of existing-format distribution. See reproduction below |

The temporary probe used Chromium 153.0.8010.12 and Firefox 155.0. In each
browser, explicitly import the bundled process valve, create a work, add the
valve, save, and export from the work list. Close Studio. Open that original
download in a fresh `#/runtime` context. Both showed two nodes and one bundled
definition. In separate copies set a node's `source`, set its `members`, add
`definition.source`, duplicate a dependency or remove the dependency. Change
the candidate work name so a mistaken replacement is visible. After each
rejection check the original name, canvas identity and pixels, then reopen
the valid download. Both browsers rejected 5/5 and reopened 5/5 without page
errors. The error banner changed canvas height from 640 to 891 in the first
comparison. At equal 1440 × 640 canvas size the pixels matched in every case.
This covers the changed existing file reader only.

## Remaining work

**Next eligible increment** is [pure snapshot evaluation](../../PLAN.md#t-implementation-order).
Use the prepared sources to distinguish unavailable, invalid and usable values,
apply R3 and derive each result and its drawing instruction separately. Keep
authoring declarative. No session, clock, operation or authored lifecycle is
needed for that step.

The remaining increments must connect validated content to real editor gestures,
history, versioned storage, simulation, host observation, actual pixels and
isolated delivery. The browser check above cannot establish T, the D regression,
R1–R4 closure, deployment or provider guarantees. Workspace redesign, M/I/V/P,
composition and 3D remain outside this work.
