// generated-by: numen-sync
/**
 * Dynamic workflows: the model writes a JavaScript orchestration script, the
 * runtime executes it in the background while the session stays responsive,
 * and the run's single result arrives as a follow-up message.
 *
 * - `workflow` tool: start a script (inline, file, saved name) or relaunch a run.
 * - `/workflows`: progress view with pause, stop, restart and save.
 * - Saved scripts in `.omp/workflows/` or `<agent dir>/workflows/` run as `/<name>`.
 * - `workflowz` or `ultracode` in a typed prompt, or `/ultracode on`, opts into workflows.
 *   OMP's own `workflowz` notice and highlight are off (`magicKeywords.workflow: false`).
 */
import { join, resolve } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@oh-my-pi/pi-coding-agent";
import { type RunState, WorkflowRun } from "./runtime";
import { checkSyntax, parseScript, type WorkflowMeta } from "./script";
import { approve, discover, isApproved, runsDir, save } from "./store";
import { createView, duration, summary, tokens, type ViewHost } from "./view";
import { type Launcher, launchAgent } from "./worker";

const RESULT_LIMIT = 60_000;
const WIDGET = "numen-workflows";

const API = `A dynamic workflow is a JavaScript script that orchestrates many subagents. The runtime executes it in the background: this tool returns at once, the session stays free to talk with the user, and the run's single result arrives later as a message. Do not wait, poll or sleep for it.

Use a workflow when the user asks for one ("use a workflow", "ultracode") or when a task needs more agents than one conversation can coordinate: codebase-wide audits and bug hunts, many-file migrations, research cross-checked across sources, a plan drafted from several angles, fix-until-green loops. Prefer patterns that check the work: independent agents adversarially verify findings before they are reported.

Script shape:
  export const meta = { name: 'audit-routes', description: 'Audit route handlers for missing auth', phases: ['Discover', 'Audit', 'Verify'] }
  phase('Discover')
  const found = await agent('List every .ts file under src/routes/.', { schema: { type: 'object', required: ['files'], properties: { files: { type: 'array', items: { type: 'string' } } } } })
  phase('Audit')
  const audits = await pipeline(found.files, file => agent(\`Audit \${file} for missing authentication checks.\`, { label: file }))
  return audits.filter(Boolean)

Body: plain JavaScript with top-level await. \`export const meta\` must be the first statement and a plain literal (name: lowercase kebab-case, description; optional phases whose titles match phase() calls).
- agent(prompt, opts?) runs one subagent (a full headless OMP session in the working directory with your tools, skills and config) and resolves its final reply text, or the parsed JSON when opts.schema (a JSON Schema) is given. Resolves null when stopped or on an unrecoverable model error; throws when it stalls on every attempt or its output never matches the schema. opts: label, schema, model, effort ('low'|'medium'|'high'|'xhigh'), tools (string[]), system (appended system prompt), cwd (relative to the working directory), stallMs.
- pipeline(items, fn) runs fn(item, index) for every item concurrently; parallel([() => agent(...), ...]) runs thunks concurrently. Both wait for all and put null in a failed slot, so end with .filter(Boolean).
- phase(title) groups the agents that follow in the progress view; log(message) shows a progress line; args holds the input passed to this tool.
- The script runs on its own thread in a separate JavaScript realm with no Bun, process, fetch, require or modules in scope (agents do the work). Date.now(), new Date() and Math.random() throw so a relaunch repeats the same agent() calls; pass timestamps through args. When the script returns, agents it started but did not await are stopped.
- Limits: MAX_CONCURRENT concurrent agents, 4096 items per pipeline()/parallel(), 1000 agent() calls per run. Size guideline: aim for fewer than 10 agents unless the task calls for more.
- Each agent starts blank: give every prompt the full context it needs.

Inputs: exactly one of script (inline source), path (a script file), name (a saved workflow) or relaunch (a run id: every agent whose prompt and options match a completed agent of that run replays its saved result instead of running; the rest run. Edit the run's script.js first to change it). args is passed to the script as \`args\`.`;

