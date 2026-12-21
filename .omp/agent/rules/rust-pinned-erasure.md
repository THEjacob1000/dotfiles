---
description: Boxing and pinning an async block or spelling an erased future return
astCondition:
  - 'Box::pin(async { $$$BODY }).await'
  - 'Box::pin(async move { $$$BODY }).await'
  - 'let $F = Box::pin(async { $$$BODY });'
  - 'let $F = Box::pin(async move { $$$BODY });'
  - 'fn $NAME($$$ARGS) -> Pin<Box<dyn Future<Output = $OUT>>> { $$$BODY }'
  - 'fn $NAME($$$ARGS) -> Pin<Box<dyn Future<Output = $OUT> + Send>> { $$$BODY }'
  - 'pub fn $NAME($$$ARGS) -> Pin<Box<dyn Future<Output = $OUT>>> { $$$BODY }'
  - 'pub fn $NAME($$$ARGS) -> Pin<Box<dyn Future<Output = $OUT> + Send>> { $$$BODY }'
scope: "tool:edit(*.rs), tool:write(*.rs)"
interruptMode: never
repeatMode: once
generated-by: numen-sync
---

Check ownership, pinning and erasure separately. Prefer native `async` or `impl Future` when the
caller needs neither a heap-owned value nor runtime type erasure. Keep the boxed seam where
recursion, owned indirection or heterogeneous storage needs it. See
skill://rust-guidelines/references/design-and-concurrency.md#treat-allocation-pinning-and-erasure-separately.
