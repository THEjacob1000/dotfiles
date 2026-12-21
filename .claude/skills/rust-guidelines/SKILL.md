---
name: rust-guidelines
description: Required before implementing, refactoring or reviewing Rust, including read-only review. Design, ownership, errors and changed-code verification.
generated-by: numen-sync
---

# Rust guidelines

Identify the caller, invariant and failure first. Respect user and repo policy, toolchain,
MSRV, targets, Cargo conventions and public contracts before this policy and upstream guides.

- **Model.** Make fixed facts compiler-checked where practical: `const fn` alone does not prove
  evaluation. Use checked construction, decoding and mutation for constrained values; use newtypes
  for real mix-ups, exhaustive enums for exclusive states, and consuming transitions for genuinely
  static ordering. Check permissions, filesystem contents, session generation and remote state at
  use. See [design and concurrency](references/design-and-concurrency.md).
- **Shape.** Start concrete. Use generics for actual static substitution and `dyn` for runtime
  substitution, heterogeneous storage or deliberate erasure. Reuse fitting traits, derives and
  existing APIs without changing semantics. Check the domain type itself satisfies caller bounds
  (`FromStr`, `TryFrom`, `AsRef`, `IntoIterator`, `Display`), not just its inner primitive. Test
  through that caller. Use direct fields for transparent data, accessors for
  contracts and narrow visibility. Prefer snake_case modules. Keep wrappers, builders, forwarding
  and macros only when they remove real complexity or protect a boundary.
- **Ownership.** Borrow, move or scope work before adding clones, shared ownership or `'static`.
  Justify boxing, pinning, erasure and synchronization separately. Bound input, allocation,
  queues and work; give cancellation, completion, shutdown and cleanup an owner. Measure before
  claiming a performance gain.
- **Flow.** Aim for one or two levels of nesting. At three or more, reconsider state, signature
  and flow: prefer early return, `let-else`, `?`, exhaustive matches and clear iteration over
  single-use helpers or dense chains that merely hide nesting.
- **Boundaries.** Decode known shapes into checked types at ingress; keep `Value` for opaque or
  forward-compatible payloads. Read [typed errors](references/typed-errors.md) when adding or
  changing fallibility, and follow its [panic policy](references/typed-errors.md#panic-policy).
  Base error types on recovery, not on the parser used or the outward error code.

## Changed-code check

When delegating, include a concrete example call as an acceptance test in the brief. Name the
expected return type and the trait bound the domain type must satisfy. Passing its inner
primitive instead can compile while leaving the requested API unusable. Verify the child's
patch against that call yourself, including which failure the caller receives.
Before handoff, commit or review verdict, run from the root alongside repo checks:

```sh
numen refine rust-diff [--base REV --head REV] [--file PATH ...]
```

Default: working copy. Use `--head` for one commit, both revisions for ranges, repeated `--file`
to isolate shared work. Reviewers recommend and implementers record each Review disposition
in the handoff: location, risk and `fix` with verification or `keep` with caller evidence.
No suppressions. Only proven policy violations fail; measurement tradeoffs are advisory.
Name gaps and manually review uncovered changes and callers.

## Rust review and handoff

Trace actual callers at the named revision. Check:

- What invalid states remain constructible? What can the compiler prove? What changes between
  check and use? Can blocking, panic or diagnostic leakage cross a boundary?
- Who owns cleanup? Why this abstraction and control flow? What already implements it?
- Which errors change recovery? Between effects, trace failure, cancellation and restart.
  Check stored identity, freshness, transaction isolation and whether one bad item starves others.
- Which realistic bug would fail which assertion? Mutate if unclear. For compiler guarantees
  show a valid case and rejection for the right reason; test decoding and effects too.

Give blockers a concrete trigger, consequence and verification, not an idiom preference.
Reproduce compiler claims when possible. Hand off scope, callers, evidence, decisions and gaps.

## Load only what the task needs

Select the relevant [Google style](references/topics/google.md) excerpt. Platform rules apply
only to that platform. Use [design and concurrency](references/design-and-concurrency.md)
for ownership, lifecycle and execution decisions.

- [Universal](references/topics/universal.md), [errors](references/topics/errors.md),
  [correctness](references/topics/correctness.md), [performance](references/topics/performance.md)
- [API design](references/topics/libs-ux.md), [resilience](references/topics/libs-resilience.md),
  [interop](references/topics/libs-interop.md), [library builds](references/topics/libs-building.md)
- [Applications](references/topics/apps.md), [workspace](references/topics/project.md),
  [FFI](references/topics/ffi.md), [macros](references/topics/macros.md)
- [Rustdoc](references/topics/docs.md), [agent-facing APIs](references/topics/ai.md),
  [upstream](references/topics/upstream.md), [rule IDs and maintenance](references/maintenance.md)
