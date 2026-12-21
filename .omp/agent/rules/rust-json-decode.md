---
description: Explicit Rust decoding into a generic JSON value
astCondition:
  - 'serde_json::from_str::<serde_json::Value>($INPUT)'
  - 'serde_json::from_slice::<serde_json::Value>($INPUT)'
  - 'serde_json::from_str::<Value>($INPUT)'
  - 'serde_json::from_slice::<Value>($INPUT)'
  - 'let $VALUE: serde_json::Value = serde_json::from_str($INPUT)?;'
  - 'let $VALUE: serde_json::Value = serde_json::from_slice($INPUT)?;'
  - 'let $VALUE: Value = serde_json::from_str($INPUT)?;'
  - 'let $VALUE: Value = serde_json::from_slice($INPUT)?;'
scope: "tool:edit(*.rs), tool:write(*.rs)"
interruptMode: never
repeatMode: once
generated-by: numen-sync
---

Decode fields the program reasons about into validated structs or enums at ingress. Keep
`serde_json::Value` for opaque, open-schema or forwarded payloads. See skill://rust-guidelines.
