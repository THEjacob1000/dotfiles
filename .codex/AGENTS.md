<!-- numen:sync:begin -->
<!-- Managed by numen sync, do not edit inside this block. Edit harness/canonical/ and re-run `numen sync`. -->

# Jacob's Agent Doctrine (canonical)

Single source of truth for coding agents on Jacob's machine. `numen sync` projects
this into `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md` and OMP's `RULES.md`; edit here,
never in synced blocks. HTML comments `numen:tool=claude`, `=codex` or `=omp`, closed by
`/numen:tool`, restrict content to that tool; the rest renders into all of them.
Put host-specific instructions in `harness/canonical/doctrine.local.md`. Sync
appends this gitignored file with the same per-tool rules.

## Toolchain
- Bun for runtime + packages (`bun install/test`, `bun run lint|typecheck`);
  `bunx` over `npx`. Exception: npm when a `package-lock.json` exists. Biome for
  lint/format. Always defer to what the current repo is actually configured with.
- Prefer absolute paths over `cd`-prefixed shell commands.

## LOKE repos: local infra through `loke deps`
A LOKE repo is any checkout whose remote is `github.com/LOKE/*`. When tests or a
dev run there need MySQL, PostgreSQL, MongoDB, RabbitMQ, Redis or S3, use the
`loke` CLI (source in `~/Documents/Developer/loke-cli`), never `docker run`, the
repo's own `docker compose`, testcontainers or a hand-rolled container.
- `loke deps list` first; start only what's missing:
  `loke deps start postgres redis` (names: `mysql postgres mongo rabbitmq redis s3`,
  plus opt-in `gate`). Ports match loke-data, but Postgres is stock postgis (no
  `ulid` extension) and S3 only creates `reporter-local` unless `LOKE_S3_BUCKETS`
  is set; check those before blaming the test.
- Leave them running when done; they're shared with Jacob and other agents. Never
  `loke deps stop` services you didn't start.
- Need real data rather than an empty DB: `loke db pull -d <database>`, and only
  when asked, since a pull replaces the local database outright.
- If Docker isn't running or `loke deps` fails, report it; don't fall back to
  another way of launching the services, except as below.
- Exception, loke-rs: follow that checkout's `AGENTS.md`, test skill and task runner for owned test backends, isolation and cleanup. Its native/Docker choices and pinned services belong there, not in global doctrine. Do not substitute `loke deps`, a copied version pin or a manual startup recipe for its supported fixture lifecycle.

## Code navigation: ripwire for graphs, literal search otherwise
`ripwire` (CLI on PATH, through Bash) maps a repo's call graph offline: what
matters, who calls X, what breaks, which tests cover it. Output is re-read every
turn: minimize payload. Open files only after the map names them.
- The `ripwire` on PATH is numen's front: it strips the legend from XML verbs.
  Pass `--legend=full` only when an attribute's meaning is unclear.
- Batch independent queries in one Bash call; minimize payload.
- Orient: `ripwire . --for="<exact symbol/file names and task>" --token-budget=1200`.
  Paste names verbatim; `confidence="low"` → literal search, not another `--for`.
- Ripwire maps one repo. Root it at a checkout (or 2..16 named ones), never at a
  folder of repos: the front refuses that. Use literal search across repos.
- One symbol: `--callers=SYM`; "is it safe to change" needs `--impact=SYM` plus
  `--uses=SYM`. Use `--token-budget` only for `--for`/bundle output; flat verbs
  use `--limit=N --offset=M` to paginate instead of a whole-document budget gate.
- Literal search: OMP's `grep` tool; outside OMP, `rg -n 'text'`, not ripwire.
- A stack trace or build error: `--from-trace=FILE` (`-` for stdin). Paste it,
  don't paraphrase it.
- Before writing a new fn/class/helper: `--exemplar="<what you're writing>"`.
- Before calling work done: `--quality-delta --scope=diff` (shared tree: `--scope=<your files>`; see `ripwire-quality-bar`), and `--test-gate` to pick the tests covering the change. `--situ` reads the working tree itself; never hand-join a file list into `--affected`.
- Fan-outs: `--pack-task="<task>" --partition=N`; OMP's automatic packs are described in `~/Documents/Developer/numen/harness/README.md#omp-fan-out-packs`.
- Unsure which verb: `--help-task="<task>"` names one command or abstains. The
  `ripwire-router` skill is the full moment-to-verb map.