const KEYWORD_NOTICE = `The user opted into a dynamic workflow for this request. Start it with the \`workflow\` tool instead of working through it turn by turn: run a saved workflow by \`name\` when one fits, otherwise write a script. Then tell the user it is running (they can watch it with /workflows) and stay available. Do not wait for the result.`;
const ULTRACODE_NOTICE = `Ultracode is on: for each substantive task, plan it as one or more dynamic workflows (for example understand, change, verify) and start them with the \`workflow\` tool. Answer simple questions directly.`;

/** Standalone `workflowz` or `ultracode` in prose: not in code spans/fences, not part of a path or identifier. */
export function hasKeyword(prompt: string): boolean {
	const prose = prompt.replace(/(```|~~~)[\s\S]*?\1/g, " ").replace(/`[^`\n]*`/g, " ").replace(/<[^>]+>/g, " ");
	return /(?<![\w/\\.-])(?:workflowz|ultracode)(?![\w/\\-]|\.\w|\()/.test(prose);
}

function render(value: unknown): string {
	const text = typeof value === "string" ? value : JSON.stringify(value, null, 2) ?? "undefined";
	return text.length > RESULT_LIMIT ? `${text.slice(0, RESULT_LIMIT)}\n… (truncated; full result in the run's state.json)` : text;
}

export function report(state: RunState, dir: string): string {
	const count = (...s: string[]) => state.agents.filter(a => s.includes(a.status)).length;
	const used = state.agents.reduce((sum, a) => sum + a.tokens, 0);
	const failed = state.agents.filter(a => a.status === "failed" || a.status === "stopped");
	const mark = state.status === "completed" ? "✔ Completed" : state.status === "stopped" ? "■ Stopped" : "✗ Failed";
	const lines = [
		`${mark} in ${duration((state.endedAt ?? state.startedAt) - state.startedAt)} · ${state.agents.length} agents · ${tokens(used)} tokens`,
		`Workflow ${state.name} (${state.id}): ${count("done")} ran, ${count("cached")} replayed, ${failed.length} failed or stopped.`,
		`Script: ${join(dir, "script.js")}`,
	];
	for (const a of failed.slice(0, 20)) lines.push(`- ${a.status}: ${a.label}${a.error ? ` — ${a.error}` : ""}`);
	if (state.error) lines.push(`Error: ${state.error}`);
	if (state.status === "stopped" || state.status === "failed") lines.push(`Relaunch with the workflow tool (relaunch: "${state.id}") to resume from the saved results.`);
	if (state.result !== undefined) lines.push("", "Result:", render(state.result));
	return lines.join("\n");
}

/** The approval card's plan: each phase, numbered, with a preview of its agent prompts. */
export function outline(body: string, meta: WorkflowMeta): string {
	const sections: Array<{ title: string; prompts: string[] }> = [];
	const call = /\bphase\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1|\bagent\(\s*(['"`])((?:\\.|(?!\3)[^\\])*)\3/g;
	for (const m of body.matchAll(call)) {
		if (m[2] !== undefined) sections.push({ title: m[2], prompts: [] });
		else {
			if (!sections.length) sections.push({ title: "", prompts: [] });
			const preview = m[4].replace(/\$\{[^}]*\}/g, "${…}").replace(/\s+/g, " ").trim();
			sections.at(-1)!.prompts.push(preview.length > 60 ? `${preview.slice(0, 60)}…` : preview);
		}
	}
	for (const title of meta.phases ?? []) if (!sections.some(s => s.title === title)) sections.push({ title, prompts: [] });
	if (!sections.length) return "  No phases or agent calls found.";
	return ["Phases:", ...sections.flatMap((s, i) => [
		`  ${i + 1}. ${s.title || "(no phase)"}`,
		...[...new Set(s.prompts)].slice(0, 3).map(p => `     · "${p}"`),
	])].join("\n");
}

export interface WorkflowOptions {
	launcher?: Launcher;
	now?: () => number;
}

export default function workflows(pi: ExtensionAPI, options: WorkflowOptions = {}) {
	if (Bun.env.NUMEN_WORKFLOW_WORKER) return;
	const launcher = options.launcher ?? launchAgent;
	const now = options.now ?? (() => Date.now());
	const maxConcurrent = Math.min(256, Math.max(1, Number(Bun.env.NUMEN_WORKFLOW_MAX_CONCURRENT_AGENTS) || Math.min(16, navigator.hardwareConcurrency)));
	const stallMs = Number(Bun.env.NUMEN_WORKFLOW_STALL_MS) || 10 * 60_000;
	const runs = new Map<string, { run: WorkflowRun; dir: string; source: string }>();
	const listeners = new Set<() => void>();
	const registered = new Set<string>();
	let ui: ExtensionContext["ui"] | undefined;
	let widgetTimer: Timer | undefined;
	let ultracode = false;
	/** The session on screen; a run's result starts a turn only in the session that launched it. */
	let session = "";

	const refresh = () => {
		for (const listener of listeners) listener();
		widgetTimer ??= setTimeout(() => {
			widgetTimer = undefined;
			const active = [...runs.values()].filter(r => r.run.state.status === "running" || r.run.state.status === "paused");
			ui?.setWidget(WIDGET, active.length ? active.map(r => summary(r.run)) : undefined, { placement: "belowEditor" });
		}, 200);
	};

	const host: ViewHost = {
		runs: () => [...runs.values()].map(r => r.run),
		subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener); },
		save: async (run, scope) => {
			const entry = runs.get(run.state.id);
			if (!entry) throw new Error("unknown run");
			const path = await save(run.state.cwd, scope, run.state.name, await Bun.file(join(entry.dir, "script.js")).text());
			registerSaved(run.state.name, run.state.description);
			return path;
		},
	};

	function registerSaved(name: string, description: string): void {
		if (registered.has(name) || name === "workflows" || name === "ultracode") return;
		registered.add(name);
		pi.registerCommand(name, {
			description: `Workflow: ${description}`,
			handler: async args => {
				await pi.sendUserMessage(`Run the saved workflow \`${name}\` with the workflow tool (name: "${name}")${args.trim() ? `, passing args structured from: ${args.trim()}` : ""}.`);
			},
		});
	}
	pi.on("session_start", async (_event, ctx) => {
		ui = ctx.ui;
		session = ctx.sessionManager.getSessionId();
		for (const saved of (await discover(ctx.cwd)).values()) registerSaved(saved.meta.name, saved.meta.description);
	});
	pi.on("session_switch", async (_event, ctx) => {
		ui = ctx.ui;
		session = ctx.sessionManager.getSessionId();
	});

	const parameters = pi.arktype({ "script?": "string", "path?": "string", "name?": "string", "relaunch?": "string", "args?": "unknown" });
	pi.registerTool<typeof parameters>({
		name: "workflow",
		label: "Workflow",
		description: API.replace("MAX_CONCURRENT", String(maxConcurrent)),
		loadMode: "essential",
		parameters,
		async execute(_id, params, _signal, _update, ctx) {
			if (ctx.agent.kind !== "main") throw new Error("workflows start from the main session only");
			ui = ctx.ui;
			const given = [params.script, params.path, params.name, params.relaunch].filter(v => v !== undefined);
			if (given.length !== 1) throw new Error("pass exactly one of script, path, name or relaunch");
			const sessionId = ctx.sessionManager.getSessionId();
			let source: string;
			let id: string;
			let prior: RunState["agents"] | undefined;
			let args = params.args;
			let named: string | undefined;
			if (params.relaunch !== undefined) {
				id = params.relaunch;
				if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error(`not a run id: ${id}`);
				const dir = join(runsDir(sessionId), id);
				if (runs.get(id)?.run.state.status === "running" || runs.get(id)?.run.state.status === "paused") throw new Error(`run ${id} is still running; stop it from /workflows first`);
				const stateFile = Bun.file(join(dir, "state.json"));
				if (!await stateFile.exists()) throw new Error(`nothing to resume: no saved results for run ${id} in this session; start the workflow over as a new run`);
				const state = await stateFile.json() as RunState; // written by this extension
				prior = state.agents;
				args = params.args ?? state.args;
				source = await Bun.file(join(dir, "script.js")).text();
			} else {
				if (params.name !== undefined) {
					const saved = (await discover(ctx.cwd)).get(params.name);
					if (!saved) throw new Error(`no saved workflow named ${params.name}`);
					source = saved.source;
					named = params.name;
				} else source = params.path !== undefined ? await Bun.file(resolve(ctx.cwd, params.path)).text() : params.script!;
				id = "";
			}
			const parsed = parseScript(source);
			checkSyntax(parsed.body);
			const meta: WorkflowMeta = parsed.meta ?? { name: "workflow", description: "Ad-hoc workflow" };
			if (!id) id = `${meta.name}-${crypto.randomUUID().slice(0, 8)}`;
			const dir = join(runsDir(sessionId), id);

			if (ctx.hasUI && !(named && await isApproved(ctx.cwd, named, source))) {
				const plan = outline(parsed.body, meta);
				const yes = "Yes, run it";
				const always = `Yes, and don't ask again for ${named} in this project`;
				const view = "View raw script";
				for (;;) {
					const choice = await ctx.ui.select(`Run workflow ${meta.name}?\n  │ ${meta.description}\n${plan}\nWorkflows can use many more tokens than a normal turn by running many agents in parallel. Stop a running workflow with /workflows.`,
						[yes, ...(named ? [always] : []), view, "No"]);
					if (choice === view) { await ctx.ui.editor(`${meta.name} (read only; edits are ignored)`, source); continue; }
					if (choice === always && named) await approve(ctx.cwd, named, source);
					if (choice === yes || choice === always) break;
					return { content: [{ type: "text", text: "The user declined to run the workflow." }] };
				}
			}

			await Bun.write(join(dir, "script.js"), source);
			const run = new WorkflowRun({
				id, dir, cwd: ctx.cwd, scriptPath: join(dir, "script.js"), meta, body: parsed.body, args, prior,
				launcher, maxConcurrent, stallMs, now, onChange: refresh,
			});
			runs.set(id, { run, dir, source });
			void run.done.then(() => {
				refresh();
				if (!session) return;
				if (sessionId !== session) {
					ui?.notify(`Workflow ${meta.name} ${run.state.status} in another session; /workflows shows it`, "info");
					return;
				}
				pi.sendMessage({ customType: "numen-workflow", content: report(run.state, dir), display: true, attribution: "agent", details: { id, status: run.state.status } },
					{ deliverAs: "followUp", triggerTurn: true });
			});
			return {
				content: [{
					type: "text",
					text: `Workflow ${meta.name} is running in the background as ${id} (script: ${join(dir, "script.js")}). Its result arrives as a message when it finishes; do not wait or poll. Tell the user it is running and that /workflows shows its progress.`,
				}],
			};
		},
	});

	pi.registerCommand("workflows", {
		description: "Show workflow runs: progress, pause, stop, restart agents, save as a command",
		handler: async (args, ctx) => {
			ui = ctx.ui;
			if (!runs.size) { ctx.ui.notify("No workflow runs in this session.", "info"); return; }
			await ctx.ui.custom<void>((tui, theme, _keys, done) =>
				createView(host, theme, () => tui.size(), () => tui.requestRender(), () => done(), args.trim() || undefined),
			{ overlay: true, fullscreen: true });
		},
	});

	pi.registerCommand("ultracode", {
		description: "Plan a workflow for every substantive task this session: /ultracode on|off",
		handler: async (args, ctx) => {
			ultracode = args.trim() !== "off";
			ctx.ui.notify(`Ultracode ${ultracode ? "on" : "off"}`, "info");
		},
	});

	pi.on("before_agent_start", async (event, ctx) => {
		ui = ctx.ui;
		if (event.reason !== "prompt") return;
		const notice = hasKeyword(event.prompt) ? KEYWORD_NOTICE : ultracode ? ULTRACODE_NOTICE : undefined;
		if (!notice) return;
		const saved = [...(await discover(ctx.cwd)).values()].map(s => `- ${s.meta.name}: ${s.meta.description}`);
		const content = saved.length ? `${notice}\n\nSaved workflows:\n${saved.join("\n")}` : notice;
		return { message: { customType: "numen-workflow-keyword", content, display: false } };
	});

	pi.on("session_shutdown", async () => {
		session = "";
		await Promise.all([...runs.values()].map(({ run }) => run.stop()));
	});
}
