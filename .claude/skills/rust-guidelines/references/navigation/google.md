# Google Rust Style Guide

Google's [Rust Style Guide](https://google.github.io/styleguide/rustguide.html) is the primary style
and API reference. The [local copy](../google/rustguide.md) is pinned and unmodified; read the
sections below, not the whole document. Links use the explicit `<a id="...">` anchors in that
source. Its [manifest](../google/upstream.json) records the revision and hashes; the accompanying
[license](../google/LICENSE) is CC BY 3.0.

## Apply the right scope

Read [API design context](../google-sections/api-design-context.md#api-design-context) when deciding
between a reusable library API and application code. Library means intended for other projects, not
merely a Cargo `lib` target. Application APIs favour simplicity; library API rules are binding
unless a local override applies.

Rules labelled Chrome, Android, Fuchsia or google3 apply only in those environments. In particular,
Chromium's crate layout, import macro, async and thread restrictions, Fuchsia's mutex and the named
test frameworks are not general Rust requirements. Use the repository's toolchain, formatter,
runtime and tests. This guide does not authorize changing them, adding unstable features or
suppressing a lint to pass checks.

## Find the applicable sections

For ownership, fields/accessors, traits, modules/crates or concurrency, also read local
[design and concurrency](../design-and-concurrency.md). It supplies the local policy where a
supplementary default would add unnecessary abstraction or scheduling.

| Decision | Google sections |
| --- | --- |
| Module and file structure | [Primary item names](../google-sections/userdefined-item.md#userdefined-item), [non-leaf modules](../google-sections/non-leaf-modules.md#non-leaf-modules) |
| Imports | [Glob imports and their exceptions](../google-sections/glob-imports.md#glob-imports), [one module per use](../google-sections/use-statement.md#use-statement), [local trait imports](../google-sections/prefer-local-trait-imports.md#prefer-local-trait-imports), [qualified free functions](../google-sections/toplevel-functions.md#toplevel-functions), [unqualified types](../google-sections/type-names.md#type-names) |
| Formatting | [Formatter settings](../google-sections/formatting-other.md#formatting-other), [formatting opt-outs](../google-sections/formatting-optout.md#formatting-optout) |
| Ownership | [Rc and Arc](../google-sections/avoid-rc-arc.md#avoid-rc-arc), [borrowing and cloning](../google-sections/prefer-borrows.md#prefer-borrows) |
| Inputs and outputs | [Flexible references](../google-sections/flexible-references.md#flexible-references), [returned iterators](../google-sections/return-iterators.md#return-iterators), [input iterators](../google-sections/accept-iterators.md#accept-iterators), [Into parameters](../google-sections/accepting-into.md#accepting-into), [enum instead of unclear bool](../google-sections/enum-vs-bool.md#enum-vs-bool) |
| Errors and panics | [Reporting errors](../google-sections/reporting-errors.md#reporting-errors), then apply the [local error policy](../topics/errors.md), which overrides Option-for-failure |
| Data types | [Newtypes](../google-sections/newtypes-vs-type-aliases.md#newtypes-vs-type-aliases), [named fields](../google-sections/prefer-named-fields.md#prefer-named-fields), [getters and setters](../google-sections/getters-and-setters.md#getters-and-setters), [closure accessors](../google-sections/closure-accessors.md#closure-accessors) |
| Traits and dispatch | [When to add impls](../google-sections/traits-yagni.md#traits-yagni), [standard traits](../google-sections/known-traits.md#known-traits), [derive](../google-sections/derive.md#derive), [generics and dyn](../google-sections/generics-vs-dyn-trait.md#generics-vs-dyn-trait), [trait or inherent impl](../google-sections/trait-vs-inherent-impl.md#trait-vs-inherent-impl), [extension traits](../google-sections/extension-traits.md#extension-traits) |
| Trait contracts and construction | [Copy, Clone, equality and ordering](../google-sections/important-traits.md#important-traits), [From plus constructors](../google-sections/from-impls.md#from-impls), [options Default](../google-sections/options-should-implement-default.md#options-should-implement-default), [expected API sets](../google-sections/expected-api-sets.md#expected-api-sets) |
| Concurrency | [Poisoned mutexes](../google-sections/poison.md#poison); [ownership](../google-sections/avoid-rc-arc.md#avoid-rc-arc) permits shared ownership when alternatives become unreasonably complex |
| Macros | [Macro guidance](../google-sections/macros.md#macros) |
| Names | [Methods](../google-sections/naming-methods.md#naming-methods), [lifetimes](../google-sections/lifetimes.md#lifetimes), [generic parameters](../google-sections/generic-parameters.md#generic-parameters), [extension traits](../google-sections/naming-extension-traits.md#naming-extension-traits), [initialization](../google-sections/naming-initialization-functions.md#naming-initialization-functions), [abbreviations](../google-sections/avoid-abbreviations.md#avoid-abbreviations) |
| Documentation | [Rustdoc and useful comments](../google-sections/writing-doc.md#writing-doc), [doc-hidden APIs](../google-sections/doc-hidden.md#doc-hidden) |
| Unsafe and toolchain | [Unsafe justification and safety comments](../google-sections/unsafe.md#unsafe), [unstable features](../google-sections/unstable-features.md#unstable-features) |
| Public API evolution | [const](../google-sections/const-functions.md#const-functions), [operator overloads](../google-sections/operator-overloads.md#operator-overloads), [non-exhaustive enums](../google-sections/non-exhaustive-enums.md#non-exhaustive-enums) and [non-exhaustive structs](../google-sections/non-exhaustive-structs.md#non-exhaustive-structs), both subject to the local override |
| Ignored results and startup | [must_use functions](../google-sections/must-use-on-functions.md#must-use-on-functions), [must_use types](../google-sections/must-use-on-types.md#must-use-on-types), [no pre-main execution](../google-sections/global-initialization.md#global-initialization) |
| Implementation and tests | [Inference](../google-sections/type-inference.md#type-inference), [pattern matching](../google-sections/dont-check-then-unwrap.md#dont-check-then-unwrap), [expect](../google-sections/expect-over-unwrap.md#expect-over-unwrap), [matching foreign non-exhaustive enums](../google-sections/non-exhaustive-enum-matching.md#non-exhaustive-enum-matching), [assertion context](../google-sections/assertion-context.md#assertion-context), [loops and combinators](../google-sections/combinator-chains.md#combinator-chains), [catch_unwind](../google-sections/catch-unwind.md#catch-unwind), [format/write](../google-sections/prefer-format-or-write.md#prefer-format-or-write), [test framework](../google-sections/test-framework.md#test-framework) |

## Resolve overlapping guidance

Google controls conflicts with the supplementary Microsoft and community sources. For example, its
glob-import exceptions remain exceptions despite `M-NO-GLOB-REEXPORTS`; standard trait
implementations take priority over `M-ESSENTIAL-FN-INHERENT`; and its naming guidance controls
conflicts with `M-SHORT-NAMES`. Do not turn a qualified preference into an absolute ban: preserve
the guide's library/application distinction and stated exceptions.

Local policy overrides Google's default `#[non_exhaustive]` advice for both enums and structs, and
its permission to panic on nonfatal operational failures in developer-facing binaries. Do not remove
existing attributes or change established API contracts merely to apply this skill. Dependency-owned
non-exhaustive enums still require a wildcard; list the known variants when they have meaningful
handling and make the unknown case safe.
