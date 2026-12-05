// generated-by: numen-sync
/**
 * Where workflows live: saved scripts (project `.omp/workflows/`, personal
 * `<agent dir>/workflows/`), per-run directories, and remembered approvals.
 */
// Bun has no lstat: Bun.file().stat() follows symlinks, and the save refusal needs the link itself.
import { lstat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { parseScript, type WorkflowMeta } from "./script";

export interface SavedWorkflow {
	meta: WorkflowMeta;
	path: string;
	source: string;
	scope: "project" | "personal";
}

export const agentDir = (): string => Bun.env.PI_CODING_AGENT_DIR ?? join(Bun.env.HOME ?? "~", ".omp", "agent");
export const personalDir = (): string => join(agentDir(), "workflows");
export const runsDir = (sessionId: string): string => join(agentDir(), "workflow-runs", sessionId);

const isDir = (path: string): Promise<boolean> => Bun.file(path).stat().then(s => s.isDirectory(), () => false);
const isLink = (path: string): Promise<boolean> => lstat(path).then(s => s.isSymbolicLink(), () => false);

/** Repository root for `cwd` (nearest `.jj` or `.git`), else `cwd` itself. */
export async function repoRoot(cwd: string): Promise<string> {
	for (let dir = resolve(cwd); ; dir = dirname(dir)) {
		if (await isDir(join(dir, ".jj")) || await Bun.file(join(dir, ".git")).stat().then(() => true, () => false)) return dir;
		if (dirname(dir) === dir) return resolve(cwd);
	}
}

/** Every `.omp/workflows` from `cwd` up to the repository root, closest first. */
async function projectDirs(cwd: string): Promise<string[]> {
	const root = await repoRoot(cwd);
	const dirs: string[] = [];
	for (let dir = resolve(cwd); ; dir = dirname(dir)) {
		dirs.push(join(dir, ".omp", "workflows"));
		if (dir === root || dirname(dir) === dir) return dirs;
	}
}

async function scan(dir: string, scope: SavedWorkflow["scope"], into: Map<string, SavedWorkflow>): Promise<void> {
	if (!await isDir(dir)) return;
	const files = [...new Bun.Glob("*.js").scanSync({ cwd: dir })].sort();
	for (const file of files) {
		const path = join(dir, file);
		try {
			const source = await Bun.file(path).text();
			const { meta } = parseScript(source);
			if (meta && !into.has(meta.name)) into.set(meta.name, { meta, path, source, scope });
		} catch { /* an unparsable script is not offered as a command */ }
	}
}

/** Saved workflows by name: the closest project copy wins, then personal. */
export async function discover(cwd: string): Promise<Map<string, SavedWorkflow>> {
	const found = new Map<string, SavedWorkflow>();
	for (const dir of await projectDirs(cwd)) await scan(dir, "project", found);
	await scan(personalDir(), "personal", found);
	return found;
}

/** Saves `source` as `<name>.js`, refusing to write through a symlink. Returns the path. */
export async function save(cwd: string, scope: SavedWorkflow["scope"], name: string, source: string): Promise<string> {
	let dir = personalDir();
	if (scope === "project") {
		const dirs = await projectDirs(cwd);
		const existing = [];
		for (const d of dirs) if (await isDir(d)) existing.push(d);
		dir = existing[0] ?? join(await repoRoot(cwd), ".omp", "workflows");
		for (const p of [dirname(dir), dir]) if (await isLink(p)) throw new Error(`refusing to save through symlink ${p}`);
	}
	const path = join(dir, `${name}.js`);
	if (await isLink(path)) throw new Error(`refusing to save through symlink ${path}`);
	await Bun.write(path, source);
	return path;
}

const approvalsFile = () => Bun.file(join(personalDir(), "approvals.json"));

/** Repo root → approved `<name>:<sha256 of source>` keys; editing a script asks again. */
async function approvals(): Promise<Record<string, string[]>> {
	const value: unknown = await approvalsFile().json().catch(() => ({}));
	return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, string[]> : {}; // own file, written below
}

const approvalKey = (name: string, source: string): string => `${name}:${new Bun.CryptoHasher("sha256").update(source).digest("hex")}`;

export async function isApproved(cwd: string, name: string, source: string): Promise<boolean> {
	return (await approvals())[await repoRoot(cwd)]?.includes(approvalKey(name, source)) ?? false;
}

export async function approve(cwd: string, name: string, source: string): Promise<void> {
	const all = await approvals();
	const root = await repoRoot(cwd);
	const key = approvalKey(name, source);
	all[root] = [...(all[root] ?? []).filter(k => !k.startsWith(`${name}:`)), key];
	await Bun.write(approvalsFile(), JSON.stringify(all, null, "\t"));
}
