---
name: coverage-target
description: Drive test coverage to a stated numeric target (e.g. "get coverage to 95%", "push this to 100%", "improve coverage"). The target is a hard completion criterion. The task is not done until the number is reached with meaningful tests.
generated-by: numen-sync
---

# Coverage Target

A stated target ("95%", "100%") is a hard requirement. Do not stop, declare partial success, or ask
whether the current number is acceptable. Iterate until reached or genuinely impossible (and if
impossible, prove why with the specific uncoverable lines).

## Loop

1. Run coverage with the repo's script (`bun test --coverage` / `test:ci`,
   `go test -coverprofile=...`, `flutter test --coverage`). Record the baseline number.
2. Rank files by uncovered lines (most uncovered first). Read the uncovered branches, cover behavior
   not lines.
3. Write real tests: assert outputs, side effects and error paths, including failure branches
   (thrown errors, invalid input, empty results).
4. Measure coverage after each coherent batch and use the result to select the next gaps.

## Techniques

- Exercise public behavior through existing seams. Prefer splitting a monolith along distinct
  responsibilities when the split is in scope.
- Keep meaningful defensive paths, remove proven dead code when in scope, and report branches that
  supported inputs can't exercise.
- Test factories/builders for repetitive setup; look at how sibling apps in the monorepo structure
  their tests and match it.

## Forbidden

- Assertion-free tests, snapshot-everything tests, or tests that merely execute code without
  checking behavior
- Deleting/excluding files from coverage config to raise the percentage
- Lowering the configured threshold
- Declaring done below target ("that's only a 4% increase" is a known failure mode, keep going)

## Report

Final message must state: baseline %, final %, target %, tests added, and any lines that are
provably uncoverable (with justification).
