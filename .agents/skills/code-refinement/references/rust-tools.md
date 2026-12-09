# Rust tools (optional strict route)

Choose verification before editing. The repository's native checks are the default. These Cargo-only
helpers are an optional, stricter route for a Rust workspace; they don't replace the native workflow
for other languages. `numen refine` owns cross-language debt discovery and tracking; this gate owns
verification evidence, with Rust candidates and dependency lanes as supplements. Refine's native
rustdoc scan follows project flag precedence as described in
[native scan configuration](native-scans.md); its result does not establish this strict gate passed.
Once selected, don't switch routes, omit `--baseline`, or replace the baseline after a gate failure
to get a green result.

The gate tracks each test by suite and name rather than by count. With `--baseline` it lists every
retired and added test, goes red when a test that failed in the baseline has disappeared, and goes
red when any test becomes newly ignored. Retirement is expected when a type makes a case
unrepresentable, but the gate cannot judge whether a retirement was justified: review each retired
test's obligation and the surviving witness, per code-golf's proof-and-tests policy, before
accepting the stage.

The tools are `numen` subcommands on PATH. Run from the Cargo workspace root, read each subcommand's
`--help` for flags, and honour the repository's lockfile, Cargo jobs, and memory constraints. Use a
unique report directory such as `/tmp/refinement-rust-<run-id>` and set `run_dir` to its absolute
path before running these commands.

## Baseline

```sh
run_dir=$(mktemp -d /tmp/refinement-rust-XXXXXX)
numen run -- numen gate --output "$run_dir/gate-0.json"
numen candidates --json > "$run_dir/candidates-0.json"
numen lanes --lanes 4 --gate-json "$run_dir/gate-0.json" --json > "$run_dir/lanes-0.json"
```

Save candidate and lane output: the candidate JSON is the line-count baseline for `--baseline`. Gate
writes JSON even when its checks are red, but an invocation or metadata error is a blocker, not a
usable baseline. Record diagnostic counts and test totals. If compilation prevents complete libtest
summaries, say totals are unavailable and use the first run with complete summaries as the
comparison baseline, never zero. Candidate hits are Rust-only heuristic review prompts, not proof of
defects or complete guideline coverage. Record active categories, test/generated exclusions, parse
failures and known blind spots. Review errors, type invariants, ownership, APIs, idioms, async
lifetime, structure, suppressions, docs, tests, manifests and dead/public code even when tools
report zero hits. Some push an invariant into the type system, some point at code that can be
deleted, and categories the repository's configured clippy lints already enforce are skipped and
named as covered. The lane plan's `stages` are dependency ordered. Only lanes within one stage may
run concurrently; dependency cycles stay in one lane, and `intra_crate: true` identifies potential
shared contracts, not an exclusive file claim. Keep inseparable changes together; serialize
conflicting edits in a shared working copy, but isolated cowork tasks can share a crate and
revalidate after integration.

## Candidate categories and idiom detectors

`numen candidates` reports `unwrap_expect`, `numeric_cast`, `bool_param`, `unreferenced_pub`,
`runtime_invariant` and `silent_fallback`. Trait, data-shape and abstraction leads come from the
`rust_idioms` phase of `numen refine scan`, whose six detectors reason across crates:

- `rust_trait_fit`: bespoke conversions without an occupied trait slot, string tables, inherent
  duplicates with matching trait signatures, custom traversals, derivable impls and generic free
  functions that fit a standard trait impl (`Display` for a formatter, `FromIterator` for a
  collection constructor), a method on a local type, or a direct call to an existing trait.
  Error-remap fixes recheck the live workspace for a unique `From` that builds the same variant
  and skip errors with an inherent `from`. The `#[from]` recipe requires an existing error source.
