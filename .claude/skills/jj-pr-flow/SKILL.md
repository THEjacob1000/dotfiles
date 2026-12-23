---
name: jj-pr-flow
description: Commit, branch, push, prepare or review changes in a jj (Jujutsu) repo, or open one PR or a stack of PRs. Read before any push, `gh pr create`, `gh pr edit` or `gh stack`. Covers jj diff review, linking stacked PRs with `gh stack link`, PR templates and ticket prefixes, and push/PR authorization.
generated-by: numen-sync
---

# jj Commit / Branch / PR Flow

Detect: `.jj/` exists means a jj repo (never use mutating git commands). No `.jj/` means a plain git
repo, use git normally.

## Committing

1. Finish file-changing tasks with a local commit and a new working-copy change, without waiting for
   a separate commit request. Respect an explicit request not to commit; don't create an empty
   commit.
2. Inspect `jj st` and the task's diff. Run applicable lint, typecheck and tests and fix failures
   introduced by the task. Disclose known pre-existing failures and unrelated findings, but don't
   treat them as a reason to leave completed, verified work uncommitted locally or claim the whole
   gate passed.
3. Load `write-as-jacob`, then use `jj commit -m "<type>: <summary>" <owned-paths...>` to commit the
   task and open the next working-copy change. This is the scoped equivalent of `jj describe`
   followed by `jj new`. One `-m`, subject line only, naming the actual change. Never sweep
   unrelated changes into the commit; if a file has mixed ownership, separate the task's hunks
   first. Unrelated work may remain in the new working copy.
4. Do not create or move bookmarks without authorization. An authorized `cowork` task includes
   checked landing on the repository's configured target, not a remote write. Otherwise obtain an
   explicit request. For new bookmarks, use `feat/`, `fix/`, `chore/`, or `refactor/` prefixes with
   a short kebab-case description, never a Jira ticket id (`fix/geocode-null-response`, not
   `fix/LOKE-1234-geocode`). Tickets go in the PR title and body only. Local completion is not an
   ask to push, open a PR or merge.

## Reviewing a branch / PR locally

- Branch changes: `jj diff -r '<base>..<head>'`. Use `jj diff --from <base> --to <head>` for
  snapshot comparisons only. Per-commit: `jj diff -r <change-id>`.
- When asked to "save the review": write findings to `review.md` in the repo root, ordered
  most-severe-first, each with file:line and a concrete failure scenario.

## Pushing

- Jacob's ask authorizes the push. A one-off "push it" covers the work it was given for; a standing
  grant ("push each PR once it's green", "you can push until X is done") covers matching pushes
  until that task is done or he takes it back. Push without asking him to confirm.
- Push an existing bookmark with `jj git push --remote origin --bookmark <name>`; to open a PR, use
  `pr-open` under **Creating a PR**, which bookmarks and pushes for you. In OMP, push from the
  interactive parent with a direct Bash call. Subagents hand the ready bookmark back instead.
- After rewriting a commit in a stack, push every bookmark from it to the top in one command:
  `jj git push --remote origin -b <a> -b <b>`. The PRs stay linked.
- A push request covers pushing only, not creating, editing or merging a PR.

## Creating a PR (when Jacob asked for one)

Preparing a PR means drafting locally. Opening one includes pushing its head branch. Treat a draft
PR on GitHub as a remote write too.

1. Identify the head revision and the bookmark name. Reuse the branch's existing bookmark; otherwise
   name a new one under **Committing** rule 4.
2. Run `pr-prep`. For a head other than `@`, run `PR_HEAD_REVISION=<rev> pr-prep`.
   It resolves the repo, ticket ids and template, and writes a draft with the ticket placeholder
   filled. Don't write a body from scratch when it hands you a template: `pr-template-check`
   refuses a body with missing sections. Draft PRs are not exempt.
3. Write the prose into the draft. Voice: the **write-as-jacob** skill. Never
   `--fill`, commit messages are source material, not a publishable description.
4. From the interactive parent, run
   `pr-open <bookmark> --title "<title_prefix> <summary>" --body-file <draft> [-r <rev>] [--draft]`.
   Omit `-r` to publish the current change. After `jj commit`, pass `-r @-` to publish the commit
   below the fresh working copy. The tool checks the title and body, creates the bookmark if needed,
   pushes to `origin`, and opens the PR using that head. It will not move an existing bookmark. If a
   PR is already open, it pushes and reports the URL without editing the PR. In a plain Git repo,
   push the head then use `gh pr create --head <branch> --title … --body-file <draft>`.
5. Report the PR URL. When this PR sits on another open PR, finish with **Stacked PRs**.

### Stacked PRs

Two or more dependent PRs are a stack only once GitHub has them linked. Chained base branches alone
don't give reviewers the stack view or let the stack merge together.

1. Open each PR from the bottom up with steps 1 to 4, passing the bookmark below it as `--base`.
   Leave `--base` off the bottom PR when it targets trunk.
2. Link them, with every PR URL in order from bottom to top:
   `gh stack link <url-1> <url-2> <url-3>`. If the bottom PR doesn't target the default branch, add
   `--base <branch>`. An ask to open the stack covers this step.
3. It's done when the command reports the stack created or already up to date and
   `gh api 'repos/<owner>/<repo>/stacks?pull_request=<n>' --jq '.[].pull_requests[].number'` lists
   every PR in order. Report the stack number with the URLs.

To add a PR to the top later, open it, then run `gh stack link <stack-number> <url>`.

Pass URLs, not bookmark names. URLs keep `link` to GitHub API calls. For a name it runs `git push`
itself and opens any missing PR as a draft with generated text, which skips the template and voice
checks. In a jj repo `link` is the only `gh stack` command for building or updating a stack: `init`,
`add`, `submit`, `push`, `sync` and `rebase` move git branches underneath jj. Rebase with jj, then
push as above. `gh stack merge` needs its own ask, like any merge.

If `link` says stacked PRs aren't available for the repo, leave the chained PRs open and report it.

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
- To inspect a remote PR without pushing anything: `gh pr diff <n>` / `gh pr view <n>` are fine
  (read-only).
