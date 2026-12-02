# Reduction workflow

Choose audit, focused execution, or whole-repository sweep from the request. An audit never edits; execution does not treat its audit as fresh proof. Apply the target repository's instructions and architecture gates before this workflow. Work without ripwire or agents when unavailable.

## 1. Establish the boundary

Read the requested scope, repository instructions, build topology, language/toolchain versions, and any design constraints on public interfaces, trust boundaries, compatibility, deployment, and performance. Check the working tree before edits. Existing changes belong to the user: record them, work around them, and don't reset or claim them. For a focused edit, identify the target and its immediate consumers and boundaries. For a sweep, enumerate every workspace/package/module in the stated scope, including binaries, libraries, build variants, generators, tests, and integration surfaces. A directory count alone is not an inventory. Exclusions require a stated reason; work not examined is *uninspected*, not clean.

Capture a baseline appropriate to the project: relevant builds and tests, existing failures, source and test inventory, dependency graph, diagnostics, public surface, and any measured performance or bundle-size constraint. Save actual command, environment, configuration, and result where comparison matters; unavailable counts stay unavailable, not zero. Don't use a pre-existing red gate as an excuse to drop a failing test or silently narrow the task. An invocation failure is not a passing baseline. In a large sweep, a fast scoped baseline can precede work, but the final gate must cover the full stated scope; note any initial check that could not run.

## 2. Inventory and rank candidates

Search by responsibility and behavior, not just by suspicious syntax. Inspect owners of similar policy, callers, interfaces and implementors, data flow, schemas, config, adapters, test fixtures, package manifests, and actual entry points. Use native repo search and LSP find-references/implementations where available. Include public exports, indirect calls, generated registration, reflection, plugins, FFI, dynamic imports, serialized forms, build tags/conditional compilation, and downstream consumers in the reachability question. Searches and call graphs have blind spots. Ripwire, if installed, can rank or orient candidates and callers; its deadness estimate is a lead, never deletion proof.

Record each candidate's location, responsibility, proposed transformation, expected payoff, contract at risk, evidence needed, dependencies, and disposition. Prefer eliminating duplicated policy, unused state or work, needless indirection, redundant data representations, and dependencies whose responsibility can disappear. The [reduction catalog](reductions.md) supplies counterexamples and proof prompts. Rank by maintenance burden and confidence, not raw lines: an easy one-line cleanup should not displace a central duplicated state machine if the latter is in scope. A candidate is **accepted** only after its contract and check are identified; **rejected** when preserving it is the right decision; **blocked** when a real prerequisite prevents resolution; **uninspected** when the stated scope has not been examined. Revisit dispositions when integration reveals new evidence.

For an audit, stop here after evaluating candidates and their likely blast radius. Give a ranked set of concrete decisions, proof obligations, and the accepted/rejected/blocked/uninspected inventory. Do not claim a prospective reduction has already been proved, and do not mutate code to make the audit look productive.

## 3. Plan execution by dependencies

Draw edges for producers before consumers: shared types, exported APIs and schemas before dependent libraries, adapters and application wiring. Keep a coupled contract change in one coherent task. For concurrent task workspaces, use `cowork` as the authority for outcome selection, revalidation, local-main publication and cleanup. Finish caller, test and documentation cutovers before completing that workflow; do not duplicate its mechanics here. Small focused changes need no extra orchestration.

## 4. Reduce and prove locally

For each accepted candidate, establish its observable obligation and compare the old and proposed behavior. Keep architectural seams that enforce a genuine invariant, limit the trusted computing base, or support specified swappability.

Edit one coherent contract at a time, updating its tests, documentation, and generated/build configuration as needed. For evidence and test retirement, use [proof and tests](proof-and-tests.md). Source deletion, type checking, test passage, and static reachability are different kinds of evidence.

At a stage boundary, integrate the lanes, inspect the combined diff and public contracts, then run the affected build variants and focused tests after shared files are stable. If the contract cannot be preserved within the requested scope, reject the proposal or report a blocker rather than ship a partial cutover. Update the inventory, including newly discovered candidates and affected packages.

## 5. Close the sweep

When all lanes are integrated, exercise the actual affected entry points and run the repository's final verification gate over the stated scope and relevant configurations. Run it again after any fixes needed to clear regressions, not once per independent lane. Compare against the recorded baseline: diagnostic changes, retained and retired test obligations, dependency removals, modified public APIs, build outputs, and measured costs when claims depend on them. Resolve unexpected regressions, or identify exactly which remain and why. A green check proves only what that check covers; external consumers, runtime-loaded code, and deployments may need distinct evidence. Don't report a numerical improvement from estimates or a count whose baseline was unavailable.

Report concise before/after evidence, actual reductions, retained abstractions and reasons, migrated callers, retired tests with their obligations, and any residual risks. For a sweep, close every inventoried area as accepted, rejected, blocked, or uninspected; give a count and names or paths for blocked and uninspected areas so breadth is auditable. Incomplete scope remains incomplete even if the edited subset passes. For a focused edit, a compact account is enough; don't create a permanent ledger or report file unless the project requires one. Remove temporary experiment artifacts after their evidence has been captured, without deleting user-owned work.
