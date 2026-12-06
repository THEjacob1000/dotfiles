# Proof and test retirement

"It compiles" proves that one program is well-typed under one configuration. "Tests pass" proves
that the exercised observations satisfy the existing assertions. Neither establishes equivalence for
an untested input, a different feature set, or a wire client. Name the removed responsibility, the
contract it served, and the evidence that the responsibility is now unnecessary or performed
elsewhere.

## What can an observer tell?

Compare old and new behavior at the actual boundary, not at a private helper. List the supported
callers and inputs, then check:

- Returned values, precision, normalization, empty and malformed inputs, and state transitions.
- Errors: whether failure occurs, its public type/code, response status/body, retryability, and
  whether partial state was committed. Exact prose matters only where the contract promises it.
- Ordering: output order, callback/event order, concurrency and cancellation, including whether a
  side effect occurs before failure.
- Timing where specified: timeout/deadline behavior and scheduling guarantees. Don't claim identical
  wall-clock duration for ordinary code.
- Resources: ownership, close/drop timing, lock scope, memory and allocation budgets where material,
  and cleanup on failure.
- API and wire compatibility: exported names/signatures, serialized names and defaults,
  request/response shape, persisted formats, migrations, consumers in other packages and languages.
- Security and trust boundaries: authorization, validation, escaping, secret handling and
  denial-of-service limits. A type or private field doesn't establish any of these at runtime.

Example: replacing `parse → validate → write` with `parse → write` is not a reduction because both
paths return the same value on valid input. Compare malformed input and storage state. Likewise,
replacing an ordered loop with concurrent work can return the same set while changing the visible
order and first error. If a deliberate behavior change is desired, separate it from an equivalence
claim and get authorization under the governing project process.

Concrete boundary traps: removing an explicit tenant/scope check because the request already has a
typed `TenantId` may turn a fail-closed authorization rule into a cross-tenant read; prove the
permission decision with an authenticated negative request, not a compile result. Replacing a DTO
with a direct entity serialization can expose a previously omitted private field in browser JSON
even when server callers still typecheck. Combining a phone update and verified-state reset into
separate writes may make an intermediate verified-but-changed number observable; preserve atomicity
and test the persisted state after failure.

## Evidence ladder

Match evidence to the changed obligation: build or type checks for static claims, focused boundary
checks for runtime claims, and measurements for performance claims. Record environment details that
affect the result. Exercise supported configurations that can change the outcome and name material
configurations left unverified.

For complex replacements, compare old and new behavior on inputs that distinguish them, and retain
any minimal counterexample. If simpler evidence cannot settle whether an assertion detects a
regression, introduce a plausible fault, confirm the intended failure, and restore the
implementation.

## When the compiler is the witness

Static rejection can replace a runtime assertion only when the rejected state truly cannot be
constructed by any supported caller and cannot arise after construction. Close *both* pathways:

1. Enumerate every constructor and conversion: public literals, defaults/zero values, factories,
   deserializers, reflection, plugin ABI, FFI and unsafe code, database hydration, test-only helpers
   and external consumers.
2. Enumerate mutation: setters, mutable aliases/interior mutability, shared maps/slices/arrays,
   callbacks and async tasks, raw pointers and external systems. Check whether validation occurs
   before or after mutation and on every ingress.
3. Identify the exact static rule, visibility boundary and configurations for which it holds. Prove
   the trusted constructor establishes the invariant and every permitted mutation preserves it. If a
   route remains open, retain the runtime guard or narrow the claim.