- `rust_data_shape`: getters, setters, builders and forwarding objects around plain data, and
  invariant types exposed through getters instead of `AsRef`/`Deref`/`From`/`into_parts`.
  Its `shared_lock` rule reports `Mutex` and `RwLock` fields and statics, including `Arc` wrappers,
  when it finds distinct mutating functions, a writer with evidence of overlapping acquisitions, or
  retained state that can move into its only serialized caller's loop. The last case does not claim
  contention. It follows nested projections, aliases through arguments and cloned handles, and
  owned guards.
  Bounded caller tracing looks for repeated spawns, a detached task and a later access in its
  launcher, multiple join or select branches reaching the same lock, driven future queues, and
  service handlers. Shared-reference guard reads are not writes. The rule skips publication-only
  locks, locks released and reacquired around asynchronous work in a single protocol, and slot pools
  with synchronous lease release in `Drop`.
  Give state one owner without losing the lock's guarantees. To keep an inherent lock, put
  `// lock: <reason>` immediately before its declaration. Findings include Port and Provider
  crates and skip test-only locks.
  `redundant_lock` names the guard that dominates every observed acquisition of a static lock
  (including test uses), or a private one-shot value taken on a single path from an entry point.
  Put state under the dominating owner or hand the resource to its single taker. Do not remove
  a lock that protects state across repeated calls.
- `rust_abstraction`: single-use traits, invented duplicates of std traits, forwarding wrappers,
  parallel types and thin wrapper crates; retiring a provider port stays the user's decision.
- `rust_edge_typing`: re-validation after parsing, string round trips, stringly IDs, infallible
  results, per-layer error remaps and one concept defined in several places.
  A same-name call is only a candidate, not a confirmed caller or evidence that code can be
  deleted. Credential names are not stringly IDs, and `From` classifiers keep their remaps.
- `rust_reinvention`: hand-built machinery that std or an available dependency already provides.
  `collect_then_check` only recommends short-circuiting at the first error if later items don't need
  to run for their side effects.
- `rust_test_value`: tests of impossible states, echo and wiring tests and incidental default pins;
  invariant proofs are kept, and method reads only count as accessors when they resolve to a plain
  field getter on the constructed type.

`workaround_comment` scans comments for workaround terms such as `work around` and `temporary fix`,
and nearby phrases such as “because ... have to” and “can't use ... so”.

A finding whose fix changes an interface carries its owner and callers; when a caller sits in
another file it plans as one `auto/interface-<item>` cluster. Fix it through the
[fix journal](refine-loop.md#fix-journal).
Dependency suggestions are checked per configured target: a crate counts as available only when
`cargo tree --locked -p <package> --target <target> -e normal,features,no-proc-macro` lists it, with
the needed features, for every target in `--lang-opt rust.targets=TARGET[,TARGET...]` (the host when
unset). Crates reachable only through proc-macros run at build time and never link into the package.
Discovery does not update `Cargo.lock`. A lockfile entry alone is not availability, and a failed
`cargo tree` reduces coverage instead of guessing.

## Ownership and verification

Give fix agents a concrete outcome, relevant source areas, diagnostics and applicable
`rust-guidelines` and `code-golf` excerpts. They read missing rules as needed, inspect affected
callers and fix causes rather than suppressing diagnostics. Follow the active repository/cowork
workspace mode: isolated task workspaces may edit shared contracts and make local VCS changes under
that workflow; source areas are not exclusive file reservations. In a shared working copy,
coordinate overlapping edits and verify only after the affected tree is stable. Coordinate
manifests, lockfiles, configuration and caller migrations as part of the same contract change.
Complete each dependency stage before the next. One verifier runs the complete gate against the
settled integrated candidate after the stage or wave:

```sh
numen run -- numen gate --baseline "$run_dir/gate-0.json" --output "$run_dir/gate-1.json"
numen candidates --baseline "$run_dir/candidates-0.json"
```

The gate runs all four steps despite an earlier failure: rustfmt check, clippy pedantic and nursery
warnings, rustdoc with warnings denied, and tests. Diagnostics, nonzero exit codes, failed or
missing test summaries, or skipped steps make it red. `--skip` is diagnostic only, never a passing
gate. With `--baseline`, the workspace/package scope and complete test summaries must match, no
baseline-failing test may disappear, and no test may become newly ignored; retired tests are listed
for review, not rejected. The candidate `--baseline` prints the scanned root's net production and
test line change; pass a lane path with a baseline taken from that same path for a lane's figure.
Explain material growth when it reflects a correctness, lifecycle or compatibility tradeoff. Don't
disable lints, add allow attributes, weaken assertions, ignore tests, delete a failing test, or
change lint/formatter policy just to pass. Group failures by source path, update task scope when
dependencies change, and converge with another fix stage and one verifier. If the gate cannot pass,
report the blocker honestly instead of changing verification routes. Independent review comes before
completion; commit only reviewed and verified logical changes, and don't push without authorization.
