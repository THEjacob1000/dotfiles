// generated-by: numen-sync
import { existsSync, lstatSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, relative, resolve, sep } from "node:path";
import type { ExtensionAPI, ExtensionContext, ToolResultEvent, ToolResultEventResult } from "@oh-my-pi/pi-coding-agent";
import type { ExecResult } from "@oh-my-pi/pi-coding-agent/exec/exec";
import type { AstEditToolDetails } from "@oh-my-pi/pi-coding-agent/tools/details/ast-edit";
import type { BashToolDetails } from "@oh-my-pi/pi-coding-agent/tools/details/bash";
import type { EditToolDetails } from "@oh-my-pi/pi-coding-agent/tools/details/edit";
import { unwrapHashlineHeaderPath } from "@oh-my-pi/pi-coding-agent/tools/hashline-header-path";
import { resolveToCwd } from "@oh-my-pi/pi-coding-agent/tools/path-utils";
import { extractFlatShellCommandSegments, extractLeadingCdTarget, isShellEnvironmentAssignment, tokenizeShellSegments } from "@oh-my-pi/pi-coding-agent/tools/shell-tokenize";

const TIMEOUT_MS = 8_000;
const MAX_FILES = 64;
const MAX_OUTPUT = 12_000;

type Scope = { files: Set<string>; omitted: boolean; unattributed: boolean; committed?: string };
type RustMetadata = Map<string, string>;
type DelegatedSnapshot = { dirty: RustMetadata | undefined; revisions: string[] | undefined };
const SCOPED_CHECK = "Run `numen refine rust-diff --file <each changed Rust path>` from the checkout root for any unreviewed working changes.";
const PINNED_CHECK = "If committed, find the exact revision in the checkout history and run `numen refine rust-diff --head <revision> --file <path>` (add `--base <revision>` for a range).";

function changedCount(output: string): number | undefined {
	const match = /^Rust diff \((?:Normal|Strict)\): (\d+) changed Rust files\b/m.exec(output);
	if (match) return Number(match[1]);
	if (/"profile"\s*:\s*"(?:normal|strict)"/.test(output)) {
		const count = /"changed"\s*:\s*(\d+)\b/.exec(output);
		if (count) return Number(count[1]);
	}
}

function pinnedCheck(before?: string[], after?: string[]): string {
	if (before?.length === 1 && after?.length === 1) {
		return `Review the committed range with \`numen refine rust-diff --base ${before[0]} --head ${after[0]}\`.`;
	}
	const describe = (ids?: string[]) => ids ? ids.join(", ") || "unborn" : "unknown";
	return `Before: ${describe(before)}. After: ${describe(after)}. Check each applicable base/head pair or review the initial commit with --head.`;
}

function repoRoot(dir: string, marker?: ".git" | ".jj"): string | undefined {
	for (;;) {
		if (marker ? existsSync(resolve(dir, marker)) : existsSync(resolve(dir, ".jj")) || existsSync(resolve(dir, ".git"))) return dir;
		const parent = dirname(dir);
		if (parent === dir) return;
		dir = parent;
	}
}

async function rustMetadata(pi: ExtensionAPI, root: string): Promise<RustMetadata | undefined> {
	const jj = existsSync(resolve(root, ".jj"));
	try {
		const result = await (jj
			? pi.exec("jj", ["--no-pager", "diff", "-T", 'source.path().display() ++ "\\0" ++ target.path().display() ++ "\\0"', "glob:**/*.rs"], { cwd: root, timeout: 2_000 })
			: pi.exec("git", ["--no-optional-locks", "status", "--porcelain=v1", "-z", "--no-renames", "--untracked-files=all", "--", ":(glob)**/*.rs"], { cwd: root, timeout: 2_000 }));
		if (result.killed || result.code !== 0 || result.stdout.length > 64 * 1024) return;
		const paths = new Set(result.stdout.split("\0").map(entry => jj ? entry : entry.slice(3)).filter(path => path.endsWith(".rs")));
		if (paths.size > MAX_FILES * 4) return;
		const metadata: RustMetadata = new Map();
		for (const path of paths) {
			const stat = lstatSync(resolve(root, path), { bigint: true, throwIfNoEntry: false });
			metadata.set(path, stat ? `${stat.ino}:${stat.ctimeNs}:${stat.size}` : "missing");
		}
		return metadata;
	} catch {
		return;
	}
}

