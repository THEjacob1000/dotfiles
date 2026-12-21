---
name: pr-review-inline
description: Use for strict GitHub PR reviews, inline findings, re-reviews after new pushes, and requests to submit a pending review. Leave reviews pending unless Jacob explicitly asks to submit.
generated-by: numen-sync
---

# Inline PR review

Put findings inline on the lines they're about. Leave the review **pending** by default.
Never post a summary block comment.

Load **write-as-jacob** before writing a single comment body. Every comment is published under his
name.

## Read the diff first

`gh pr diff <n>` for the change, `gh pr view <n> --json title,body,files`. On a stacked PR, diff
against the real base (`gh pr view <n> --json baseRefName`) so you don't review the parent's changes
again.

For Rust, apply `rust-guidelines` before reviewing, including its changed-code check on the
reviewed base and head. If the exact revisions cannot be analysed locally, use the skill's manual
fallback and name the gap.

Refactor or move-only PR: only flag what the diff *introduced*. Code that merely moved is not a
finding, even when it's bad. Jacob has had to say this more than once.

## Be harsh about

- Useless tests: mocks asserted against their own mocks, tests exercising a library instead of our
  code, snapshot churn, tests that pass whatever the code does.
- Comments that restate the code, or any comment doing the job of a name.
- Error paths that swallow, default, or silently continue where the PR's whole point was the
  failure.
- A change that breaks an existing consumer without saying so.
- Missing coverage on the thing the PR exists to fix.

Not findings: style the formatter owns, pre-existing behaviour, hypothetical futures, anything the
repo already does everywhere else.

## Posting it

Build the payload as a file, then one API call. Leave `event` out of the payload: that is what makes
the review pending. The API accepts only `APPROVE`, `REQUEST_CHANGES` and `COMMENT` there, and
`PENDING` 422s.

```sh
cat > /tmp/review.json <<'EOF'
{
  "commit_id": "<head sha from: gh pr view <n> --json headRefOid>",
  "comments": [
    { "path": "pkg/loyalty/parallel.go", "line": 310, "side": "RIGHT",
      "body": "`var err error` is dead, the `:=` on the next line covers it" }
  ]
}
EOF
gh api repos/<owner>/<repo>/pulls/<n>/reviews --input /tmp/review.json --jq '.id, .state'
```

- `line` must be a line present in the diff, on the `side` you name, or the API 422s the whole
  review. On a 422, fix the offending entry and repost, don't drop to block comments.
- Multi-line finding: `start_line` + `line`.
- Adding a comment to a review that's already pending: REST can only post standalone comments, so
  use GraphQL `addPullRequestReviewThread` with the review's node id (`reviews(states:PENDING)` on
  the PR).
- Omit `body` when creating the pending review. Keep the substance inline.

## Submitting a review

Only submit when Jacob explicitly asks to submit that review. “Submit it” is enough when the
review and verdict are clear from context. Don't ask again. A request to draft, edit or leave
inline comments isn't permission to submit.

Verify the PR, reviewed head and Jacob's pending review ID. Submit that review once via
`POST repos/{owner}/{repo}/pulls/{number}/reviews/{review_id}/events` with `event` set to
`REQUEST_CHANGES`, `COMMENT` or `APPROVE` as requested. If the verdict is unclear, ask rather
than guessing. Include a short `body` when GitHub requires one. Verify the returned state and
link the submitted review. If the response is lost, check its state before retrying.

## Replying to existing threads

- With explicit current-turn approval, use the reply endpoint in `coderabbit-resolve` to answer,
  disagree, or explain a different fix in the original thread.
- Follow `coderabbit-resolve` for bot findings. For other threads, resolve fixes without a reply
  only when authorized to resolve.

## Re-review

Compare the exact reviewed and current heads (`jj diff --from <reviewed-head> --to <current-head>`),
read replies, and follow the doctrine's re-review rules. If the PR was rebased since review, that
diff includes upstream changes, so limit it to the PR's files. Use the full PR diff for inline
anchors, not as an interdiff. Report if the reviewed head is unavailable.
