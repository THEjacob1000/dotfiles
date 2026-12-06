# Library resilience (supplementary)

Community reference: [type safety](../rust-api-guidelines/src/type-safety.md),
[dependability](../rust-api-guidelines/src/dependability.md). Read only the relevant sections and
compatible Microsoft additions below.

- [M-AVOID-STATICS: Avoid statics](../microsoft/src/guidelines/libs/resilience/M-AVOID-STATICS.md)
- [M-BUILD-RESULT: Builders validate in final `.build()`](../microsoft/src/guidelines/libs/resilience/M-BUILD-RESULT.md)
- [M-INTEGRATION-TESTS: Integration tests live under `tests/`](../microsoft/src/guidelines/libs/resilience/M-INTEGRATION-TESTS.md)
- [M-LOG-NOT-PRINT: Production code uses telemetry, not println](../microsoft/src/guidelines/libs/resilience/M-LOG-NOT-PRINT.md)
- If a real fixture cannot reliably exercise an important I/O outcome, consider a small
  [effect seam](../design-and-concurrency.md#model-the-operation-not-the-plumbing); see
  [M-MOCKABLE-SYSCALLS](../microsoft/src/guidelines/libs/resilience/M-MOCKABLE-SYSCALLS.md).
- [M-NO-GLOB-REEXPORTS: Don't glob re-export items](../microsoft/src/guidelines/libs/resilience/M-NO-GLOB-REEXPORTS.md)
- [M-STRONG-TYPES-GUARD: Newtypes guard their invariants](../microsoft/src/guidelines/libs/resilience/M-STRONG-TYPES-GUARD.md)
- [M-STRONG-TYPES: Use the proper type family](../microsoft/src/guidelines/libs/resilience/M-STRONG-TYPES.md),
  subject to the local checked-public-type policy in `rust-guidelines`
- [M-TEST-UTIL: Test utilities are feature gated](../microsoft/src/guidelines/libs/resilience/M-TEST-UTIL.md)
