---
name: jj-pr-flow
description: Commit, branch, prepare or review changes in a jj (Jujutsu) repo, open PRs, or publish a named OMP push batch. Read before any `gh pr create` or `gh pr edit`. Covers jj diff review, PR templates and ticket prefixes, and push/PR approval boundaries.
generated-by: numen-sync
---

# jj Commit / Branch / PR Flow

Detect: `.jj/` exists means a jj repo (never use mutating git commands). No `.jj/` means a plain git repo, use git normally.

## Committing
1. Finish file-changing tasks with a local commit and a new working-copy change, without waiting for a separate commit request. Respect an explicit request not to commit; don't create an empty commit.
2. Inspect `jj st` and the task's diff. Run applicable lint, typecheck and tests and fix failures introduced by the task. Disclose known pre-existing failures and unrelated findings, but don't treat them as a reason to leave completed, verified work uncommitted locally or claim the whole gate passed.
3. Load `write-as-jacob`, then use `jj commit -m "<type>: <summary>" <owned-paths...>` to commit the task and open the next working-copy change. This is the scoped equivalent of `jj describe` followed by `jj new`. One `-m`, subject line only, naming the actual change. Never sweep unrelated changes into the commit; if a file has mixed ownership, separate the task's hunks first. Unrelated work may remain in the new working copy.
4. Do not create or move bookmarks without authorization. An authorized `cowork` task includes checked landing on the repository's configured target, not a remote write. Otherwise obtain an explicit request. For new bookmarks, use `feat/`, `fix/`, `chore/`, or `refactor/` prefixes with a short kebab-case description, never a Jira ticket id (`fix/geocode-null-response`, not `fix/LOKE-1234-geocode`). Tickets go in the PR title and body only. Local completion never authorizes a push, PR or merge.

## Reviewing a branch / PR locally
- Branch changes: `jj diff -r '<base>..<head>'`. Use `jj diff --from <base> --to <head>` for snapshot comparisons only. Per-commit: `jj diff -r <change-id>`.
- When asked to "save the review": write findings to `review.md` in the repo root, ordered most-severe-first, each with file:line and a concrete failure scenario.

## Pushing
- One-off: require the user's explicit request in the current turn. Run `jj git push --remote <remote> --bookmark <name>` in a jj repo. In OMP use direct Bash in the interactive parent and let the user confirm the call.
- Batch: for “fix these three PRs and push each when ready,” the interactive OMP parent calls `request_push_batch` with 2 to 8 unique rows (`task`, `workspace`, `remote`, `bookmark`). Use absolute canonical JJ workspace roots and a configured remote with one push URL: `https://HOST/PATH`, `ssh://[USER@]HOST[:PORT]/PATH`, or `[USER@]HOST:PATH`. HTTPS does not follow redirects; embedded HTTP credentials, query strings, fragments, local paths and remote helpers are not supported. The TUI shows one target per page; only the final **Approve all N pushes** grants approval.
- After a task passes its checks, call `push_batch_entry` for that row. Native JJ can only create or fast-forward the branch matching the pinned bookmark, with an exact remote lease. The tool rechecks the workspace, repository and push URL before dispatch; out-of-band config edits can still race that check. Each push attempt spends the entry, even on failure. Rewrites, deletions and unsupported or changed configurations need separately authorized one-off confirmation; retries and new tasks need fresh approval. Batch approval grants no Bash push.
- Call `close_push_batch` if work finishes with unused entries or the user withdraws permission in chat. The user can also drop unused entries directly with `/revoke-push-batch`. Authorization never passes to a worker, another session or another batch, and does not cover PR creation, edits or merging.

## Creating a PR (ONLY when the user asked for a PR in the current turn)
Preparing a PR means drafting locally. Opening one authorizes PR creation, not a push. Treat a draft PR on GitHub as a remote write too.
1. Identify the intended head and bookmark. Use a read-only lookup to check whether the remote bookmark already points at that head.
2. If the remote head is current, skip the push. If it is missing or stale, ask before pushing unless the push is separately authorized under **Pushing**. If authorized, set the local bookmark if needed and follow that workflow.
3. Run `pr-prep`. It resolves repo, org, bookmark, ticket ids, the correct
   template, any existing PR, and writes a body draft with the ticket placeholder
   already filled. Don't rediscover any of that by hand, and don't write a body
   from scratch when it hands you a template: `pr-template-check` blocks the
   `gh pr create` if sections are missing. Draft PRs are not exempt.
4. Write the prose into the draft. Voice: the **write-as-jacob** skill. Never
   `--fill`, commit messages are source material, not a publishable description.
5. `gh pr create --head <bookmark> --title "<title_prefix> <summary>" --body-file <draft>`.
6. Report the PR URL.

### Templates and titles
- `template_source: repo` means the repo's own template always wins.
- `template_source: loke-default` means a LOKE org repo with no local template, so the
  shared LOKE template is used automatically. This is expected; don't ask about it.
- Title is `[LOKE-1234] <plain summary>`: the `title_prefix` from pr-prep, then the
  summary. No conventional-commit prefix. Space-separated if there are genuinely
  several tickets. Never invent a second one.
- No ticket found by pr-prep: use the ticket id from the request if one was given.
  Otherwise leave the `[LOKE-XXXX]` placeholder in the body and omit the prefix
  from the title.
- **Leave `<!-- -->` blocks commented out** unless you have real content for them.
  If there are no related PRs, or the rollback is just a code revert, the block
  stays commented. Uncommenting one to write "None" or "N/A" is wrong.
- Tick only checklist items that are actually true. Don't tick "provided clear
  evidence" when there's no evidence in the body. Leave it and say so.

## Gotchas
- `jj git fetch` then rebase. Never operations that auto-push.
- Conflicted working copy: `jj st` shows conflicts; resolve in-file, don't `jj abandon` user work.
- To inspect a remote PR without pushing anything: `gh pr diff <n>` / `gh pr view <n>` are fine (read-only).