async function baseline(pi: ExtensionAPI, root: string): Promise<string[] | undefined> {
	const jj = existsSync(resolve(root, ".jj"));
	try {
		const result = await (jj
			? pi.exec("jj", ["--ignore-working-copy", "log", "--no-graph", "-r", "parents(@)", "-T", 'commit_id ++ "\\n"'], { cwd: root, timeout: 2_000 })
			: pi.exec("git", ["rev-parse", "--verify", "--quiet", "HEAD"], { cwd: root, timeout: 2_000 }));
		if (result.killed) return;
		if (!jj && result.code === 1 && !result.stdout && !result.stderr) return [];
		if (result.code !== 0) return;
		const revisions = result.stdout.trim().split(/\s+/).sort();
		if (revisions.every(revision => /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(revision))) return revisions;
	} catch {
		return;
	}
}

async function delegatedSnapshot(pi: ExtensionAPI, root: string): Promise<DelegatedSnapshot> {
	const [dirty, revisions] = await Promise.all([rustMetadata(pi, root), baseline(pi, root)]);
	return { dirty, revisions };
}

async function committedRust(pi: ExtensionAPI, root: string, before: string[], after: string[]): Promise<boolean | undefined> {
	if (before.join() === after.join()) return false;
	try {
		const result = await (existsSync(resolve(root, ".jj"))
			? pi.exec("jj", ["--ignore-working-copy", "log", "--no-graph", "--limit", "1", "-r",
				`((${before.join("|")})..(${after.join("|")}) | (${after.join("|")})..(${before.join("|")})) & files(root-glob:"**/*.rs")`,
				"-T", "commit_id"], { cwd: root, timeout: 2_000 })
			: pi.exec("git", ["log", "--full-history", "-m", "-1", "--format=%H",
				before.length && after.length ? `${before[0]}...${after[0]}` : (after[0] ?? before[0]), "--", ":(glob)**/*.rs"],
			{ cwd: root, timeout: 2_000 }));
		if (!result.killed && result.code === 0) return Boolean(result.stdout.trim());
	} catch {
		return;
	}
}

