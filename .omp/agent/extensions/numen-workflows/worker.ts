// generated-by: numen-sync
/**
 * One workflow agent attempt: a headless `omp -p --mode json` process whose
 * event stream reports tool calls, usage and the final reply. The process is
 * a full OMP session, so it uses the operator's config, model routing,
 * extensions and tool policy, and persists its transcript under the run.
 */

export interface AgentSpec {
	prompt: string;
	cwd: string;
	sessionDir: string;
	/** Config overlay applied to every worker (disables the advisor). */
	overlay: string;
	model?: string;
	effort?: string;
	tools?: string[];
	system?: string;
}

export interface AgentEvents {
	onTool(name: string, args: string, state: "running" | "done" | "error"): void;
	onUsage(tokens: number, cost: number): void;
	onSession(file: string): void;
	onModel(model: string): void;
}

export class AttemptError extends Error {
	constructor(readonly reason: "stalled" | "failed" | "stopped", message: string) {
		super(message);
	}
}

export type Launcher = (spec: AgentSpec, signal: AbortSignal, events: AgentEvents, stallMs: number) => Promise<string>;

const record = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function assistantText(message: Record<string, unknown>): string {
	const content = Array.isArray(message.content) ? message.content : [];
	return content.map(b => (record(b) && b.type === "text" && typeof b.text === "string" ? b.text : "")).join("");
}

/**
 * Linux caps one argv element at MAX_ARG_STRLEN (32 pages, terminating NUL included); a longer one makes
 * spawn fail with E2BIG. A prompt that fits stays positional, where omp can select a `/skill:` command
 * from it. A longer one goes on stdin, which omp sends to the model as plain text and never dispatches
 * as a skill.
 */
const MAX_ARG_BYTES = 32 * 4096 - 1;

export function workerArgv(spec: AgentSpec, promptOnArgv: boolean): string[] {
	const argv = [Bun.env.NUMEN_WORKFLOW_OMP ?? "omp", "-p", "--mode", "json", "--no-title",
		"--session-dir", spec.sessionDir, "--config", spec.overlay, "--cwd", spec.cwd];
	if (spec.model) argv.push("--model", spec.model);
	if (spec.effort) argv.push("--thinking", spec.effort);
	if (spec.tools) argv.push("--tools", spec.tools.join(","));
	if (spec.system) argv.push("--append-system-prompt", spec.system);
	if (promptOnArgv) argv.push(spec.prompt);
	return argv;
}

/** Runs one attempt and resolves its final reply text. */
export const launchAgent: Launcher = async (spec, signal, events, stallMs) => {
	const promptOnArgv = Buffer.byteLength(spec.prompt) <= MAX_ARG_BYTES;
	const stallNotice = `This attempt stops after ${stallMs / 1000} seconds without progress while no tool is running.`;
	const system = spec.system ? `${spec.system}\n\n${stallNotice}` : stallNotice;
	const child = Bun.spawn(workerArgv({ ...spec, system }, promptOnArgv), {
		cwd: spec.cwd, stdin: promptOnArgv ? "ignore" : new Blob([spec.prompt]),
		stdout: "pipe", stderr: "pipe", env: { ...Bun.env, NUMEN_WORKFLOW_WORKER: "1" },
	});
	// Killing omp leaves any grandchild holding the pipe open, so stopping also cancels the read.
	const reader = child.stdout.getReader();
	const halt = () => { child.kill(); reader.cancel().catch(() => {}); };
	let running = 0;
	let stalled = false;
	let timer: Timer | undefined;
	const arm = () => {
		clearTimeout(timer);
		if (running === 0) timer = setTimeout(() => { stalled = true; halt(); }, stallMs);
	};
	signal.addEventListener("abort", halt, { once: true });
	let reply = "";
	let error: string | undefined;
	// Keep only stderr's tail; a grandchild can hold the pipe open, so the reader is cancelled on exit.
	const errors = child.stderr.getReader();
	let errorTail = "";
	const stderr = (async () => {
		const decoder = new TextDecoder();
		for (let chunk = await errors.read(); !chunk.done; chunk = await errors.read())
			errorTail = (errorTail + decoder.decode(chunk.value, { stream: true })).slice(-4096);
	})().catch(() => {});
	try {
		arm();
		const decoder = new TextDecoder();
		let buffer = "";
		for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
			buffer += decoder.decode(chunk.value, { stream: true });
			let newline: number;
			while ((newline = buffer.indexOf("\n")) >= 0) {
				const line = buffer.slice(0, newline);
				buffer = buffer.slice(newline + 1);
				let event: unknown;
				try { event = JSON.parse(line); } catch { continue; }
				if (!record(event)) continue;
				switch (event.type) {
					case "session":
						if (typeof event.id === "string") events.onSession(event.id);
						break;
					case "tool_execution_start":
						running++;
						events.onTool(String(event.toolName), JSON.stringify(event.args ?? {}).slice(0, 400), "running");
						break;
					case "tool_execution_end":
						running = Math.max(0, running - 1);
						events.onTool(String(event.toolName), "", event.isError ? "error" : "done");
						break;
					case "message_end": {
						const message = event.message;
						if (!record(message) || message.role !== "assistant") break;
						const usage = record(message.usage) ? message.usage : {};
						const cost = record(usage.cost) ? Number(usage.cost.total ?? 0) : 0;
						events.onUsage(Number(usage.totalTokens ?? 0), cost);
						if (typeof message.model === "string") events.onModel(message.model);
						if (message.stopReason === "error" || message.stopReason === "aborted")
							error = String(message.errorMessage ?? message.stopReason);
						else {
							const text = assistantText(message);
							if (text) { reply = text; error = undefined; }
						}
						break;
					}
				}
				arm();
			}
		}
		const code = await child.exited;
		if (signal.aborted) throw new AttemptError("stopped", "agent stopped");
		if (stalled) throw new AttemptError("stalled", `no output for ${Math.round(stallMs / 1000)}s`);
		if (code !== 0 || error) {
			await Promise.race([stderr, Bun.sleep(1000)]);
			throw new AttemptError("failed", error ?? (errorTail.trim().split("\n").at(-1) || `omp exited ${code}`));
		}
		return reply;
	} finally {
		clearTimeout(timer);
		signal.removeEventListener("abort", halt);
		child.kill();
		errors.cancel().catch(() => {});
	}
};
