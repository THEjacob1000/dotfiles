---
description: New Rust shared ownership with interior mutation
astCondition:
  - 'Arc::new(Mutex::new($VALUE))'
  - 'Arc::new(RwLock::new($VALUE))'
  - 'Arc::new(tokio::sync::Mutex::new($VALUE))'
  - 'Arc::new(tokio::sync::RwLock::new($VALUE))'
  - 'Rc::new(RefCell::new($VALUE))'
scope: "tool:edit(*.rs), tool:write(*.rs)"
interruptMode: never
repeatMode: once
generated-by: numen-sync
---

Check who needs to mutate the same state and whether they outlive its owner. A borrow, immutable
snapshot or scoped task can avoid shared ownership and interior mutation. Keep both where
independent owners need them. See
skill://rust-guidelines/references/design-and-concurrency.md#scope-the-actual-work-not-just-the-waiter.
