---
name: rust-guidelines
description: Write, refactor, or review Rust following Google's style guide, with local typed-error and exhaustive-API policies plus supplementary Rust community and Microsoft guidance.
generated-by: numen-sync
---

# Rust guidelines

Precedence: user instructions and repository constraints (including configured lints), local policy,
Google, then compatible community and Microsoft guidance. Apply it to the requested change, not
unrelated restructuring. The [panic policy](references/typed-errors.md#panic-policy) overrides
Google's "prefer `expect`" and developer-binary exception and Microsoft's M-PANIC-ON-BUG.

## Local policy

- Prefer exhaustive enums and constructible structs unless API evolution requires otherwise. See
  [checked invariants and API shape](references/design-and-concurrency.md#checked-invariants-and-api-shape).
- Preserve typed failures and recovery distinctions. For error boundaries and absence/failure
  conversions, see the [error index](references/topics/errors.md).

## Traps agents fall into here

- **JSON as a type system.** Deserialize into validated types at ingress; keep `serde_json::Value`
  for opaque payloads.
- **Bool-shaped enums.** Name real states. For independent bools, see
  [lint exceptions](references/topics/universal.md) when the lint's premise is false.
- **Unbounded reads.** Enforce a byte ceiling with limit-plus-one reads; reject overflow, check
  length prefixes and bound queues before allocation.
- **Publishing before validation.** Validate the whole candidate first; replace durable files by
  temp write, sync and rename as required.
- **Second parsers.** Reuse the owning argv, path, config or header parser; preserve wire and
  platform semantics.
- **Wildcards on owned enums.** List variants; keep fallback handling for foreign non-exhaustive
  types and open wire values.
- **Accidental `pub`.** Export supported boundaries; use narrower visibility for internal consumers.
- **Go-parity numerics.** In crates that depend on `numen-gomath`, keep specified operand order and
  call it; no reassociation, `mul_add` or libm replacement outside it.

## Load only what the task needs

Resolve links from the installed skill directory. Choose the topic that answers the decision. For
Google style rules, select the relevant excerpt from the
[Google index](references/topics/google.md); platform rules apply only to the named platform.

| Task | Index |
| --- | --- |
| Supplementary sources, formatting, design patterns, known `C-*` rules | [Upstream sources](references/topics/upstream.md) |
| Naming, static checks, false-premise lint exceptions, logging | [Universal](references/topics/universal.md) |
| Ownership, traits/types, timeout, spawn, shutdown and blocking work | [Design and concurrency](references/design-and-concurrency.md) |
| Public APIs, builders, generics, service ownership | [API design](references/topics/libs-ux.md) |
| Checked types, validation, test boundaries, global state | [Resilience](references/topics/libs-resilience.md) |
| Trait bounds, I/O abstractions, dependency types | [Interoperability](references/topics/libs-interop.md) |
| Cargo features and library build behavior | [Library builds](references/topics/libs-building.md) |
| Unsafe, soundness, panic contracts | [Correctness](references/topics/correctness.md) |
| Allocation, profiling, benchmarking, build tuning, async scheduling, batching | [Performance](references/topics/performance.md) |
| Foreign calls and platform boundaries | [FFI](references/topics/ffi.md) |
| Declarative or procedural macros | [Macros](references/topics/macros.md) |
| Application reporting, allocator or CPU choices | [Applications](references/topics/apps.md) |
| Workspace layout, edition, MSRV | [Project](references/topics/project.md) |
| Rustdoc and public examples | [Documentation](references/topics/docs.md) |
| Agent-facing APIs and meaningful tests | [AI](references/topics/ai.md) |

For rule-ID lookup and vendored-source maintenance, read [maintenance](references/maintenance.md).

In review, report the concrete failure mechanism and consequence.
