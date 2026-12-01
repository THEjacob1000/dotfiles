// generated-by: numen-sync
import { realpathSync, statSync } from "node:fs";
import { isAbsolute } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@oh-my-pi/pi-coding-agent";

interface Target {
	task: string;
	workspace: string;
	remote: string;
	bookmark: string;
}

interface Entry extends Target {
	gitDir: string;
	identity: string;
	url: string;
	destination: string;
}

interface Batch {
	session: string;
	cwd: string;
	jj: string;
	git: string;
	exec: ExtensionAPI["exec"];
	lifetime: AbortController;
	remaining?: Map<string, Entry>;
	busy: boolean;
}

const host = "(?<host>[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*)";
const path = "(?<path>[A-Za-z0-9_][A-Za-z0-9._-]*(?:/[A-Za-z0-9_][A-Za-z0-9._-]*)*)";
const sshUser = "(?:[A-Za-z0-9_][A-Za-z0-9_.-]*@)?";
const uriRemote = new RegExp(`^(?:https://|ssh://${sshUser})${host}(?::(?<port>[0-9]{1,5}))?/${path}$`);
const scpRemote = new RegExp(`^${sshUser}${host}:/?${path}$`);
const branch = /^[A-Za-z0-9_][A-Za-z0-9_.-]*(?:\/[A-Za-z0-9_][A-Za-z0-9_.-]*)*$/;
// JJ delegates transport to Git, whose config can add refs, recurse, or override the receiver.
const unsafeGitConfig = "^(push\\.(followtags|recursesubmodules|pushoption)|submodule\\.recurse|remote\\..*\\.(mirror|vcs|receivepack))$";
const bookmarkTarget = 'if(present, if(conflict, "conflict", normal_target.commit_id()) ++ "\\n")';
const commitId = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

function destination(url: string): string | undefined {
	if (url.length > 2048) return;
	const parts = (uriRemote.exec(url) ?? scpRemote.exec(url))?.groups;
	if (!parts || (parts.port && (Number(parts.port) < 1 || Number(parts.port) > 65535))) return;
	return `${parts.host.toLowerCase()}/${parts.path.replace(/\.git$/, "")}`;
}

function withNoHttpRedirects(url: string, command: string, args: string[]): [string, string[]] {
	if (!url.startsWith("https://")) return [command, args];
	const count = process.env.GIT_CONFIG_COUNT ?? "0";
	const env = Bun.which("env");
	if (!env || !/^[0-9]{1,3}$/.test(count) || process.env.GIT_CONFIG_PARAMETERS) {
		throw new Error("Batch push cannot pin the HTTPS transport settings; use ordinary interactive confirmation instead.");
	}
	const index = Number(count);
	return [env, [`GIT_CONFIG_COUNT=${index + 1}`, `GIT_CONFIG_KEY_${index}=http.${url}.followRedirects`,
		`GIT_CONFIG_VALUE_${index}=false`, command, ...args]];
}

function identity(path: string): string {
	const canonical = realpathSync(path);
	const stat = statSync(canonical, { bigint: true });
	if (!stat.isDirectory()) throw new Error("Batch push paths must be directories.");
	return `${canonical}\0${stat.dev}:${stat.ino}`;
}

function parentSession(ctx: ExtensionContext): string {
	if (ctx.mode !== "tui" || !ctx.hasUI || ctx.toolContext?.hasUI !== true) {
		throw new Error("Batch pushes require the interactive parent session.");
	}
	return ctx.sessionManager.getSessionId();
}

function reply(text: string) {
	return { content: [{ type: "text" as const, text }] };
}

async function readCommand(batch: Batch, command: "jj" | "git", cwd: string, args: string[], signal: AbortSignal): Promise<string> {
	signal.throwIfAborted();
	const result = await batch.exec(batch[command], args, { cwd, signal, timeout: 5000 });
	if (result.killed || result.code !== 0) throw new Error(`Could not verify the batch push destination (${command}).`);
	return result.stdout.replace(/\n$/, "");
}

