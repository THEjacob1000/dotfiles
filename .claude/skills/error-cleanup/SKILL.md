---
name: error-cleanup
description: Systematically fix type errors, lint errors, and failing tests. Use when the user says "fix the type errors", "fix the lint errors", "tests are failing", "clean up the errors", "make the build green", or after your own edits introduced errors. Enforces root-cause fixes, never suppressions.
generated-by: numen-sync
---

# Error Cleanup

Goal: a genuinely green gate, not a silenced one.

## 1. Inventory first

Start with the reported diagnostics. If the failing scope is unknown, use the smallest relevant
repository check and widen it if the evidence crosses boundaries. Take the full baseline for an
explicitly full-gate cleanup.

## 2. Group by root cause

Cluster errors by cause, not by file. Fix causes in dependency order (shared packages → apps).

## 3. Forbidden "fixes"

Never, under any circumstances:

- `// @ts-ignore`, `// @ts-expect-error`, `biome-ignore`/eslint-disable comments, or editing lint
  config to drop a rule
- Casting through `any` / `as any` / `as unknown as` to silence the checker
- Commenting out assertions, `.skip`-ing tests, deleting tests, or loosening expectations to make
  them pass
- Widening a type to `unknown`/`any` when a precise type is derivable

If a check conflicts with the supported contract, show the mismatch. Change a check only when the
task itself changed the supported contract, never to make failing code pass; otherwise fix the code
and report the conflict.

## 4. Known gotchas (from this user's history)

- `TS2307: Cannot find module 'bun:test' or its corresponding type declarations` → the tsconfig is
  missing bun types. Copy the setup from a working sibling app in the monorepo
  (`"types": ["bun-types"]` or a `bun-env.d.ts` reference). Don't hand-roll declarations.
- Monorepo type errors often mean a dependent package needs rebuilding first, so check for a
  `build`/`generate` step in the failing package's dependencies.
- For `X is not a function`, identify the receiver and compare any test double with the real
  contract before changing it.

## 5. Verify and report

Run the repository checks affected by the fix, including the full gate when requested or required by
policy. Report observed results and enough detail to act on any remaining failure.
