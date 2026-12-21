# Typed errors

Use `Result<T, E>` whenever an operation can fail, even when the cause seems obvious. Reserve
`Option<T>` for a successful absence, such as a missing optional lookup. If a lookup can also fail,
use `Result<Option<T>, E>`. A parser rejecting invalid input or arithmetic rejecting overflow
returns `Result`; do not erase those failures with `.ok()` or discard a `Result` with `let _ =`.
This overrides Google's Option-for-simple-failure advice. Operational CLI failures also use
`Result`; invariant failures follow the [panic policy](#panic-policy). Existing standard-library
APIs retain their signatures; translate their `None` into the domain error when it represents
failure in your API.

Use `Path::try_exists` when checking existence can fail. Map only expected absence to `None` or
`false` and propagate other I/O errors.

At wire or storage ingress, distinguish missing, null, malformed, unsupported and failed when
callers handle them differently. `Option` deserialization often merges missing and null; use a
wire model that preserves presence when the distinction matters. Do not turn malformed provider
data into a false capability or corrupt stored data into a missing record. Caller input errors and
durable corruption can use the same parser and even the same redacted response but require
different recovery. Retain the distinction before converting to the outward representation.

## Panic policy

Production code does not panic. Where the type does not prove an invariant, use `get`, `checked_*`
or `try_from` and return a typed error naming the violated invariant, even for a state believed
unreachable. Do not write `unwrap`, `expect`, `panic!`, `unreachable!`, `todo!`, `unimplemented!`,
or indexing and slicing that can panic in non-test code. Defaults and sentinels are not substitutes
for an invariant error.

The only production exception is an expression inside a signature that cannot carry an error, such
as a trait method the crate does not own. Put one
`#[expect(clippy::expect_used, reason = "<the invariant and why it holds>")]` on that expression.

Test code returns `Result`; where a panic-family lint must be excepted in test code, use one
reasoned `#[expect(..., reason = "...")]` on the narrowest test item (module or function).

Keep the repository's panic-family gates in force across all targets. Numen's
`[workspace.lints.clippy]` in `Cargo.toml` defines its enabled lints; the policy above applies
independently of lint coverage.

## Error boundaries

Reuse a standard or established typed error when its categories, context and source meet the
caller's contract. Use a `thiserror` enum for new cases callers must distinguish or a struct for a
single distinct failure. Put a shared module or crate error in `error.rs` when it fits the project
layout; leave a small private error with the operation that owns it.

- For new `thiserror` types, derive `Debug` and `thiserror::Error`. Derive `Clone`, `Copy`,
  `PartialEq` and `Eq` only where the contract supports them without losing sources or context.
- Name variants for the failed operation or domain condition. Use named fields for useful context
  such as a path, identifier or current state. Distinguish rejection, a possibly committed effect
  and an acknowledged commit even if reading its result failed. Retrying, reconciling by identity
  and reporting a committed outcome are different actions. Keep cancellation or partial completion
  distinct where they likewise change recovery.
- Put human diagnostics in `#[error("...")]`; callers branch on variants and fields, never message
  text. Start fragment diagnostics lowercase and omit a final period; preserve proper names, quoted
  input and established public messages. Preserve typed outcomes for known subsystem failures;
  string catch-alls and `Box<dyn Error>` cannot replace recovery distinctions, including in private
  helpers. Retain outer reporting and deliberate redaction exceptions below.
- Preserve a cause using a `source` field or `#[source]`. Use `From` or `#[from]` with `?` for an
  unambiguous, context-free conversion. `#[from]` also exposes the wrapped error as a source.
  When the operation or call site supplies context the conversion cannot know, construct the
  contextual variant with `map_err`.
- Keep wrapper `Display` to its own operation and context when `source()` exposes the cause.
  Printing the cause there and again in a rendered source chain duplicates diagnostics; let one
  reporting boundary render the chain.
- Use `#[error(transparent)]` with `#[from]` to compose a lower-level domain error unchanged when
  its meaning and diagnostic are already right at this boundary. Do not wrap every dependency
  mechanically or add a redundant message at every layer.
- A local `type Result<T, E = Error> = std::result::Result<T, E>` is useful when the module
  repeatedly returns the same error. Follow existing visibility and re-export conventions; an
  exported domain alias such as `WalletError` can disambiguate `Error` at callers.

This policy overrides Microsoft's canonical-public-error-struct preference
(`M-ERRORS-CANONICAL-STRUCTS`) and qualifies `M-FROM-ERROR`: automatic conversion must preserve
operation context. Reserve `anyhow` or another erased report for the binary boundary that renders
the error and exits (`main` or its reporting function). Propagate existing typed errors below it
until a boundary needs to add context or a recovery distinction. Preserve established public
contracts unless the task includes migrating them.

## Shape

```rust
use std::num::{NonZeroU16, ParseIntError};
use std::path::{Path, PathBuf};

#[derive(Debug, thiserror::Error)]
enum Error {
    #[error("invalid worker count in {path}", path = path.display())]
    WorkerCount {
        path: PathBuf,
        source: ParseIntError,
    },
}

fn parse_worker_count(raw: &str, path: &Path) -> Result<NonZeroU16, Error> {
    raw.parse().map_err(|source| Error::WorkerCount {
        path: path.to_owned(),
        source,
    })
}
```

`WorkerCount` needs the path at the call site, so use `map_err`.

## Diagnostics are an output boundary

Preserving a source is the default, not permission to expose secrets. Review `Display`, `Debug` and
the entire `Error::source()` chain. A database driver or config parser may retain credentials, row
values or input text. At a redaction boundary, retain the underlying error privately for
classification where needed, provide safe diagnostics, and omit it from the public source chain.
`#[from]`, `#[source]`, a field named `source`, transparent forwarding and derived `Debug` can each
expose it. Use an explicit conversion and custom `Debug` when required; test all diagnostic surfaces
for the sensitive value.

Emit a failure at the boundary that owns reporting or recovery rather than logging the same
propagated error at every layer. Use structured operation/outcome fields and bounded, safe context.
Expected absence, rejection and retry state are not automatically warnings; retain diagnostics for
actionable failures and do not silently discard an error to reduce noise. Verify event
count/severity as well as redaction when changing observability. A sanitized erased cause can be
justified at a dependency boundary, but callers that need recovery distinctions must retain a typed
outcome.

Test meaningful variants and context at failure boundaries, conversion/source preservation where
promised, and recovery distinctions. Do not make a text snapshot the only evidence of error
semantics.

## Local examples

In the Numen repository, these files show the pattern; elsewhere, find the nearest equivalent
boundary in the current workspace:

- `crates/numen-config/src/duration.rs`: copy `DurationError`'s exhaustive refusal variants and
  structured unit context, keeping successful absence separate from invalid present input.
- `crates/numen-model-adapter/src/error.rs`: `CodecError` keeps the category and location without
  retaining input-bearing parser errors in `Display`, `Debug` or `source()`.
