---
name: typescript-guidelines
description: Write, refine or review TypeScript and JavaScript. Check runtime boundaries, asynchronous resource ownership, package contracts and supported compiler/runtime targets; use repository conventions for style.
generated-by: numen-sync
---

# TypeScript and JavaScript guidelines

Read the owning package's scripts, compiler configuration and consumers before changing its
contract. Resolve the package manager, runtime, test runner and deployment targets separately.
Repository policy wins; use `code-golf` for simplification and proof rules, and `code-refinement`
for a staged sweep. Apply the relevant decisions below within the requested scope. JavaScript
packages retain their own checks and runtime contracts; this skill does not require migrating them
to TypeScript.

## Types and runtime boundaries

Model distinct valid states with discriminated unions and narrow public inputs. Choose exported
types deliberately. For untrusted data, use the project's parser or schema at the
[runtime boundary](skill://code-golf/references/typescript-javascript.md#types-describe-a-checked-program-not-its-runtime-inputs).

Preserve
[property presence and value semantics](skill://code-golf/references/typescript-javascript.md#expressions-that-silently-change-contracts),
especially in patches and serialization. Keep runtime error distinctions and causes that consumers
use.

## Async ownership

Give each task an owner that observes failure, requests cancellation and joins at shutdown. Preserve
ordering and backpressure; bound fan-out to available capacity. For settlement and cleanup on
success, failure or cancellation, see
[async work, errors and lifetime](skill://code-golf/references/typescript-javascript.md#async-work-errors-and-lifetime).
Preserve the original failure during cleanup and check whether shared state can change across an
`await`.

## Package and runtime contracts

Check `exports`, declaration output, package `type`, import specifiers, side-effect imports and
downstream consumers before changing module structure. Type-only imports and runtime imports have
different obligations; preserve initialization that callers rely on. Match module resolution to the
actual host and build path, including ESM/CommonJS or browser/server variants the package supports.
Follow the
[TypeScript module model](https://www.typescriptlang.org/docs/handbook/modules/theory.html) for
uncertain resolution behavior.

Keep compiler version, `target`, `lib`, runtime version and bundler capabilities distinct. A
successful typecheck does not prove an API exists on the deployed runtime. Check feature support
before adopting newer syntax or platform APIs; preserve the declared support floor. The
[`target` reference](https://www.typescriptlang.org/tsconfig/target.html) explains emitted syntax
and default library selection. For project references and generated declarations, use the
repository's actual build/typecheck route rather than substituting a standalone source-file compile.

## Verification

For changes to exports, module loading or async ownership, check affected consumers and exercise the
affected runtime/build path. Report supported variants separately when results differ or coverage
has a material gap. Keep compiler strictness and lint-policy changes separate unless requested.