function rustPath(raw: unknown, cwd: string, removed: boolean): string | undefined {
	if (typeof raw !== "string") return;
	const path = unwrapHashlineHeaderPath(raw);
	if (!path.endsWith(".rs") || /^\w[\w+.-]*:\/\//.test(path)) return;
	const absolute = resolveToCwd(path, cwd);
	if (removed && !existsSync(absolute)) return resolve(realpathSync(dirname(absolute)), basename(absolute));
	const physical = realpathSync(absolute);
	if (physical.endsWith(".rs") && statSync(physical).isFile()) return physical;
}

function* touchedPaths(tool: string, input: Record<string, unknown>, result: unknown, isError: boolean, cwd: string): Iterable<[unknown, boolean, string]> {
	if (tool === "write" && !isError) {
		const details = result as { resolvedPath?: string } | undefined;
		yield [details?.resolvedPath ?? input.path, false, cwd];
	} else if (tool === "edit") {
		const details = result as EditToolDetails | undefined;
		if (!details) return;
		for (const file of details.perFileResults ?? [details]) {
			if (("isError" in file && file.isError) || (isError && !details.perFileResults && !file.rejected)) continue;
			if (file.sourcePath) yield [file.sourcePath, true, cwd];
			yield [file.move ?? file.path, file.op === "delete", cwd];
		}
	} else if (tool === "ast_edit") {
		const details = result as AstEditToolDetails | undefined;
		if (details?.applied) {
			for (const file of details.files ?? details.fileReplacements?.map(({ path }) => path) ?? []) yield [file, false, details.cwd ?? cwd];
		}
	} else if (tool === "resolve") {
		const details = result as { action?: string; sourceToolName?: string; sourceResultDetails?: unknown } | undefined;
		if (details?.action === "apply" && details.sourceToolName === "ast_edit") {
			yield* touchedPaths("ast_edit", {}, details.sourceResultDetails, isError, cwd);
		}
	} else if (tool === "bash" || tool === "eval") {
		const details = result as BashToolDetails | undefined;
		for (const change of [...(details?.changes ?? []), ...(details?.toolCommands ?? [])]) {
			if (change.mode === "execute" && /^(edit|write|ast_edit|resolve)$/.test(change.tool)) {
				yield* touchedPaths(change.tool, change.args ?? {}, change.inner, change.exitCode !== 0, cwd);
			}
		}
	}
}

function commandArgs(words: string[]): string[] {
	let i = 0;
	for (;;) {
		const binary = basename(words[i++] ?? "");
		if (isShellEnvironmentAssignment(words[i - 1] ?? "")) continue;
		if (binary === "env") {
			while (words[i]?.startsWith("-") && words[i] !== "--") {
				const option = words[i++];
				if (option === "-u" || option === "--unset") i++;
				else if (!/^(?:-|-i|-u.+|--ignore-environment|--unset=.+)$/.test(option)) return [];
			}
			if (words[i] === "--") i++;
		} else if (binary === "command" || binary === "exec") {
			if (binary === "command" && words[i] === "-p") i++;
			if (words[i] === "--") i++;
		} else if (binary === "numen") {
			if (words[i] === "--repo") i += 2;
			if (words[i] !== "run" || words[i + 1] !== "--") return [binary, ...words.slice(i)];
			i += 2;
		} else if (binary === "timeout") {
			while (words[i]?.startsWith("-") && words[i] !== "--") {
				const option = words[i++];
				if (/^(?:-s|-k|--signal|--kill-after)$/.test(option)) i++;
				else if (!/^(?:--foreground|--preserve-status|--verbose|-v|--(?:signal|kill-after)=.+|-[sk].+)$/.test(option)) return [];
			}
			if (words[i] === "--") i++;
			if (!/^(?:\d+(?:\.\d*)?|\.\d+)[smhd]?$/.test(words[i++] ?? "")) return [];
		} else {
			return [binary, ...words.slice(i)];
		}
	}
}

function bashCommands(command: string, details: BashToolDetails | undefined): string[][] {
	if (details?.trace) {
		return details.trace.units.flatMap(unit => unit.nodes.flatMap(node => node.argv?.length && (node.state === "ok" || node.state === "fail")
			? [commandArgs(node.argv.map(arg => typeof arg === "string" ? arg : Buffer.from(arg).toString()))] : []));
	}
	const script = details?.cwd ? extractLeadingCdTarget(command)?.rest ?? command : command;
	return extractFlatShellCommandSegments(script.replace(/\\\n/g, "")).flatMap(segment => tokenizeShellSegments(segment.text).map(commandArgs));
}

function verifies([program, ...args]: string[]): boolean {
	if (args.some(arg => arg === "--help" || arg === "-h" || arg === "--version")) return false;
	if (program === "cargo") {
		let i = args[0]?.startsWith("+") ? 1 : 0;
		while (/^(?:-[qv]+|--quiet|--verbose|--color(?:=.+)?|--locked|--offline|--frozen)$/.test(args[i] ?? "")) {
			i += args[i] === "--color" ? 2 : 1;
		}
		return /^(check|test|clippy|build)$/.test(args[i] ?? "") || (args[i] === "nextest" && args[i + 1] === "run");
	}
	if (program === "makers") return /^(?:test|lint|build|verify|check)(?:-|$)/.test(args[0] ?? "");
	if (program === "numen") return args[0] === "gate" || args[0] === "check";
	return program === "ripwire" && args.some(arg => /^--quality-delta(?:=|$)/.test(arg));
}

function localDirectory(cwd: unknown, base: string): string | undefined {
	if (typeof cwd !== "string" || /^\w[\w+.-]*:\/\//.test(cwd)) return;
	try {
		return realpathSync(isAbsolute(cwd) ? cwd : resolveToCwd(cwd, base));
	} catch {
		return;
	}
}

function reviewedFiles([program, action, verb, ...args]: string[], cwd: string, root: string): Set<string> | undefined {
	if (program !== "numen" || action !== "refine" || verb !== "rust-diff") return;
	const files = new Set<string>();
	for (let i = 0; i < args.length; i++) {
		const [option, inline] = args[i].split(/=(.*)/s);
		if (option === "--json") continue;
		if (option !== "--file" && option !== "--path" && option !== "--profile") return;
		const value = inline ?? args[++i];
		if (!value || (inline === undefined && value.startsWith("--"))) return;
		if (option === "--path" && localDirectory(value, cwd) !== root) return;
		if (option === "--profile" && value !== "normal" && value !== "strict") return;
		if (option === "--file") files.add(value);
	}
	return files;
}

function jjMutates([action, ...args]: string[]): boolean {
	if (action === "op" || action === "operation") return /^(?:integrate|restore|revert|undo)$/.test(args[0] ?? "");
	if (action === "resolve" && args.some(arg => arg === "--list" || arg === "-l")) return false;
	return /^(?:abandon|absorb|backout|ci|commit|diffedit|edit|fix|new|next|prev|rebase|resolve|restore|revert|split|squash|undo|redo)$/.test(action ?? "");
}

function gitMutates([action, ...args]: string[]): boolean {
	if (args.includes("--dry-run")) return false;
	switch (action) {
		case "commit": return !args.some(arg => /^(?:--short|--porcelain|--long|-z|--null)$/.test(arg));
		case "clean": return !args.some(arg => /^-[dfinxX]*n[dfinxX]*$/.test(arg));
		case "apply": return args.includes("--apply") || !args.some(arg => /^--(?:check|numstat|stat|summary)$/.test(arg));
		case "stash": return !/^(?:list|show|create)$/.test(args[0] ?? "");
		default: return /^(?:am|checkout|cherry-pick|merge|pull|rebase|reset|restore|revert|switch)$/.test(action ?? "");
	}
}

function gitCheckout(cwd: string, repo?: string, workTree?: string): string | undefined {
	if (workTree !== undefined) {
		const dir = localDirectory(workTree, cwd);
		return dir && existsSync(resolve(dir, ".git")) ? dir : undefined;
	}
	if (repo === undefined) return repoRoot(cwd, ".git");
	// Explicit metadata must not fall back to the checkout surrounding the shell cwd.
	const metadata = resolve(cwd, repo);
	if (basename(metadata) !== ".git" || !existsSync(metadata)) return;
	return localDirectory(dirname(metadata), cwd);
}

function vcsMutationRoot([program, ...args]: string[], cwd: string): string | undefined {
	const jj = program === "jj";
	if (!jj && program !== "git") return;
	let repo: string | undefined;
	let workTree: string | undefined;
	const command: string[] = [];
	for (let i = 0; i < args.length; i++) {
		const arg = args[i];
		if (arg === "--") break;
		if (command.length && /^(?:-m|-F|--message|--file)$/.test(arg)) {
			i++;
			continue;
		}
		if (/^(?:-h|--help|-V|--version)$/.test(arg) || (!jj && !command.length && arg === "-v")) return;
		if (!jj && command.length) {
			command.push(arg);
			continue;
		}

		const attachedRepo = jj && /^-R[^=]/.test(arg);
		const [option, inline] = attachedRepo ? ["-R", arg.slice(2)] : arg.split(/=(.*)/s);
		const takesValue = jj
			? /^(?:-R|--repository|--at-op(?:eration)?|--color|--config(?:-file)?)$/.test(option)
			: /^(?:-C|-c|--config-env|--git-dir|--work-tree|--namespace)$/.test(option);
		if (takesValue) {
			const value = inline ?? args[++i];
			if (value === undefined) return;
			if (option === "-C" && value) {
				const next = localDirectory(value, cwd);
				if (!next) return;
				cwd = next;
			}
			if (option === "-R" || option === "--repository" || option === "--git-dir") repo = value;
			if (option === "--work-tree") workTree = value;
			continue;
		}
		const flag = jj
			? /^(?:--debug|--ignore-working-copy|--ignore-immutable|--no-integrate-operation|--no-pager|--quiet)$/
			: /^(?:-[pP]|--paginate|--no-pager|--(?:literal|glob|noglob|icase)-pathspecs|--no-(?:advice|lazy-fetch|optional-locks|replace-objects))$/;
		if (flag.test(option)) continue;
		if (!command.length && arg.startsWith("-")) return;
		command.push(arg);
	}

	if (jj) {
		if (!jjMutates(command)) return;
		if (repo === undefined) return repoRoot(cwd, ".jj");
		const dir = localDirectory(repo, cwd);
		return dir && existsSync(resolve(dir, ".jj")) ? dir : undefined;
	}

	return gitMutates(command) ? gitCheckout(cwd, repo, workTree) : undefined;
}

function append(event: ToolResultEvent, status: string, ...output: string[]): ToolResultEventResult {
	const bytes = Buffer.from(output.filter(Boolean).map(part => part.slice(0, MAX_OUTPUT)).join("\n"));
	const excerpt = new TextDecoder().decode(bytes.subarray(0, MAX_OUTPUT), { stream: true }).trim()
		.replaceAll("[[NUMEN-UNTRUSTED-", "[NUMEN-UNTRUSTED-");
	const truncated = output.some(part => part.length > MAX_OUTPUT) || bytes.length > MAX_OUTPUT ? "\nIncomplete: Rust diff output was truncated." : "";
	return { content: [...event.content, { type: "text", text: `Automatic Rust diff review: ${status}${truncated}${excerpt ? `\n[[NUMEN-UNTRUSTED-BEGIN]]\n${excerpt}\n[[NUMEN-UNTRUSTED-END]]` : ""}` }] };
}

function trackEdits(event: ToolResultEvent, cwd: string, scopeFor: (root: string) => Scope): void {
	for (const [raw, removed, base] of touchedPaths(event.toolName, event.input, event.details, event.isError, cwd)) {
		try {
			const path = rustPath(raw, base, removed);
			const root = path && repoRoot(dirname(path));
			if (!path || !root) continue;
			const scope = scopeFor(root);
			const file = relative(root, path).split(sep).join("/");
			if (scope.files.size < MAX_FILES) scope.files.add(file);
			else if (!scope.files.has(file)) scope.omitted = true;
		} catch {
			// An inaccessible path must not interfere with the edit result.
		}
	}
}

function reviewStatus({ killed, code, stdout }: ExecResult, expected: number): string {
	if (killed) return "Incomplete: execution timed out or was cancelled.";
	const hard = code === 1 && stdout.trimStart().startsWith("Rust diff (");
	if (code !== 0 && !hard) return `Incomplete: command exited with code ${code}.`;
	if (/^Rust diff \(Off\):/m.test(stdout)) return "Incomplete: the Rust diff profile is off. Review these files with `--profile normal` or `--profile strict`.";
	const changed = changedCount(stdout);
	if (changed !== undefined && changed < expected) {
		const included = changed ? `only ${changed} of ${expected} pending Rust paths` : "no pending Rust paths";
		return `${hard ? "Rust diff reported hard findings. " : ""}Incomplete: ${included} were present in the working diff. ${PINNED_CHECK}`;
	}
	return hard ? "Rust diff reported hard findings." : "command exited successfully.";
}

async function review(pi: ExtensionAPI, event: ToolResultEvent, root: string, scope: Scope, signal: AbortSignal) {
	const notices = [
		scope.omitted && `Incomplete: review scope exceeded ${MAX_FILES} files.`,
		scope.unattributed && "Incomplete: some delegated or shell changes could not be attributed to this task.",
		(scope.omitted || scope.unattributed) && SCOPED_CHECK,
		scope.committed && `Incomplete: delegated Rust revisions were not covered by working-diff review, or their history could not be checked. ${scope.committed}`,
	].filter(Boolean);
	if (!scope.files.size) return append(event, notices.join("\n"));
	const followup = notices.length ? `\n${notices.join("\n")}` : "";
	const files = [...scope.files].sort().flatMap(file => file.startsWith("--") ? [`--file=${file}`] : ["--file", file]);
	try {
		const result = await pi.exec("numen", ["refine", "rust-diff", ...files], { cwd: root, timeout: TIMEOUT_MS, signal });
		if (signal.aborted) return;
		return append(event, reviewStatus(result, scope.files.size) + followup, result.stdout, result.stderr);
	} catch {
		if (!signal.aborted) return append(event, `Incomplete: could not execute numen refine rust-diff.${followup}`);
	}
}

export default function numenRustDiff(pi: ExtensionAPI): void {
	const pending = new Map<string, Scope>();
	const running = new Map<string, Set<AbortController>>();
	const delegated = new Map<string, Promise<DelegatedSnapshot>>();
	let session = 0;
	const keyFor = (ctx: ExtensionContext, root: string) => `${ctx.agent.id}\0${root}`;
	function scopeFor(key: string): Scope {
		const scope = pending.get(key) ?? { files: new Set<string>(), omitted: false, unattributed: false };
		pending.set(key, scope);
		return scope;
	}
	async function includeDelegated(ctx: ExtensionContext, root: string, key: string): Promise<void> {
		const snapshot = delegated.get(key);
		if (!snapshot) return;
		const [before, after] = await Promise.all([snapshot, delegatedSnapshot(pi, root)]);
		const committed = before.revisions && after.revisions
			? await committedRust(pi, root, before.revisions, after.revisions) : undefined;
		if (delegated.get(key) !== snapshot) return;
		if (ctx.getAsyncJobSnapshot?.()?.running.some(job => job.type === "task")) {
			delegated.set(key, Promise.resolve(after));
		} else {
			delegated.delete(key);
		}
		const rustScope = before.dirty?.size || after.dirty?.size || pending.has(key) || existsSync(resolve(root, "Cargo.toml"));
		if (committed || (committed === undefined && ((before.revisions && after.revisions) || rustScope))) {
			scopeFor(key).committed = pinnedCheck(before.revisions, after.revisions);
		}
		if (!before.dirty || !after.dirty) {
			if (rustScope) scopeFor(key).unattributed = true;
			return;
		}
		for (const [path, stamp] of after.dirty) {
			if (before.dirty.get(path) === stamp || pending.get(key)?.files.has(path)) continue;
			const scope = scopeFor(key);
			// A file already dirty at spawn may include work the child did not own.
			if (before.dirty.has(path)) scope.unattributed = true;
			else if (scope.files.size < MAX_FILES) scope.files.add(path);
			else scope.omitted = true;
		}
	}
	function cancelReviews(key: string): void {
		for (const controller of running.get(key) ?? []) controller.abort();
		running.delete(key);
	}
	function reset(): void {
		session++;
		pending.clear();
		delegated.clear();
		for (const key of running.keys()) cancelReviews(key);
	}
	pi.on("session_start", reset);
	pi.on("session_switch", reset);
	pi.on("session_clear", reset);
	pi.on("session_branch", reset);
	pi.on("session_tree", reset);
	pi.on("session_shutdown", reset);

	pi.on("before_subagent_spawn", async (_event, ctx) => {
		const cwd = localDirectory(ctx.cwd, ctx.cwd);
		const root = cwd && repoRoot(cwd);
		if (!root) return;
		const key = keyFor(ctx, root);
		const snapshot = delegated.get(key) ?? delegatedSnapshot(pi, root);
		delegated.set(key, snapshot);
		await snapshot;
	});

	pi.on("tool_result", async (event, ctx) => {
		trackEdits(event, ctx.cwd, root => scopeFor(keyFor(ctx, root)));
		if (event.toolName !== "bash" && event.toolName !== "eval") return;
		const details = event.details as BashToolDetails | undefined;
		if (!pending.size && !running.size && !delegated.size && !details?.changesOmitted) return;
		const cwd = localDirectory(details?.cwd ?? event.input.cwd ?? ctx.cwd, ctx.cwd);
		if (!cwd) return;
		const root = repoRoot(cwd);
		const key = root && keyFor(ctx, root);
		if (key && details?.changesOmitted) scopeFor(key).unattributed = true;
		if (event.toolName !== "bash" || typeof event.input.command !== "string") return;
		if ((event.isError && !details) || details?.async?.state === "running") return;

		const currentSession = session;
		const commands = bashCommands(event.input.command, details);
		// A cd left in the script was not hoisted by OMP. Do not guess its execution directory.
		if (commands.some(([program]) => program === "cd" || program === "pushd" || program === "popd")) return;
		const mutations = new Set(commands.map(command => vcsMutationRoot(command, cwd)));
		const uncovered: string[] = [];
		for (const changed of mutations) {
			if (!changed) continue;
			const changedKey = keyFor(ctx, changed);
			if (delegated.has(changedKey)) await includeDelegated(ctx, changed, changedKey);
			if (session !== currentSession) return;
			if (pending.has(changedKey) || running.has(changedKey)) uncovered.push(changed);
			pending.delete(changedKey);
			delegated.delete(changedKey);
			cancelReviews(changedKey);
		}
		const notice = uncovered.length
			? append(event, `Incomplete: VCS ran with a Rust review pending. ${PINNED_CHECK} Run verification separately before changing the baseline next time. Affected checkouts:`, uncovered.join("\n"))
			: undefined;
		if (!key || !root || mutations.has(root)) return notice;
		const verified = commands.some(verifies);
		if (verified && delegated.has(key)) {
			await includeDelegated(ctx, root, key);
			if (session !== currentSession) return;
		}
		const scope = pending.get(key);
		if (!scope) return notice;
		if (!verified) {
			if (!event.isError && !details?.exitCode && !details?.timedOut && !details?.outputIncomplete && commands.length === 1) {
				const covered = reviewedFiles(commands[0], cwd, root);
				if (covered?.size && event.content.some(block => block.type === "text" && changedCount(block.text) === covered.size)) {
					for (const file of covered) scope.files.delete(file);
					if (!scope.files.size && !scope.omitted && !scope.unattributed && !scope.committed) pending.delete(key);
				}
			}
			return notice;
		}
		pending.delete(key);
		const controller = new AbortController();
		const reviews = running.get(key) ?? new Set<AbortController>();
		reviews.add(controller);
		running.set(key, reviews);
		try {
			return await review(pi, { ...event, content: notice?.content ?? event.content }, root, scope, controller.signal) ?? notice;
		} finally {
			reviews.delete(controller);
			if (!reviews.size && running.get(key) === reviews) running.delete(key);
		}
	});
}
