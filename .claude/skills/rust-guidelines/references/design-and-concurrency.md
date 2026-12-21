# Design and concurrency

Use this policy when changing Rust ownership, API shape or execution. Preserve repository
architecture, public contracts, MSRV and supported targets. A cleanup should remove a concrete cost
for a real caller.

## Checked invariants and API shape

A fixed table can be checked once in `const` or `static` initialization or an explicit `const {}`
expression. A normal call to `const fn` can still run at runtime. Check const APIs against the
MSRV; only retire an operation's guard for the fact actually checked at compile time. For example,
checking fixed table entries does not prove a caller's runtime index is in range.

Name the guarantee of a newtype: distinct identifiers prevent mixing roles but do not validate a
raw value. Close every construction and mutation path before depending on a checked value:
literals and field visibility, constructors and builders, `Default`, `From`/`TryFrom`/`FromStr`,
Serde, storage mapping, FFI, setters and mutable access (including interior mutation). Private
fields do not make `#[derive(Deserialize)]` call `new`. Decode into a wire shape and convert
through the checked constructor, or use an equivalent validated Serde conversion. Check the
whole value before mutation.

Store an enum when callers need to inspect or persist a current state. Keep independent facts
independent and put variant-specific data on the variant that requires it. On an owned enum,
match cases explicitly so a new case requires a decision. Use `#[non_exhaustive]` only for an
explicit API-evolution requirement; handle foreign non-exhaustive and unknown wire values at
the adapter without silently treating them as known.

A consuming transition is useful when calling the next operation requires a proof the caller
actually holds, such as ownership of an unfinished draft. First check whether an ordinary linear
function with a local guard suffices. Account for clones, alternate entry points and persisted
state. A moved value cannot prove that a session is still current or a remote operation committed;
after an uncertain effect the caller may need reconciliation, not a reusable draft.

## Model the operation, not the plumbing

- Give a workflow one owner for its state, effects and lifecycle. Pass stable configuration or
  snapshots to consumers instead of handing every layer the mutable driver. Prefer a named operation
  on the resource owner to a facade that relays its low-level steps. Keep real trust, transaction,
  protocol and supported replacement seams even with one implementation.
- Split modules or crates for a coherent owner, dependency/isolation boundary, supported release
  surface or measured build benefit, not a file-length target. Keep atomic operations together and
  remove obsolete forwarding layers after the move.
- Fit the trait to the contract: `From` for an infallible, meaning-preserving conversion,
  `TryFrom` for a fallible one, `FromStr` for parsing, `AsRef` for a cheap reference conversion,
  `Iterator`/`IntoIterator` for iteration, `Display` for human output. Derive where the generated
  semantics are right, including equality fields, clone behavior and `Debug` redaction. Inherent
  methods fit a concrete type's own operations. One current implementation can still sit behind
  a supported replacement or small effect seam.
- Make invalid API choices unavailable when practical. Named read and locked-read operations can be
  clearer than a lock-mode parameter whose other variants have no supported caller. Share the common
  decoding without hiding lock strength, acquisition order or transaction ownership. Such a
  simplification can add lines while removing states and decisions.
- Reuse the owning parser or existing library facility for argv, paths, config, headers and other
  shared formats. Compare error precedence, wire format, feature cost and supported platforms.
  In crates that depend on `numen-gomath`, call it and keep the specified operand order instead
  of reassociating, using `mul_add` or substituting libm.
- For durable replacement, validate the whole candidate before publishing. Use the owning
  atomic replacement operation; where durability requires it, write to a temporary file, sync,
  rename and account for directory sync.

## Keep synchronous work synchronous

A calculation, parse or local state transition that never suspends normally stays a regular
function, even when called by an async service. Let an outer adapter own scheduling and I/O. An
`async` wrapper with no suspension does not make blocking work nonblocking, and a task immediately
awaited may add lifecycle machinery without useful overlap. Preserve a supported async
trait/protocol contract when it requires that shape.

Do not turn this into a synchronous-I/O mandate inside an executor. Blocking filesystem, database,
subprocess or CPU work must not stall a cooperative runtime worker. Use the repository's bounded
blocking bridge, dedicated worker or CPU pool when needed, and keep the inner operation synchronous.
Check whether the apparent blocking operation is actually trivial before adding a new scheduling
layer. Avoid nesting runtimes or introducing a sync-over-async bridge merely to keep a synchronous
signature.

