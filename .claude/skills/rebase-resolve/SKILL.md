---
name: rebase-resolve
description: Rebase the current or named jj branch or stack onto latest trunk and resolve conflicts. Use for "rebase-resolve", "update this branch", or a request to rebase onto latest main.
generated-by: numen-sync
---

# Rebase and resolve

The work is done when every commit on the branch is conflict-free, still does what it did before the
rebase, and builds against the new trunk. A clean rebase command proves none of that: jj records
conflicts inside commits and keeps going.

## 1. Rebase

Check `jj status` and the branch's bookmark targets before rebasing. For a named branch, use its
latest intended change if it has unbookmarked work above the bookmark; don't infer that unrelated
descendants are part of the stack.

```sh
rebase-trunk          # the branch under @ (Jacob's `jrbt`)
rebase-trunk <rev>    # a named branch: `jn <rev>`, then `jrbt`
```

It fetches all remotes so `trunk()` can follow either `origin` or `upstream`, then runs
`jj rebase -b @ -d 'trunk()'`. It stops before rebasing if jj would also rewrite another stack.
After rebasing it reports:

- **upstream**: the commits that landed since the old base.
- **conflicts**: conflicted commits oldest first, each newly conflicted file with the upstream
  commits that touched it.
- **changed on both sides**: files without a conflict that both upstream and the branch changed.
- **bookmarks**: where each bookmark on the branch now points.

## 2. Understand upstream before touching a conflict

For each conflicted file, read the upstream commits the report lists for it (`jj show <commit>`)
until you can state what each side meant to do. A resolution keeps both intents; picking one side
wholesale is right only when the other side's change is already subsumed.

## 3. Resolve oldest first

Save the rebased working copy's change ID as `<tip>` so moving `@` doesn't narrow the query to the
commit being repaired. Resolve the oldest conflicted commit first: fixing a parent often clears
its descendants.

```sh
jj new <conflicted-change>
# edit the conflict markers, then:
jj diff
jj squash
jj log --reversed -r 'conflicts() & (trunk()..<tip>)'
```

Requery after each squash. If the loop left a temporary working copy, return to the saved change
with `jj edit <tip>`; if the tip itself was squashed away, use `jj new <head-bookmark>`.

## 4. Sweep the silent breaks

Every file under **changed on both sides**, and every upstream commit that renamed, moved or
changed the signature of something the branch uses, is a candidate for a break with no conflict
marker. Grep the branch's diff (`jj diff -r 'trunk()..@'`) for the old names and fix each use in the
commit that introduced it, using `jj absorb` or `jj squash --into`.

## 5. Verify

- Run lint, typecheck and the tests covering the branch's changes. A failure that also fails on
  trunk is pre-existing: report it, don't fix it.
- Check the **bookmarks** section again (`jj log -r 'trunk()..@ & bookmarks()'`). jj moves local
  bookmarks with their rewritten commits. Verify that each is still on the same logical commit.
- Push only when the request said to (the jj-pr-flow skill's **Pushing**). A stack pushes each
  bookmark: `jj git push --remote origin -b <a> -b <b>`.

Undo a bad rebase with `jj op revert <rebase-operation>` from `jj op log`. This leaves subsequent
operations in place.
