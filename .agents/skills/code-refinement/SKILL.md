---
name: code-refinement
description: Refine an owned codebase across its real language components, combining relevant language guidelines with readable code-golf reductions and the repository's verification gates. Use for an audit, focused cleanup, or staged whole-repository improvement.
generated-by: numen-sync
---

# Code refinement

Refine correctness and maintenance cost together. This skill owns the scope, stages, and
verification. Load the target repository's instructions, `code-golf`, and the relevant language
guidelines before deciding what to change; use code-golf's candidate patterns and proof rules inside
the current lane, not as a second sweep or a recursive restart of refinement. Code-golf is a
criterion for **every** fixer, not an optional last pass: for each candidate, identify the
obligation, ask whether a responsibility, state, branch, layer, dependency, or ownership handoff can
disappear, and accept only a supported, readable reduction. A shorter implementation that hides an
invariant, compresses names, adds avoidable work, or makes the flow harder to understand loses to
clear code. Equally, don't preserve redundant complexity merely because it passes checks.
Correctness, security, public behavior, compatibility, resource constraints, and repository
architecture are hard boundaries. Strict repository policy wins over either skill's general advice.
Don't run one whole-repo guidelines rewrite followed by a second whole-repo golf rewrite.

## Scope and route

Interpret the request before editing. An **audit** inventories and ranks candidates, contracts,
proof needs, and uncertainty without mutation. **Focused** work changes the named component or
behavior and its real callers/boundaries; it doesn't opportunistically sweep unrelated packages. A
**sweep** inventories every owned component in the stated scope and works through it in dependency
stages. A few cosmetic fixes do not complete a sweep. Mark every area accepted, rejected, blocked,
or uninspected. Follow [component and language routing](references/routing.md) to classify
manifests, active source, workspace membership, generated code, CI, toolchain, and verification
commands. Never pick one language by extension majority. Load `rust-guidelines` for Rust,
`go-guidelines` for Go, `typescript-guidelines` plus repository conventions for
TypeScript/JavaScript, and `python-guidelines` for Python. Load framework guidance only when the
affected component actually uses that framework. Other languages retain their own repository-native
rules and gates; absence of a dedicated skill isn't permission to omit them. Load code-golf's
relevant language, workflow, and proof sections on demand, not its entire library at once.

Select the repository-native verification route before editing. Follow `rust-guidelines` for the
ordinary Rust changed-code check. The [optional Rust gate](references/rust-tools.md) is a separate,
stricter route. Keep the selected route and any required baseline; fix or report failures rather
than changing gates to pass.

Identify affected contracts and existing changes. Capture the baseline the selected gate or
comparison needs; use reported failures as evidence and distinguish a red check from one that
couldn't run. Recheck audit findings before changing code. Before deleting code, verify what can
reach it, including external entry points and supported build variants; an empty caller search isn't
proof.

Use [the refine loop](references/refine-loop.md) for staged sweeps or audits that need a persistent
debt inventory, including its
[independent review batches](references/refine-loop.md#independent-review-batches) for subjective
assessment. For focused work, use the existing task and affected native checks. Scans track debt;
checks establish correctness.

Full 20-dimension holistic review is milestone-only, after a substantial capability lands or before
a release. Between milestones use `ripwire --quality-delta --scope=diff` plus one independent
`code-reviewer` per lane; do not repeat holistic batches to refresh a saturated score.

## Choose and change

Rank opportunities by maintenance burden, contract risk, and evidence, not lines removed. Prefer
expressing stable invariants in types over repeatedly checking at runtime. Establish construction
and mutation boundaries before retiring guards; keep ingress/effect evidence and useful compiler
witnesses. Review relevant language rules beyond scanner hits. For a non-obvious reduction, explain
the contract preserved, the evidence, and any meaningful tradeoff. Report line deltas only when the
selected gate or request uses them. Keep boundaries that enforce invariants, security, or genuine
replaceability. Reject denser code and fixes that introduce special cases, duplication, or unrelated
responsibilities. Newly discovered debt is not necessarily a regression, and a higher score is not
proof of a repair. Record a candidate's blocker and continue independent in-scope work. Preserve
diagnostics, test strength, and supported public behavior; get approval before installing tooling.

For a sweep, order work by dependency: shared types, APIs and schemas before consumers. Use `cowork`
for concurrent task workspaces, outcome selection, revalidation, local-main publication and cleanup;
it is the authority for those mechanics, not a second workflow defined here. Keep coupled changes in
one coherent task when they cannot be independently reviewed. Complete each accepted cutover: update
every caller, affected test, document and wiring, and remove superseded exports or wrappers without
a supported contract.

Apply code-golf's test-retirement proof: name the surviving witness for any retired obligation and
keep runtime evidence at trust boundaries. Review retired test identities under the
[optional Rust gate](references/rust-tools.md) when selected.

## Verify and close

Run affected native checks and relevant entry-point cases, including supported failures and
variants, on the settled change. For a staged sweep, verify shared contracts after integration and
run the selected gate on the integrated scope. Keep one verification owner across workspaces; reuse
stage evidence that covers the final candidate. Compare observed results with any selected baseline.
Get the independent review required by doctrine, fix defects in the stated contract, and rerun
affected checks after behavior-changing fixes. Fix root causes in bounded fix/verify rounds, at most
three for a sweep; if checks remain red, report the blocker rather than calling the work complete.
Report what changed, material tradeoffs, observed verification, and any rejected, blocked, or
uninspected scope. Passing checks on edited lanes do not complete a sweep.
