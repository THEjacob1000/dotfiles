---
name: go-guidelines
description: Write, refactor, or review Go (Golang) using a pinned Google Go style guide. Load only the guidance relevant to the API, concurrency, error handling, or testing decision at hand.
generated-by: numen-sync
---

# Go guidelines

Use Google's Go style guide as the default design reference. User instructions and the target
repository's constraints take precedence. Google's core guide takes precedence over its style
decisions; best practices describe tradeoffs, not universal requirements. Apply guidance to the
requested change without unrelated style churn.

## Load only what the task needs

For a concrete decision, choose the matching topic and read the excerpt that answers it. Resolve
links from the installed skill directory.

| Task | Index |
| --- | --- |
| Clarity, simplicity, consistency and formatting | [Principles](references/topics/principles.md) |
| Names, receivers, packages and imports | [Naming](references/topics/naming.md) |
| Interfaces, generics, receivers and API parameters | [Types and APIs](references/topics/types.md); see also [zero values and constructor bypass](skill://code-golf/references/go.md#delete-duplicate-representations-and-state) |
| Error contracts, wrapping, logging and panics | [Errors](references/topics/errors.md) |
| Goroutine lifetimes, channels and synchronization | [Concurrency](references/topics/concurrency.md); see also [channel ownership](skill://code-golf/references/go.md#concurrency-cancellation-and-ownership) |
| Package structure, initialization and program organization | [Structure](references/topics/structure.md) |
| Comments, examples and public documentation | [Documentation](references/topics/docs.md) |
| Test structure, comparisons, helpers and failures | [Testing](references/topics/testing.md) |

For a type that protects an invariant, support zero/nil or reject it at the operation that needs
validity.

Cross-references inside excerpts point to upstream pages. For another guideline, search the local
topic indexes for its heading and read that excerpt instead of fetching a whole chapter. Normal
guideline lookup works offline.

The excerpts retain Google's guidance and examples. References to Google-internal tools, packages or
processes are context, not requirements for this repository. Use its existing toolchain and
dependencies; don't add a dependency merely because an example imports it. Check the target module's
Go version before applying version-sensitive examples or newer language features. Consult official
Go documentation when language or library behavior is uncertain.

Use the repository's verification commands. For concurrency changes, exercise cancellation and
shutdown and run race checks where supported; a passing race run only covers the execution it
observed. In review, connect guidance to the concrete consequence and distinguish a correctness
defect from a style preference.

The pinned originals, source hashes and license live in
[upstream.json](references/google/upstream.json) and [LICENSE](references/google/LICENSE). Read the
originals only when auditing or updating the excerpts.