async function resolveTarget(batch: Batch, row: Target, signal: AbortSignal): Promise<Entry> {
	const { workspace, remote } = row;
	const workspaceIdentity = identity(workspace);
	const root = await readCommand(batch, "jj", workspace, ["--ignore-working-copy", "root"], signal);
	if (workspace !== root || workspace !== realpathSync(root)) {
		throw new Error(`${row.task}: workspace must be the absolute, canonical JJ workspace root.`);
	}
	const gitDir = await readCommand(batch, "jj", workspace, ["--ignore-working-copy", "git", "root"], signal);
	const gitIdentity = identity(gitDir);
	const url = await readCommand(batch, "git", workspace, [`--git-dir=${gitDir}`, "remote", "get-url", "--push", "--all", remote], signal);
	const endpoint = destination(url);
	if (!endpoint) throw new Error(`${row.task}: a single credential-free HTTPS or standard SSH push URL is required.`);
	return { ...row, gitDir, url, destination: `${endpoint}\0${row.bookmark}`, identity: `${workspaceIdentity}\0${gitIdentity}` };
}

async function resolveManifest(batch: Batch, rows: Target[], signal: AbortSignal): Promise<Map<string, Entry>> {
	if (new Set(rows.map(row => row.task)).size !== rows.length) throw new Error("Batch task names must be unique.");
	const entries = new Map<string, Entry>();
	const destinations = new Set<string>();
	for (const row of rows) {
		const entry = await resolveTarget(batch, row, signal);
		if (destinations.has(entry.destination)) throw new Error("Batch destinations must be unique.");
		destinations.add(entry.destination);
		entries.set(row.task, entry);
	}
	return entries;
}

async function checkGitConfig(batch: Batch, row: Entry, signal: AbortSignal): Promise<void> {
	if (process.env.GIT_CONFIG) throw new Error(`${row.task}: GIT_CONFIG makes Git transport verification ambiguous.`);
	signal.throwIfAborted();
	const result = await batch.exec(batch.git, [`--git-dir=${row.gitDir}`, "config", "--get-regexp", unsafeGitConfig], {
		cwd: row.workspace, signal, timeout: 5000,
	});
	if (!result.killed && result.code === 1 && !result.stdout) return; // No matches.
	if (!result.killed && result.code === 0 && result.stdout.trimEnd().split("\n").every(line =>
		/^(?:push\.recursesubmodules (?:no|false)|(?:push\.followtags|submodule\.recurse|remote\..*\.mirror) (?:false|no|off|0))$/i.test(line),
	)) return;
	throw new Error(`${row.task}: Git config could not be verified for a single-ref push. Use ordinary interactive confirmation instead.`);
}

async function verifiedPushArgs(batch: Batch, row: Entry, signal: AbortSignal): Promise<[string, string[]]> {
	const { task, workspace, bookmark, remote } = row;
	const op = await readCommand(batch, "jj", workspace, ["--at-operation=@", "op", "log", "--limit=1", "--no-graph", "-T", "id"], signal);
	if (!/^[0-9a-f]{128}$/.test(op)) throw new Error(`${task}: could not pin the JJ operation.`);
	// Pin the operation so a concurrently deleted local bookmark cannot become a remote deletion.
	const pinned = `--at-operation=${op}`;
	const exact = `exact:${bookmark}`;
	const commit = await readCommand(batch, "jj", workspace, [pinned, "bookmark", "list", exact, "-T", `if(!remote, ${bookmarkTarget})`], signal);
	if (!commitId.test(commit)) throw new Error(`${task}: the local bookmark is absent or conflicted.`);
	const previous = await readCommand(batch, "jj", workspace, [pinned, "bookmark", "list", "--all-remotes", exact,
		"-T", `if(remote == ${JSON.stringify(remote)}, ${bookmarkTarget})`], signal);
	if (previous && !commitId.test(previous)) throw new Error(`${task}: the remote bookmark has a conflict or an ambiguous target.`);
	if (previous && previous !== commit) {
		const range = `ancestors(commit_id(${commit})) & commit_id(${previous})`;
		const ancestor = await readCommand(batch, "jj", workspace, [pinned, "log", "--no-graph", "-r", range, "-T", "commit_id"], signal);
		if (ancestor !== previous) throw new Error(`${task}: batch pushes can only create a branch or fast-forward its leased target.`);
	}
	const sign = await readCommand(batch, "jj", workspace, [pinned, "config", "get", "revsets.git-sign-on-push"], signal);
	if (sign !== "none()") throw new Error(`${task}: push-time signing may change the verified commit. Use ordinary interactive confirmation instead.`);
	const current = await resolveTarget(batch, row, signal);
	if (current.identity !== row.identity || current.url !== row.url) throw new Error(`${task}: the workspace, repository, or push URL changed since approval.`);
	await checkGitConfig(batch, current, signal);
	// JJ passes an exact lease for the remote target checked above.
	return withNoHttpRedirects(current.url, batch.jj, [pinned, "--config", `git.executable-path=${JSON.stringify(batch.git)}`,
		'--config=revsets.git-sign-on-push="none()"', "git", "push", `--remote=exact:${remote}`, `--bookmark=${exact}`]);
}