## Choose execution from the workload

Use the least machinery that meets the measured workload and dependencies. Existing runtime
compatibility is a real constraint; a cleanup is not permission for a runtime migration.

- Sequential synchronous code fits a small ordered workflow without useful overlap.
- `std::thread::scope` fits a bounded set of blocking or CPU tasks that can borrow data and finish
  before the scope exits. Joining provides a lifetime boundary, not a timeout or cancellation
  mechanism; blocking operations still need their own bounds. A long-lived dedicated worker needs an
  explicit owner, shutdown signal and join policy.
- Rayon fits independent CPU/data-parallel work large enough to amortize scheduling. Bound the pool,
  preserve required ordering and failure semantics, and avoid making blocking I/O occupy the CPU
  pool. Do not create a pool per request or nest parallelism without accounting for the host's total
  budget.
- A lightweight executor such as smol can fit a modest async application whose I/O dependencies
  support it. Account for its reactor, blocking pool, task ownership and shutdown just as with a
  larger runtime. A smaller dependency list is not measured lower cost.
- Tokio fits an existing Tokio-based ecosystem or many concurrent I/O operations needing its timers,
  sockets and task facilities. Its presence does not make CPU-bound or blocking code async. Use
  bounded admission, queues and blocking work; don't introduce another runtime merely to avoid the
  one the dependencies already require.

Measure the relevant dimensions before claiming an improvement: representative concurrency and input
sizes, latency/throughput, allocations, peak memory and thread count, plus build/dependency cost
when that motivates the change. Separate fixture startup and compilation from execution. Do not
infer a performance gain from fewer `async`, `Box` or source lines.

## Scope the actual work, not just the waiter

Use `Rc` for real shared ownership confined to one thread, `Arc` when owners cross threads.
Neither implies shared mutation. A lock must protect an identified shared invariant, with clear
acquisition order and scope; avoid holding a guard across I/O or `.await` unless that scope is
required by the synchronization contract. Prefer scope guards for infallible cleanup and keep
fallible commit, flush and async shutdown explicit.

Name the cancellation/shutdown contract: what stops admission, what signals cancellation, what
drains or is abandoned, who observes panics/errors, and when resources are released. Dropping a
future or handle does not universally stop a task; APIs differ. In particular, cancelling an await
or timing out `spawn_blocking` does not stop work that has started. Capacity permits and resource
guards must remain owned by the underlying work until it actually finishes. Bound cooperative
operations or supervise and reap child processes where their contract permits it; a timeout around
the waiter alone is not a resource bound.

In Tokio, use an owned `JoinSet`, retained awaited handles, or a `TaskTracker` with separate outcome
collection. Carry one `Instant` deadline through relevant awaits, including shutdown; timeouts
cannot preempt non-yielding work. Check a cancellation token inside `spawn_blocking` loops.

These design guidelines do not replace the pinned dependency's API documentation, especially for
cancellation and unsafe contracts.

Bound reads before allocation or parsing. For a byte limit, read at most limit plus one to
distinguish overflow from valid input up to the limit; validate length prefixes before allocating.
For bounded background passes, test eventual progress across ticks, including stale cursors,
failed items and cancellation. A per-pass limit is not enough if each pass restarts at the same
poisoned item.

## Treat allocation, pinning and erasure separately

`Box<T>` supplies indirection/ownership, `Pin<P>` constrains movement of the pointee, and
`dyn Trait` erases its concrete type. None implies the others. Prefer a concrete type, enum, native
async function or `impl Future` when it expresses the supported contract without needless allocation
or erasure. Don't add `Pin<Box<dyn Future>>` by habit or change an API only to remove its spelling.

Keep boxing for recursive/large representations, measured future-stack size or necessary owned
indirection. Keep pinning when the future or API requires a stable address; safe stack pinning may
suffice when the lifetime fits. Keep erasure for genuine runtime heterogeneity, higher-ranked
callback constraints, stable boundaries or deliberate dependency decoupling. Check object safety,
lifetimes, `Send` bounds and public compatibility before replacing a boxed async trait seam. Use
safe projection when pinning is needed, not ad-hoc unsafe code to save an allocation. Typed errors
and justified erased reporting follow [typed errors](typed-errors.md).
