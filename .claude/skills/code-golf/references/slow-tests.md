# Slow tests and fixture ownership

Measure before replacing tests or increasing parallelism. Separate compilation, backend startup,
migrations, polling, test-body work and teardown; compare equivalent workloads and build modes.
Share a fixture's lifecycle owner when it removes repeated setup, while preserving per-test
database/state isolation and meaningful integration coverage. Avoid replacing an external boundary
with a mock solely for speed or hiding failures behind longer timeouts. Synchronize on observed
state instead of fixed sleeps, use virtual time for owned timers when appropriate, and inspect
locks, queries and fixture cost before changing a slow-test budget. Diagnostic thresholds and
termination deadlines serve different purposes; keep their values repository-specific.

Readiness must identify the fixture this test started, not just an open port or another service's
healthy response. Use a bounded deadline that covers the underlying startup command and retries,
retry only classified recoverable causes such as a port collision, and retain useful failure
diagnostics. Cleanup must stop and reap the owned process/work on failure or cancellation, without
touching another test's or user's service. Test the failure path that could leak resources; a
timeout on its async waiter alone does not stop blocking work.

When extracting test helpers or moving ownership, verify the intended boundary still holds:
test-only dependencies must not become production/build access. Exercise enforcement with an allowed
case and a forbidden case under relevant configuration predicates. A smaller test module or a faster
happy-path run is not evidence that isolation or the architecture fence survived.