Rust private fields stop ordinary external struct-literal construction, not same-module/descendant
code, an exposed unchecked constructor, unsafe/FFI, or deserialization that bypasses the intended
factory. `#[derive(Deserialize)]` can construct a value from data without calling `new`; review that
path before deleting `new`'s validation. For example, a claims type with private `tenant` and
`scope` fields may still be populated by `serde_json` from an untrusted token or fixture; decoding a
struct isn't equivalent to authenticating the token and authorizing the scope. Rust's privacy rules
and unsafe proof obligations are separate
[Rust Reference: visibility](https://doc.rust-lang.org/reference/visibility-and-privacy.html),
[unsafe](https://doc.rust-lang.org/reference/unsafe-keyword.html).

TypeScript's `type Positive = number & { readonly __brand: unique symbol }` can constrain ordinary
checked callsites, but `as Positive`, `any`, plain JavaScript, JSON, and third-party callers can
still deliver invalid numbers. Assertions are erased and do not validate runtime data
[TypeScript Handbook: type assertions](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#type-assertions).
Go `type Port struct { n uint16 }` hides `n` from other packages, but `var p Port`, `Port{}` and
package-internal literals produce the zero value; ensure zero is valid or check it. Go explicitly
guarantees zero values [Go specification: zero value](https://go.dev/ref/spec#The_zero_value). These
examples do not justify removing parsing, protocol, authentication, or persistence tests.

A compile-negative witness must fail *for the intended reason*, not merely return nonzero. Compile a
positive control in the same harness, imports, dependency graph and compiler flags, then change only
the forbidden operation in the negative case. Require the expected diagnostic/code at the relevant
source span; reject missing imports, unavailable dependencies, syntax errors and unrelated type
errors. For example, a Rust external-crate snippet should compile when it calls
`Port::new(NonZeroU16::new(80).unwrap())` and fail specifically on
`Port { n: NonZeroU16::new(80).unwrap() }` because `n` is private. That only proves a caller can't
bypass the factory with a literal; the factory's own contract needs separate evidence. If the
positive snippet cannot import the library, no privacy claim has been tested. `rustdoc`'s
`compile_fail` checks failure to compile, not necessarily the diagnostic you intended; pair it with
a harness that checks the error when that distinction matters
[rustdoc: documentation tests](https://doc.rust-lang.org/rustdoc/write-documentation/documentation-tests.html#compile-fail).
TS negative checks likewise need the intended diagnostic, not a broken module resolution; Go
negative fixtures need the intended access/type error, not an unrelated package build failure.

A durable compile-negative test is worth keeping when an API change could plausibly reopen the
invalid construction path. Otherwise a one-off controlled compilation can establish the fact without
adding permanent test infrastructure. Neither proves that a network payload is valid, that
permissions are enforced, or that cleanup happens.

## Decide per test, not per file

For assertions affected by a reduction, identify the behavior each protects:

| Decision | Condition | Action |
| --- | --- | --- |
| Keep | Still protects a public boundary, failure, ordering, security property, resource lifecycle or plausible regression | Keep its observable assertion and update setup only when the API changes. |
| Migrate | Contract remains but entrypoint/representation changes | Move the assertion to the new public boundary; make sure it would fail if the behavior regressed. Don't rewrite it to assert private wiring. |
| Retire | Obligation was intentionally removed with authorization, is now impossible by closed static construction/mutation, or is redundantly proved by a surviving stronger witness | Name the reason and surviving witness. Remove only this test/assertion after checking no unique case is lost. |
| Block | Cannot establish the contract, the proof route, or governing policy permission | Preserve the test and report the unresolved obligation. |

An old test named `rejects negative port` might retire only if the *public input* changes to a type
that cannot express negatives, every supported construction and mutation route is closed, and the
compiler witness captures the boundary. If a runtime factory still accepts signed integers, its
negative-input test stays: field privacy does not prove that factory's validation. Its sibling
`rejects negative port in JSON request` stays: JSON reaches runtime without the compile-time
guarantee. `closes socket on parse failure` stays even if parsing now returns a branded type because
ownership and failure timing are independent properties. A duplicate fixture or tautological
assertion can go; a malformed-input regression with a documented status code cannot be waved away as
\"covered by types.\"

Before removing a test or fixture, check for unique coverage and identify what still catches the
regression. Account for every case when retiring a whole file. Report retired tests and the count
change. Use a ledger only for bulk retirement or when project policy requires one.

## Policy and cost limits

Retire tests only when project policy permits it. Preserve or meaningfully migrate any required
compatibility or security witness, and report retirement as blocked if policy forbids it. A ledger
never excuses failed, ignored, weakened or unaccounted tests.

Measure performance only when the proposed reduction makes a performance claim or touches a known
performance-sensitive path. Compare representative workloads with the same build mode, input
distribution and environment, and record allocations/latency/throughput appropriate to the claim. A
shorter loop isn't automatically faster, and a benchmark isn't mandatory for an unrelated
simplification. If measurement is unavailable, say performance is unverified, not improved.

Reducing fixture startup, changing fixture ownership or changing a test dependency fence:
[slow tests and fixture ownership](slow-tests.md).
