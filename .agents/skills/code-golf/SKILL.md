---
name: code-golf
description: Default for every coding task, including implementation, fixes, refactoring, review and tests. Deliver the smallest readable, safe solution that satisfies the request across Rust, TypeScript/JavaScript, Go and Python. Not character minification or permission for unrequested cleanup.
generated-by: numen-sync
---

# Code golf

Build the least that fully satisfies the request: a small fix stays a small fix, with no speculative
configuration, dependencies or scaffolding. Longer clear code beats shorter dense code.

Reuse in order: local code or a house pattern, the standard library or platform, an installed
dependency, then direct implementation. Confirm semantics. A reduction removes a state, decision,
ownership handoff or duplicate work. A move that clarifies a boundary can be worthwhile without
being a reduction.

Readability, correctness and safety are hard constraints. No compressed names, nested ternaries,
clever chains, type/macro tricks or hidden effects to save lines. Write single-use logic inline at
its one call site; a named local value or a one-line comment carries the meaning a helper name
would. A new function earns its place with a second real caller or a real ownership, trust,
lifecycle, compatibility or required swappability boundary; keep those boundaries even with one
implementation. Don't trade away resource constraints or add avoidable runtime work for a smaller
diff.

## Prove the actual change

Understand the affected flow and callers before editing. Preserve observable values, errors, wire
formats, side effects, ordering, cancellation, cleanup and concurrency. Compiler checks apply only
within their actual construction and mutation boundary; they don't validate network data,
deserialization, FFI or runtime authorization. Never suppress a diagnostic, swallow an error, remove
a security check or weaken an assertion to make a change pass.

Complete the cutover: migrate affected callers and remove obsolete helpers, exports and wiring.
Verify the changed path and plausible failures with the smallest applicable project checks; retain
required gates. Benchmark before claiming a performance gain.

When adding or reviewing tests, reuse existing coverage or a focused check when it proves the
changed behavior. Add a durable test only for a plausible regression existing checks would miss, or
when the user or project requires one.

## Load detail only when needed

The entry is the default; don't preload the handbook. Open complete relevant sections, not every
linked file:

- Hunting a real simplification opportunity: [reduction catalog](references/reductions.md).
- Compiler guarantees, equivalence or test retirement:
  [proof and tests](references/proof-and-tests.md).
- Language-specific decisions: [Rust](references/rust.md),
  [TypeScript/JavaScript](references/typescript-javascript.md), [Go](references/go.md). For Python,
  use `python-guidelines` alongside the shared reduction and proof rules. Keep the project's
  language guidelines in force.
- Explicit audits and sweeps: [workflow](references/workflow.md). If `code-refinement` already owns
  the work, stay in its current lane.
- Skill maintenance only: [evaluations](references/evaluations.md) and
  [sources](references/sources.md).