async function reviewManifest(ctx: ExtensionContext, entries: Map<string, Entry>, signal: AbortSignal): Promise<boolean> {
	const viewport = new AbortController();
	const cancellation = AbortSignal.any([signal, viewport.signal]);
	const resized = () => viewport.abort(new Error("Terminal resized during batch review; request approval again."));
	process.stdout.on("resize", resized);
	try {
		let page = 0;
		for (const row of entries.values()) {
			const title = ++page === entries.size ? `Approve all ${entries.size} pushes?` : `Review batch push ${page}/${entries.size}; continue?`;
			const details = [row.task, JSON.stringify(row.workspace), `${row.remote}: ${row.url}`, `refs/heads/${row.bookmark}`];
			// The native picker also needs space for its frame, choices, help and session chrome.
			const fits = () => (process.stdout.rows ?? 0) >= 24 &&
				[title, ...details].every(line => line.length <= (process.stdout.columns ?? 0) - 12);
			const clipped = `${row.task}: the complete approval page does not fit. Enlarge the terminal or use one-off confirmation.`;
			if (!fits()) throw new Error(clipped);
			// OMP's selector can accept answers from collab guests; confirmation is local.
			const confirmed = await ctx.ui.confirm(title, details.join("\n"), { initialIndex: 1, signal: cancellation });
			cancellation.throwIfAborted();
			if (!fits()) throw new Error(clipped);
			if (confirmed !== true) return false;
		}
		return true;
	} finally {
		process.stdout.off("resize", resized);
	}
}