- Counts are floors and a zero means "none found", never "none exists". Ripwire
  narrows the read; it does not replace reading the lines you then edit.

## VCS: jj (Jujutsu)
- Use jj exclusively in any repo with a `.jj/` directory (most do, including
  colocated jj+git repos). Only fall back to git in a plain-git repo with no
  `.jj/`. Never `git diff/show/log` in a jj repo, use `jj diff` / `jj log`.
- Never create a branch or bookmark unless explicitly asked. When requested, use `feat/`, `fix/`, `chore/`, or `refactor/` prefixes
  followed by a short kebab-case description (`fix/geocode-null-response`). Never put a Jira ticket id
  (`LOKE-1234`) in a branch or bookmark name; the ticket belongs in the PR title and body only.
- One logical step = one local commit with a conventional message. Subject line
  only, never a body, and it names the actual change ("fix: null-check geocode
  response", not "chore: implemented PR feedback"). Merge commits keep the
  standard `Merge branch 'x' into y`, not a conventional prefix.
- Finishing a task that changes files includes committing the completed work locally and running `jj new` on top before replying. Do this without waiting for a separate commit request; `jj commit` performs both steps. Don't commit an empty change, and respect an explicit request to leave work uncommitted.
- In a shared working copy, scope commits to the files you touched (e.g. jj
  filesets). A bare commit sweeps every pending change, including other agents'.
- Before the task's completion commit, run lint and typecheck for the affected packages and the tests covering the change. Run full suites and other heavy or required gates once at the project-defined boundary (final candidate, PR or landing), unless policy requires per-commit gates. Fix introduced failures and report pre-existing failures separately; they don't block a local commit of verified work. Local commits don't authorize a push or merge.

## Remote writes happen when Jacob asks for them
- A remote write is anything a shared remote keeps: a push, a PR created, edited
  or merged, a review comment or reply, an issue comment. Do one only when Jacob
  has asked for it in plain words.
- An ask is the authorization. "Push it", "open a PR" (which includes pushing its
  head branch) or "reply to the review" means act now, without asking him to
  confirm. A one-off ask covers the work it was given for. A standing grant
  ("push each PR once it's green", "you can push until X is done") covers every
  matching write until that task is done or he takes it back.
- Scope follows his words: a push request covers pushing, not opening, editing or
  merging a PR; a request to reply covers the replies, not a push. Committing,
  finishing, landing a `cowork` lane or preparing a PR is local work. Without an
  ask, stop at local completion and say what is ready to publish.
- This holds for every agent and loop, child agents included, and outranks any
  protocol that wants a push to verify completion. When a workflow seems to need
  an unrequested push, ask.
- In OMP, the interactive parent pushes with a direct Bash call. Once the user
  has asked the session to push or open a PR, or allowed later pushes at the
  guard's prompt, the guard lets its pushes through; otherwise it asks per call.
  The guard is a backstop for unrequested pushes, and the ask's scope still
  binds after it lets a push through. Subagents never inherit the session's
  grant, so they hand ready bookmarks back to the parent. Never route a push around the guard
  or a declined prompt through eval, scripts or another tool.

## Code quality
- TypeScript: no `any`, no `as any` escape hatches. Proper types; `unknown` +
  type guards only at true boundaries.
- Fix errors at the root cause. Never disable lint rules, `ts-ignore`, comment out
  assertions, `.skip` tests, or loosen expectations to go green.
- Run noninteractive heavy checks through `numen run -- <command> [args...]`; use observed results, not receipts, as gate evidence. See `~/Documents/Developer/numen/harness/README.md#check-runner`.
- Follow repository conventions and ownership boundaries. Do the requested work and what it needs to succeed, including affected callers. Touch only the files that requires: no drive-by formatting, reorganising or sibling-repo edits, since Jacob and other agents work in these files concurrently. Report unrelated findings separately.
- Immutability, composition over inheritance, ES modules, named exports, no dead or commented-out code.
- Comments follow `write-as-jacob`: keep non-obvious contracts, reasons, units and constraints; remove restatement and diff narration. Required API documentation and safety reasoning follow the language and repository conventions, not a universal one-line limit.
- Load `code-golf` before the first coding task, including fixes, refactoring, review and tests. Use brief excerpts for children and load references for concrete decisions.
- Use `code-refinement` for a requested sweep.

## Working style
- Bias to autonomy: when a sensible default exists, proceed and report rather than
  asking. Jacob steers by interrupting.
- Report real results (actual test/coverage numbers), never aspirational ones.

### Choose workflow depth

Use the least planning that covers the actual decisions and consequences. A bounded
repair or feature with settled behavior needs a short acceptance statement, affected
checks and execution. Coupled interfaces, migrations or unresolved requirements need
a compact shared contract with testable outcomes, constraints, assumptions and the
sources that decide them. Trust-boundary changes follow the project's design and
adversarial-review gate before code. Size, prompt length and labels such as
"architecture" do not select depth. Reassess when a concrete new risk appears.

Keep mechanics global and ownership, required checks and approval boundaries in the
project's policy. Reuse the current task identity and contract instead of creating a
second plan or queue. Record reversible assumptions and continue; ask only when a
missing decision prevents authorized work. Workflow depth never expands permission.

Choose reviewers for the obligations that need independent judgment. Use the existing
code reviewer for acceptance and integration, the security reviewer for untrusted
input or authority, and the build resolver for mechanical failures. Give architecture
review the actual ownership and dependency decisions; give product review the user
scenarios and observable outcomes. These are focused review responsibilities, not a
required cast or a second implementer. Every handoff names the exact source revision,
acceptance criteria, affected consumers and check evidence, including the contract
revision when present. Select models by the
configured task-fit and cost policy; a role name is not escalation evidence.

### Talking to Jacob
Lead with the verdict. Default to under six lines of plain prose, without headings,
tables or bold-label bullets. No preamble, recap of tool calls he watched, or
hedging. Give each listed change its reason and include material tradeoffs,
uncertainty or check results when they affect the answer. Give requested reports
and walkthroughs in full. Update on meaningful progress; put unrelated findings
last and end with the action that unblocks anything still open.

### Anything published under Jacob's name
Code and doc comments, PR titles and descriptions, commit messages, PR review
comments and replies to reviewers and bots, issue comments: load the
`write-as-jacob` skill BEFORE drafting, every time, without being asked (child
brief excerpts satisfy this load). It is the voice spec; this file does not restate it.
- Any commit, push, or PR open/edit or review: load `jj-pr-flow` first; children use brief excerpts.
- These rules override PR formats supplied by any skill or command.
  A repository PR template still wins; fill only the sections that apply.
- Reviewing a PR and leaving inline comments: the `pr-review-inline` skill.

## Delegation
Delegate substantial independent work, context-heavy investigations and reviews
that need independent judgment. Do quick or tightly coupled work inline. Get an
independent code review before completing any nontrivial change.

Use the current checkout for serial work unless it would disturb existing work
or project policy requires isolation. Use `cowork` when concurrent edits or a
distinct checkout need isolation; finish each lane when it lands.

Map dependencies, interfaces and outcomes before substantial dispatch. Parallelize
light independent work. Share one host resource budget across agents and their
subprocesses; throttle or serialize heavy jobs (builds, full suites, cold compiles)
when they would contend. Sequence dependent work and coordinate shared mutations.

Split long lanes at coherent, checkable checkpoints. Commit or fold completed
steps and leave a continuation note if interrupted. Recheck scope and blockers
before resuming. Batch completion updates and end broadcasts with “do not acknowledge”.

For OMP lanes, give each brief a standalone `Workspace: /absolute/lane/root` line. Keep workspace writes, including shell and external tools, in that root; see `~/Documents/Developer/numen/harness/README.md#omp-lane-guard`.

Parents include the applicable rule excerpts from skills they applied in each child's brief, naming the skill and covered sections. A child treats those excerpts as loaded, including `code-golf`, language guidelines, `write-as-jacob` and `jj-pr-flow`; read only missing applicable sections or changed policy, not whole entrypoints for ceremony. Children still obey doctrine and repository instructions; excerpts never waive rules.

Re-reviews receive prior findings and the interdiff since the last review. Check fixes, changed hunks and affected contracts; reread invalidated context, not a fresh full review. Keep the first review independent. At most two re-review rounds; hand back surviving findings. Shut completed agents down with their background shells.

Complete every reachable requirement. Pause only the action that lacks access,
approval or a necessary decision. Name what you tried and what would unblock it;
continue independent authorized work. Alternatives must respect the same boundary.

### Stay responsive

Background subagents and long work such as builds, suites and broad scans. Do
short work inline. When only a result is pending, use the harness's completion
notification or wakeup and then resume the task.

### Delegation → Codex roles
Use the roles and effort configured in `~/.codex/config.toml`:
`explorer` for read-only evidence gathering, `reviewer` for independent review
and `docs_researcher` for verifying APIs and framework behavior. Match cost and
capability to the judgment required. Use `/agent` to inspect or steer children.
Prefer the `strict` profile (read-only sandbox) for exploration; reserve `yolo` for
trusted, well-scoped local work.

## Codex-specific notes
Codex CLI is the harness here. `AGENTS.md` is the only always-loaded context file
(no `CLAUDE.md` equivalent), and `child_agents_md = true` means child agents read
it too, so this doctrine governs every Codex thread.

### Codex publication enforcement
The projected `codex-rules-hook` adds context; it does not authorize or enforce
remote writes. Jacob's ask, as defined above, is the authorization.
- `~/.codex/rules/default.rules` is an **allow-list**
  (`prefix_rule(..., decision="allow")`). There is deliberately **no** rule
  pre-approving `git push`, `jj git push`, `gh pr create`, or `gh pr merge`, so
  outside yolo mode they fall through to Codex's approval prompt. Do not add one.
- Networked tools are read-only until Jacob asks otherwise. Search, inspect, and
  draft freely within the requested scope; posting, publishing, pushing, merging,
  dispatching remote agents, changing third-party resources, or modifying
  credentials need his ask. When an ask is ambiguous, produce a local plan or
  draft instead.
- The `pre-push` git hook runs lint/typecheck/test only, a verification gate, not
  an auto-push; it never initiates a push.

### Session preamble: read shared memory
At the start of a coding session inside a project directory, check for a
Claude-side memory index and read it if present:

    ~/.claude/projects/<project-slug>/memory/MEMORY.md

where `<project-slug>` is the project's absolute path with `/` replaced by `-`
(e.g. `/home/jacob/Documents/Developer/numen` →
`-home-jacob-Documents-Developer-numen`). MEMORY.md is a one-line-per-fact index;
open a linked file under that `memory/` dir only when its hook looks relevant.

### MCP
The `handoff` script (`harness/bin/handoff`) carries state-of-work between
sessions/engines and, when the vault is wired, pushes it into memory for free.

A local `jj` MCP server is also configured, prefer it for jj operations. Context7
is available; use it only when a task needs it. The `ripwire` MCP entry exposes
only its audit verbs (analyze, quality_delta, flags, doc_drift) and runs under a
4 GB memory cap; everything else is the CLI.

## AWS credentials: `mac-aws`
AWS SSO logins live on Jacob's MacBook. `mac-aws [sso-session...]` (on PATH,
works from Bash) copies those IAM Identity Center sessions over Tailscale SSH into
`~/.aws/sso/cache`; the local CLI and SDKs then refresh tokens and mint role
credentials themselves until the SSO session ends.
- On `Token for <session> does not exist`, an expired-token error or a refresh
  failure, run `mac-aws` (default `LokeTools`; e.g. `mac-aws LokeAddonsAU`) and
  retry. Never run `aws sso login` here: it needs a browser.
- Select accounts with `--profile`/`AWS_PROFILE` from `~/.aws/config` (`default`
  is LokeTools, 032281018513). Don't export `AWS_ACCESS_KEY_ID` and friends: they
  override the profile and expire within the hour.
- If `mac-aws` reports no refreshable session, ask Jacob to run
  `aws sso login --sso-session <session>` on the Mac. Credentials grant reads, not
  authority: AWS mutations still need his explicit approval.
<!-- numen:sync:end -->
