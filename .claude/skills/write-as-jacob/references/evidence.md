# Voice evidence

Source key for `write-as-jacob`. Consult when checking a rule's provenance or changing the skill;
ordinary drafting uses the genre guidance and examples in the skill.

## Evidence key

Feedback IDs identify retained direct user corrections in the overhaul's `feedback.jsonl`; dates and
distinctive quotations below make each item identifiable without that research file. Published
examples are baseline observations, not mandates. Profile statistics are descriptive, never caps. No
authenticated manual before/after edits were found. [P0]

- **F82 / F163 / F164**, 2026-10-17: “it's important that they _sound like me_”; “we don't want
  curtness at the cost of actually describing the PR”; after expansion, “you no longer sound like
  me”, and preserve the original PR-list format. F163 also asks to remove the authorship trailer.
  Incident: [t3code#20749](https://github.com/pingdotgg/t3code/pull/20749).
- **F378 / F379**, 2026-07-24: agent PRs are “WAY too verbose” and “never even _attempts_ to sound
  like me”; “over compensates with verbosity when writing PRs. I don't sound like that.”
- **2026-10-20**, direct: after the F163/F1218 loosening, agent PR descriptions and comments became
  “walls of text”; a length cap isn't the fix, agents “should just be able to write like me without
  relying on the lint script”. Basis for leading with his own PRs and the tell-it-to-a-teammate
  method instead of a coverage checklist.
- **2026-11-30**, direct: PR bodies and inline review comments are too verbose again; no max should
  be enforced “coz sometimes it's not eligible. It should just happen.” Measured over his last 400
  PRs: median 239 prose words against 49 in his 2024–25 PRs (p90 567 against 190), and inline
  comments median 27 words. Basis for the say-it-first drafting step, the earn-every-sentence cut,
  the drift examples and the template-slot rule, rather than a tighter cap.
- **F279**, 2026-10-07: branch expanded from rewards schema to credits fixes and discounts updates;
  asks to update title/description. **F155**, 2026-09-29: ticket “belongs in the PR body / title”,
  not branch or commit.
- **F440**, 2026-08-20: asks to add the Darwin Intel limitation, “don't change the whole PR
  description, just add a line to the end”. **F469**, 2026-08-10: links to other PRs should be in
  recommended merge order.
- **F1218**, 2026-09-17: “doesn't appropriately describe what a reviewer needs to know”, short
  descriptions are usual but “this is kinda an exception”.
- **F1229**, 2026-09-13: review comments are “2-4x as much per comment than I'd usually write”.
  **F429**, 2026-08-27: findings “need to ... sound like me and I don't write that much text”.
- **Drafting replies**, direct: “if it's just agreeing with him and we're about to implement it then
  there's no need for a reply”; actioned comments need replies only for “proper clarification /
  proof”. OMP sessions `01a1e0fb-22a0` and `01a1a811-a4f8`.
- **F280**, 2026-10-08: keep comments for confusing things, remove “diff-describing or useless”
  comments and “random essays disguised as comments”. **F402**, 2026-09-09: explicitly trigger this
  skill for code comments.
- **F418b**, 2026-09-03: “the inline comments were good / useful, and having (cents) was also good”.
  **F511b**, 2026-09-06: “what is R4?” after an overcompressed reply.
- **F269**, 2026-10-05: “your PR description doesn't use the template”.
- **F993**, 2026-09-08: don't “recount what the CI suite tells us”. **F390**, 2026-07-27:
  CLI-command verification is useless, but “with the proof you need to explain how you got there”.
  **F1247**, 2026-09-08: “why are you turning off the voice lint?”
- **F83**, 2026-10-02: checker “isn't appropriately filtering out that it ran the CI checks
  locally”.
- **P0**, overhaul provenance: 3,447 authored PRs and 5,940 review items were collected;
  mixed/agent-signalled items were excluded from baseline observations. A GitHub login or
  pre-agent-log date cannot authenticate authorship. Edit-history contraction candidates have no
  authenticated manual edits.
- **P1**, baseline PR profile: 1,585 extracted bodies, median 40 words, 90th percentile 121, maximum
  566. Median length does not rise monotonically with changed lines.
  [One-line tidy-api#2225](https://github.com/LOKE/tidy-api/pull/2225) explains the test-cache
  failure and cleanup mechanism in a paragraph.
- **P2**, baseline register: 3,678 inline comments/replies include “because” 123 times, “I think”
  64, “coz” 43, “probs” 42, “good catch” 14, “sorry” 10, and zero em dashes. Lowercase starts are
  common in threads, not universal in PR conversation. His typed chat has sparse shorthand and some
  dashes; chat is not published voice (S1 covers Slack). Backticks help identify code but are not
  universal in the examples.
- **P3**, audience limits: only two issue comments, both
  [Bun#8811](https://github.com/oven-sh/bun/issues/8811); upstream/team contrasts are qualitative,
  not a proven audience-wide style law.
- **P4**, baseline local subjects: 5,059 conventional prefixes among 5,686 nonmerge subjects; median
  six words.
  [“fix: handle empty image URLs”](https://github.com/LOKE/mock-link/commit/cad07fee767a284f24b6f96680d3c8afdd7139bc).
  Examples include past-tense subjects “fix: fixed typings…” and “feat: removed discount icon”.
  Local history contains bodies and unpublished revisions; subject-only is policy, not an authorship
  classifier.
- **P5**, baseline title profile: 2,001 titles, median six words, 90th percentile nine, maximum 18.
  Descriptive distribution, not a title cap.
- **E1**, [client-jets#28](https://github.com/LOKE/client-jets/pull/28), larger PR excerpt in the
  skill. **E2**, [tidy-api#2271](https://github.com/LOKE/tidy-api/pull/2271), debugging excerpt in
  the skill;
  [squared#1134](https://github.com/SquaredMade2/squared/pull/1134#discussion_r1972374100) also
  explains an on-call decision for an absent reviewer.
- **E3**, [web-ordering#1021](https://github.com/LOKE/web-ordering/pull/1021): throttle staging's
  network, reproduce the modal-header glitch, compare the PR deployment.
  [tidy-api#2264](https://github.com/LOKE/tidy-api/pull/2264): exercised merchant/promotion creation
  and named cross-repo deployment coupling.
- **E4**, [office#1227](https://github.com/LOKE/office/pull/1227#discussion_r2496353666): “Nit:”
  with the inconsistent import gap;
  [client-jets#282](https://github.com/LOKE/client-jets/pull/282#discussion_r2674668451):
  “unsure ... but you should only be calling `useSearchParams` once”.
- **E5**,
  [merchant-frontends reply](https://github.com/LOKE/merchant-frontends/pull/5#discussion_r1891137401)
  and [bot reply](https://github.com/LOKE/tidy-api/pull/2624#discussion_r3075657629), quoted in the
  skill; [web-ordering#1480](https://github.com/LOKE/web-ordering/pull/1480#discussion_r2649993804):
  “good catch, updated”;
  [web-ordering#1234](https://github.com/LOKE/web-ordering/pull/1234#discussion_r2127951815):
  changes the routing decision and explains the user's back-navigation consequence.
- **E6**, [office#1147](https://github.com/LOKE/office/pull/1147): change bullets, design-system
  constraint and staged refactor; [aston-api#753](https://github.com/LOKE/aston-api/pull/753): RPC
  changes and merge-together requirement.
- **E7**, [Bun issue update](https://github.com/oven-sh/bun/issues/8811#issuecomment-2951628721):
  explains the opt-out and unchanged default, ends with an emoji;
  [StudyCrew request](https://github.com/StudyCrew/StudyCrew/pull/42#issuecomment-1862062525) starts
  “Hi Kyle, yes please”.
- **E8**, typical-size PRs quoted in the skill's “How he writes”:
  [client-jets#161](https://github.com/LOKE/client-jets/pull/161),
  [operator#836](https://github.com/LOKE/operator/pull/836),
  [merchant-frontends#153](https://github.com/LOKE/merchant-frontends/pull/153),
  [office#1172](https://github.com/LOKE/office/pull/1172),
  [office#1170](https://github.com/LOKE/office/pull/1170),
  [loke-manager#91](https://github.com/LOKE/loke-manager/pull/91). Counterexample
  [tidy-api#2448](https://github.com/LOKE/tidy-api/pull/2448): Summary/Test plan scaffold with
  “Enhances … capabilities”, a mid-2025 style absent from his hand-written bodies.
- **2026-12-22**, direct, on an agent-written Slack DM: “you sound like a bot, edit that message to
  sound like me”, then asks for this skill to stop “AIs botting me up”. The agent had loaded the
  skill first. Basis for the Chat section's examples, sizing and before/after.
- **S1**, Slack DM profile: 80 of his messages to one teammate over about a day, links and
  agent-written messages excluded. Median 5 words, 90th percentile 18, maximum 33; 90% start
  lowercase, one ends in a full stop, none use backticks, about a third have shorthand, and 27 of 50
  turns are several messages in a row. One close teammate only, so channels, other teams and
  external contacts are unmeasured. The skill's chat examples are invented to match, because
  `numen sync` copies this skill into a public repo: never quote his Slack messages here.
- **D1**, `doctrine.md`, commit policy: subject-only, conventional message naming the change,
  generated merge subjects unchanged. Explicit project requirement takes priority over historical
  frequency.
- **D2**, existing hard-wrap policy introduced in repository change `787227b05ffd` (2026-07-28).
  Rendering/house-style decision; no direct personal-voice complaint recovered.