export default function pushBatch(pi: ExtensionAPI): void {
	const { zod: z } = pi;
	const taskId = z.string().max(80).regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/);
	const target = z.object({
		task: taskId,
		workspace: z.string().max(4096).regex(/^[\x20-\x7e]+$/).refine(isAbsolute),
		remote: z.string().max(80).regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/),
		bookmark: z.string().max(200).regex(branch).refine(name =>
			name !== "HEAD" && !name.includes("..") && !name.endsWith(".") && !name.split("/").some(part => part.endsWith(".lock"))),
	}).strict();
	const manifest = z.object({ entries: z.array(target).min(2).max(8) }).strict();
	const selection = z.object({ task: taskId }).strict();
	let active: Batch | undefined;

	function revoke(): void {
		const batch = active;
		active = undefined;
		batch?.lifetime.abort();
	}

	function requireLive(batch: Batch, ctx: ExtensionContext, signal: AbortSignal): void {
		if (active !== batch || signal.aborted || batch.session !== parentSession(ctx) || batch.cwd !== identity(ctx.cwd)) {
			throw new Error("Batch push approval ended, was cancelled, or belongs to another session or working directory.");
		}
	}

	pi.on("session_switch", revoke);
	pi.on("session_shutdown", revoke);
	pi.on("session_clear", revoke);
	pi.on("session_branch", revoke);
	pi.on("session_tree", revoke);
	pi.on("goal_updated", ({ goal }) => {
		if (!goal || goal.status === "complete" || goal.status === "dropped") revoke();
	});
	pi.registerCommand("revoke-push-batch", {
		description: "Revoke the active batch's unused push approvals and request cancellation of any in-flight push.",
		handler: async (_args, ctx) => {
			if (!active || active.session !== ctx.sessionManager.getSessionId()) {
				ctx.ui.notify("No push batch is active.", "info");
				return;
			}
			const busy = active.busy;
			revoke();
			ctx.ui.notify(busy ? "Push batch revoked. An in-flight push may have reached the remote." : "Push batch revoked.", "info");
		},
	});

	pi.registerTool({
		name: "request_push_batch", label: "Approve push batch",
		description: "Only when the user explicitly requests multiple pushes: ask the interactive parent once to approve 2–8 named tasks. Each row uses one absolute JJ workspace root, one configured HTTPS or SSH remote, and one bookmark (same remote branch name). List the complete batch before asking; never infer authority from chat. The bookmark need not exist yet. Ordinary pushes still require separate confirmation.",
		parameters: manifest,
		async execute(_id, input, signal, _update, ctx) {
			const session = parentSession(ctx);
			if (active) throw new Error("A push batch is already pending or active; close it before requesting another.");
			const { entries } = manifest.parse(input);
			const jj = Bun.which("jj"), git = Bun.which("git");
			if (!jj || !git) throw new Error("Batch pushes require both jj and git on PATH.");
			const batch: Batch = { session, jj, git, cwd: identity(ctx.cwd), exec: pi.exec.bind(pi), lifetime: new AbortController(), busy: false };
			const cancellation = signal ? AbortSignal.any([signal, batch.lifetime.signal]) : batch.lifetime.signal;
			active = batch;
			try {
				const resolved = await resolveManifest(batch, entries, cancellation);
				requireLive(batch, ctx, cancellation);
				const approved = await reviewManifest(ctx, resolved, cancellation);
				requireLive(batch, ctx, cancellation);
				if (approved !== true) throw new Error("No affirmative confirmation was received for this batch.");
				batch.remaining = resolved;
				return reply(`Approved ${resolved.size} push attempts. Use push_batch_entry with the exact task name after verification; use close_push_batch when the work is complete.`);
			} finally {
				if (active === batch && !batch.remaining) revoke();
			}
		},
	});

	pi.registerTool({
		name: "push_batch_entry", label: "Push approved batch entry",
		description: "Spend one approved batch attempt by task name. Pushes the approved JJ bookmark to its approved remote branch. Call only after that task is ready to publish. Failure or cancellation after spending never restores the attempt; check the remote before retrying via ordinary confirmation.",
		parameters: selection,
		async execute(_id, input, signal, _update, ctx) {
			const session = parentSession(ctx);
			const { task } = selection.parse(input);
			const batch = active, remaining = batch?.remaining, row = remaining?.get(task);
			if (!batch || batch.session !== session || !remaining || !row) throw new Error("No unused batch approval for this task in this session.");
			if (batch.busy) throw new Error("Another batch push is in flight. Wait for its result before spending this entry.");
			const cancellation = signal ? AbortSignal.any([signal, batch.lifetime.signal]) : batch.lifetime.signal;
			requireLive(batch, ctx, cancellation);
			remaining.delete(task);
			batch.busy = true;
			try {
				const [command, argv] = await verifiedPushArgs(batch, row, cancellation);
				requireLive(batch, ctx, cancellation);
				const result = await batch.exec(command, argv, {
					cwd: row.workspace, signal: cancellation, timeout: 120_000,
				});
				if (result.killed || cancellation.aborted) throw new Error(`${task}: push interrupted. The attempt was spent; check the remote before retrying.`);
				if (result.code !== 0) throw new Error(`${task}: push failed. The attempt was spent.\n${result.stderr || result.stdout}`);
				return reply(`${task}: push completed. ${remaining.size} batch attempts remain.\n${result.stdout || result.stderr}`);
			} finally {
				batch.busy = false;
				if (active === batch && !remaining.size) revoke();
			}
		},
	});

	pi.registerTool({
		name: "close_push_batch", label: "Close push batch",
		description: "End the push batch when its work is complete or abandoned, even if it has unused attempts. This never grants permission.",
		parameters: z.object({}).strict(),
		async execute(_id, _input, _signal, _update, ctx) {
			const session = parentSession(ctx);
			if (!active || active.session !== session) return reply("No push batch is active in this session.");
			const busy = active.busy;
			revoke();
			return reply(busy ? "Push batch closed. An in-flight push may have reached the remote." : "Push batch closed.");
		},
	});
}
