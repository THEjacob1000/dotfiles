---
description: Explicit Rust error erasure in a conversion or generic Result alias
astCondition:
  - 'Box::<dyn Error>::from'
  - 'Box::<dyn Error + Send + Sync>::from'
  - 'Box::<dyn std::error::Error>::from'
  - 'Box::<dyn std::error::Error + Send + Sync>::from'
  - 'type $NAME<$T> = Result<$OK, Box<dyn Error>>;'
  - 'type $NAME<$T> = Result<$OK, Box<dyn Error + Send + Sync>>;'
  - 'pub type $NAME<$T> = Result<$OK, Box<dyn Error>>;'
  - 'pub type $NAME<$T> = Result<$OK, Box<dyn Error + Send + Sync>>;'
  - 'type $NAME<$T> = std::result::Result<$OK, Box<dyn std::error::Error + Send + Sync>>;'
scope: "tool:edit(*.rs), tool:write(*.rs)"
interruptMode: never
repeatMode: once
generated-by: numen-sync
---

Preserve typed failures below the reporting boundary so callers can recover without inspecting
error text. Keep erasure for final reporting or a contract that requires it. See
skill://rust-guidelines/references/typed-errors.md.
