// generated-by: numen-sync
/**
 * The workflow runtime: runs a script body on its own terminable thread
 * (`script-worker.ts`), runs the agents it asks for under a concurrency cap,
 * journals every agent, and replays a relaunched run from that journal.
 */
import { join, resolve } from "node:path";
import { checkSchema, extractJson, type JsonSchema, schemaInstruction, validate } from "./schema";
import type { WorkflowMeta } from "./script";
import type { FromScript, ToScript } from "./script-worker";
import { AttemptError, type Launcher } from "./worker";

export const MAX_AGENT_CALLS = 1000;
const MAX_RESTARTS = 5;
const MAX_STRUCTURED_ATTEMPTS = Number(Bun.env.MAX_STRUCTURED_OUTPUT_RETRIES) || 5;

export type AgentStatus = "queued" | "running" | "done" | "cached" | "failed" | "stopped";
export type RunStatus = "running" | "paused" | "completed" | "failed" | "stopped";

export interface ToolCall { name: string; args: string; state: "running" | "done" | "error" }

export interface AgentRecord {
	index: number;
	label: string;
	phase: string;
	prompt: string;
	/** Prompt plus every option that shapes the agent's work; replay matches on it. */
	hash: string;
	status: AgentStatus;
	result?: unknown;
	error?: string;
	attempt: number;
	tokens: number;
	cost: number;
	tools: ToolCall[];
	sessionId?: string;
	model?: string;
	startedAt?: number;
	endedAt?: number;
}

export interface RunState {
	id: string;
	name: string;
	description: string;
	cwd: string;
	scriptPath: string;
	args: unknown;
	status: RunStatus;
	phases: string[];
	logs: string[];
	agents: AgentRecord[];
	result?: unknown;
	error?: string;
	startedAt: number;
	endedAt?: number;
}

export interface RunOptions {
	id: string;
	dir: string;
	cwd: string;
	scriptPath: string;
	meta: WorkflowMeta;
	body: string;
	args: unknown;
	/** Journal of an earlier run of this script; completed agents with the same hash replay from it. */
	prior?: AgentRecord[];
	launcher: Launcher;
	maxConcurrent: number;
	stallMs: number;
	now: () => number;
	onChange: (run: WorkflowRun) => void;
}

interface AgentOptions {
	label?: string;
	schema?: JsonSchema;
	model?: string;
	effort?: string;
	tools?: string[];
	system?: string;
	cwd?: string;
	stallMs?: number;
}

class StopSignal extends Error {
	constructor() { super("workflow stopped"); }
}

const str = (v: unknown, name: string): string | undefined => {
	if (v === undefined) return undefined;
	if (typeof v !== "string") throw new TypeError(`agent option ${name} must be a string`);
	return v;
};

function agentOptions(raw: unknown): AgentOptions {
	if (raw === undefined || raw === null) return {};
	if (typeof raw !== "object" || Array.isArray(raw)) throw new TypeError("agent options must be an object");
	const o = raw as Record<string, unknown>; // shape checked field by field below
	if (o.tools !== undefined && !(Array.isArray(o.tools) && o.tools.every(t => typeof t === "string"))) throw new TypeError("agent option tools must be string[]");
	if (o.stallMs !== undefined && !(typeof o.stallMs === "number" && o.stallMs > 0)) throw new TypeError("agent option stallMs must be a positive number");
	if (o.schema !== undefined) checkSchema(o.schema as JsonSchema);
	return {
		label: str(o.label, "label"), model: str(o.model, "model"), effort: str(o.effort, "effort"),
		system: str(o.system, "system"), cwd: str(o.cwd, "cwd"),
		tools: o.tools as string[] | undefined, stallMs: o.stallMs as number | undefined, schema: o.schema as JsonSchema | undefined,
	};
}

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export class WorkflowRun {
	readonly state: RunState;
	private readonly controllers = new Map<number, AbortController>();
	private readonly waiting: Array<{ go: () => void; stop: (e: Error) => void }> = [];
	/** Agent calls still executing; the run settles only after every one has. */
	private readonly inflight = new Set<Promise<unknown>>();
	/** Completed prior agents by hash, in journal order; each match consumes one. */
	private readonly replay = new Map<string, AgentRecord[]>();
	private readonly script: Worker;
	private active = 0;
	private phase = "";
	private writeTimer: Timer | undefined;
	/** Journal writes, serialized so a later state never lands before an earlier one. */
	private writes: Promise<unknown>;
	/** The worker config overlay and the transcript directory, written before the first agent starts. */
	private readonly ready: Promise<unknown>;
	private readonly settled = Promise.withResolvers<void>();
	private ended = false;
	readonly done: Promise<void> = this.settled.promise;

	constructor(private readonly o: RunOptions) {
		this.state = {
			id: o.id, name: o.meta.name, description: o.meta.description, cwd: o.cwd, scriptPath: o.scriptPath, args: o.args,
			status: "running", phases: [...(o.meta.phases ?? [])], logs: [], agents: [], startedAt: o.now(),
		};
		for (const a of o.prior ?? []) if (a.status === "done" || a.status === "cached") {
			const list = this.replay.get(a.hash) ?? [];
			list.push(a);
			this.replay.set(a.hash, list);
		}
		this.ready = Promise.all([
			Bun.write(join(o.dir, "worker.yml"), "advisor:\n  enabled: false\n"),
			Bun.write(join(o.dir, "agents", ".keep"), ""),
		]);
		this.writes = this.ready;
		this.script = new Worker(new URL("./script-worker.ts", import.meta.url).href);
		this.script.onmessage = (event: MessageEvent<FromScript>) => this.receive(event.data);
		this.script.onerror = event => { event.preventDefault(); void this.end("failed", undefined, event.message); };
		this.send({ type: "start", body: o.body, args: o.args });
	}

	get stopped(): boolean { return this.state.status === "stopped"; }

	private send(m: ToScript): void { if (!this.ended) this.script.postMessage(m); }

	private receive(m: FromScript): void {
		switch (m.type) {
			case "agent": {
				const call = this.agent(m.prompt, m.options).then(
					value => this.send({ type: "reply", id: m.id, ok: true, value }),
					error => this.send({ type: "reply", id: m.id, ok: false, message: message(error), stop: error instanceof StopSignal }),
				);
				this.inflight.add(call);
				void call.finally(() => this.inflight.delete(call));
				break;
			}
			case "phase":
				this.phase = m.title;
				if (!this.state.phases.includes(m.title)) this.state.phases.push(m.title);
				this.changed();
				break;
			case "log":
				this.state.logs.push(m.message);
				this.changed();
				break;
			case "done":
				void this.end("completed", m.result);
				break;
			case "error":
				void this.end(m.stop ? "stopped" : "failed", undefined, m.message);
				break;
		}
	}

	/**
	 * Settles the run once: terminates the script, stops every agent still queued or
	 * running (a script may finish while agents it never awaited are in flight), waits
	 * for them, then writes the final journal.
	 */
	private async end(status: RunStatus, result?: unknown, error?: string): Promise<void> {
		if (this.ended) return;
		this.ended = true;
		this.script.terminate();
		if (this.stopped) status = "stopped";
		this.state.status = status;
		for (const waiter of this.waiting.splice(0)) waiter.stop(new StopSignal());
		for (const controller of this.controllers.values()) controller.abort("run-stop");
		await Promise.allSettled([...this.inflight]);
		this.state.result = result;
		if (error !== undefined && status === "failed") this.state.error = error;
		this.state.endedAt = this.o.now();
		this.flush();
		await this.writes;
		this.settled.resolve();
	}

	private changed(): void {
		this.o.onChange(this);
		this.writeTimer ??= setTimeout(() => this.flush(), 250);
	}

	private flush(): void {
		clearTimeout(this.writeTimer);
		this.writeTimer = undefined;
		const snapshot = JSON.stringify(this.state);
		this.writes = this.writes.then(() => Bun.write(join(this.o.dir, "state.json"), snapshot));
		this.o.onChange(this);
	}

	private acquire(): Promise<void> {
		if (this.ended) return Promise.reject(new StopSignal());
		if (this.state.status !== "paused" && this.active < this.o.maxConcurrent) { this.active++; return Promise.resolve(); }
		const { promise, resolve, reject } = Promise.withResolvers<void>();
		this.waiting.push({ go: () => { this.active++; resolve(); }, stop: reject });
		return promise;
	}

	private release(): void {
		this.active--;
		this.drain();
	}

	private drain(): void {
		while (this.state.status === "running" && this.active < this.o.maxConcurrent && this.waiting.length) this.waiting.shift()!.go();
	}

	private async agent(prompt: unknown, rawOptions: unknown): Promise<unknown> {
		if (this.ended) throw new StopSignal();
		if (typeof prompt !== "string" || !prompt.trim()) throw new TypeError("agent() needs a prompt string");
		if (this.state.agents.length >= MAX_AGENT_CALLS) throw new RangeError(`a run may call agent() at most ${MAX_AGENT_CALLS} times`);
		const options = agentOptions(rawOptions);
		const cwd = resolve(this.o.cwd, options.cwd ?? ".");
		const hash = new Bun.CryptoHasher("sha256")
			.update(JSON.stringify([prompt, options.schema, options.model, options.effort, options.tools, options.system, cwd]))
			.digest("hex");
		const record: AgentRecord = {
			index: this.state.agents.length, label: options.label ?? prompt.trim().split("\n", 1)[0].slice(0, 80), phase: this.phase,
			prompt, hash, status: "queued", attempt: 0, tokens: 0, cost: 0, tools: [],
		};
		this.state.agents.push(record);
		const earlier = this.replay.get(hash)?.shift();
		if (earlier) {
			Object.assign(record, { status: "cached", result: earlier.result, sessionId: earlier.sessionId, model: earlier.model, endedAt: this.o.now() });
			this.changed();
			return earlier.result;
		}
		this.changed();
		try {
			await this.ready;
			await this.acquire();
		} catch (error) {
			this.settle(record, "stopped", null);
			throw error;
		}
		try {
			return await this.execute(record, options, cwd);
		} finally {
			this.release();
		}
	}

	private async execute(record: AgentRecord, options: AgentOptions, cwd: string): Promise<unknown> {
		let feedback = "";
		let stalls = 0;
		let structured = 0;
		const reasons: string[] = [];
		for (;;) {
			if (this.ended) { this.settle(record, "stopped", null); throw new StopSignal(); }
			const controller = new AbortController();
			this.controllers.set(record.index, controller);
			record.status = "running";
			record.startedAt ??= this.o.now();
			record.attempt++;
			record.tools = [];
			this.changed();
			try {
				const text = await this.o.launcher({
					prompt: record.prompt + (options.schema ? schemaInstruction(options.schema) : "") + feedback,
					cwd, sessionDir: join(this.o.dir, "agents"), overlay: join(this.o.dir, "worker.yml"),
					model: options.model, effort: options.effort, tools: options.tools, system: options.system,
				}, controller.signal, {
					onTool: (name, args, state) => {
						if (state === "running") record.tools.push({ name, args, state });
						else {
							const call = record.tools.findLast(c => c.name === name && c.state === "running");
							if (call) call.state = state;
						}
						this.changed();
					},
					onUsage: (tokens, cost) => { record.tokens += tokens; record.cost += cost; this.changed(); },
					onSession: id => { record.sessionId = id; },
					onModel: model => { record.model = model; },
				}, options.stallMs ?? this.o.stallMs);
				if (!options.schema) return this.settle(record, "done", text);
				let value: unknown;
				let problem: string | undefined;
				try {
					value = extractJson(text);
					problem = validate(value, options.schema);
				} catch (error) {
					problem = message(error);
				}
				if (!problem) return this.settle(record, "done", value);
				if (++structured >= MAX_STRUCTURED_ATTEMPTS)
					throw this.fail(record, `output failed schema validation after ${structured} attempts: ${problem}`);
				feedback = `\n\nA previous attempt returned output that failed validation (${problem}). Return valid JSON this time.`;
			} catch (error) {
				const reason = controller.signal.reason;
				if (reason === "stop") return this.settle(record, "stopped", null);
				if (this.ended || reason === "run-stop") { this.settle(record, "stopped", null); throw new StopSignal(); }
				if (!(error instanceof AttemptError)) {
					if (record.status === "running") this.settle(record, "failed", null, message(error));
					throw error;
				}
				if (error.reason === "failed") return this.settle(record, "failed", null, error.message);
				if (reason === "restart") { reasons.push("restarted"); continue; }
				reasons.push(error.reason);
				if (++stalls > MAX_RESTARTS) {
					const why = reasons.every(r => r === "stalled") ? `agent stalled on all ${stalls} attempts` : `agent abandoned after ${stalls} attempts (${reasons.join(", ")})`;
					throw this.fail(record, why);
				}
			} finally {
				this.controllers.delete(record.index);
			}
		}
	}

	private settle(record: AgentRecord, status: AgentStatus, result: unknown, error?: string): unknown {
		Object.assign(record, { status, result, error, endedAt: this.o.now() });
		this.changed();
		return result;
	}

	private fail(record: AgentRecord, why: string): Error {
		this.settle(record, "failed", null, why);
		return new Error(`agent "${record.label}": ${why}`);
	}

	pause(): void {
		if (this.state.status === "running") { this.state.status = "paused"; this.changed(); }
		else if (this.state.status === "paused") { this.state.status = "running"; this.drain(); this.changed(); }
	}

	/** Terminates the script and every agent; resolves once the stopped run is journaled. */
	stop(): Promise<void> {
		if (!this.ended) {
			this.state.status = "stopped";
			void this.end("stopped");
		}
		return this.done;
	}

	stopAgent(index: number): void { this.controllers.get(index)?.abort("stop"); }
	restartAgent(index: number): void { this.controllers.get(index)?.abort("restart"); }
}
