// generated-by: numen-sync
/**
 * `/workflows`: a full-screen, two-pane progress view with three levels.
 *
 * - phases: the left pane lists phases, the right pane the selected phase's agents;
 * - agents: the cursor moves into the agent list;
 * - detail: the left pane lists the phase's agents, the right pane one agent's
 *   prompt, activity and outcome.
 *
 * →/l or Enter goes one level deeper (in the detail, Enter expands), ←/h or Esc
 * one level back, ↑/↓ or k/j move, PgUp/PgDn scroll the detail, [ ] switch run,
 * f filter agents, p pause/resume, x stop (agent or run), r restart an agent,
 * s save the run's script as a command.
 *
 * `dockRows` draws the live runs above the editor the way OMP's Subagents HUD does.
 */
import type { ExtensionTheme } from "@oh-my-pi/pi-coding-agent";
import { truncate, visibleWidth } from "@oh-my-pi/pi-tui/text/width";
import type { AgentRecord, AgentStatus, WorkflowRun } from "./runtime";

export interface ViewHost {
	runs(): WorkflowRun[];
	subscribe(listener: () => void): () => void;
	/** Saves the run's script as `/<name>`; returns the written path. */
	save(run: WorkflowRun, scope: "project" | "personal"): Promise<string>;
}

const FILTERS: Array<AgentStatus[] | undefined> = [undefined, ["running", "queued"], ["done", "cached"], ["failed", "stopped"]];
const FILTER_NAMES = ["all", "running", "done", "failed"];
const SPINNER = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const STATUS_NAMES: Record<AgentStatus, string> = { queued: "Queued", running: "Running", done: "Completed", cached: "Replayed", failed: "Failed", stopped: "Stopped" };
const finished = (a: AgentRecord): boolean => a.status === "done" || a.status === "cached" || a.status === "failed" || a.status === "stopped";

export const tokens = (n: number): string => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace(/\.0$/, "")}k` : String(n));
export const duration = (ms: number): string => {
	const s = Math.max(0, Math.round(ms / 1000));
	return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m${String(s % 60).padStart(2, "0")}s` : `${Math.floor(s / 3600)}h${String(Math.floor(s / 60) % 60).padStart(2, "0")}m`;
};

const runTokens = (run: WorkflowRun): number => run.state.agents.reduce((sum, a) => sum + a.tokens, 0);

/** Live runs above the editor, drawn like OMP's Subagents HUD: a title row, then one branch per run with its progress hooked under it. */
export function dockRows(theme: ExtensionTheme, runs: WorkflowRun[], width: number, now = Date.now()): string[] {
	if (!runs.length) return [];
	const symbol = (key: string) => theme.symbols.symbol(key);
	const dim = (text: string) => theme.fg("dim", text);
	const content = Math.max(0, width - 2);
	const title = `${theme.style("strong", theme.fg("accent", "Workflows"))}${dim(`${symbol("sep.dot")}${runs.length} running`)}`;
	const rows = ["", ` ${spread(title, dim("click or /workflows"), content)}`];
	runs.forEach((run, i) => {
		const s = run.state;
		const last = i === runs.length - 1;
		const done = s.agents.filter(finished).length;
		const used = runTokens(run);
		const dot = theme.fg(s.status === "paused" ? "muted" : "accent", symbol("status.running"));
		const head = `${dot} ${theme.style("strong", theme.fg("accent", s.name))}${theme.fg("accent", `: ${s.description}`)}`;
		rows.push(` ${truncate(` ${dim(symbol(last ? "tree.last" : "tree.branch"))} ${head}`, content, "")}`);
		const phase = s.agents.findLast(a => a.status === "running")?.phase ?? s.agents.at(-1)?.phase;
		const progress = [phase, `${done}/${s.agents.length} agents`, `${tokens(used)} tokens`, duration((s.endedAt ?? now) - s.startedAt), s.status === "paused" ? "paused" : ""]
			.filter(Boolean).join(symbol("sep.dot"));
		const large = s.agents.length > 25 || used > 1.5e6 ? theme.fg("warning", `${symbol("sep.dot")}large workflow`) : "";
		const hang = last ? "   " : `${dim(symbol("tree.vertical"))}  `;
		rows.push(` ${truncate(` ${hang}${dim(symbol("tree.hook"))} ${theme.fg("muted", progress)}${large}`, content, "")}`);
	});
	return rows;
}

export function phaseGroups(run: WorkflowRun): Array<{ title: string; agents: AgentRecord[] }> {
	const titles = [...run.state.phases];
	if (!titles.length || run.state.agents.some(a => a.phase === "")) titles.unshift("");
	return titles.map(title => ({ title, agents: run.state.agents.filter(a => a.phase === title) }));
}

/** Pads or cuts `text` to exactly `width` cells. */
const fit = (text: string, width: number): string => {
	if (width <= 0) return "";
	const cut = truncate(text, width);
	return cut + " ".repeat(Math.max(0, width - visibleWidth(cut)));
};
/** `left` and `right` on one line of `width` cells, `right` flush right. */
const spread = (left: string, right: string, width: number): string => {
	const rw = visibleWidth(right);
	if (rw >= width) return fit(right, width);
	return fit(left, width - rw - 1) + " " + right;
};
/** Hard-wraps plain text to `width` cells, prefixing every line with `indent`. */
const wrap = (text: string, width: number, indent = ""): string[] =>
	text.split("\n").flatMap(line => {
		const room = Math.max(1, width - visibleWidth(indent));
		const out: string[] = [];
		let rest = line;
		while (visibleWidth(rest) > room) {
			const cut = truncate(rest, room, "");
			out.push(indent + cut);
			rest = rest.slice(cut.length);
		}
		out.push(indent + rest);
		return out;
	});

export function createView(host: ViewHost, theme: ExtensionTheme, size: () => { columns: number; rows: number }, requestRender: () => void, close: () => void, initialRun?: string) {
	// Without a requested run, open on the newest live one, else the newest run: runs are listed oldest first.
	const all = host.runs();
	const requested = all.findIndex(r => r.state.id === initialRun);
	const live = all.findLastIndex(r => r.state.status === "running" || r.state.status === "paused");
	let runIndex = requested >= 0 ? requested : live >= 0 ? live : Math.max(0, all.length - 1);
	let level: "phases" | "agents" | "detail" = "phases";
	let phaseCursor = 0;
	let agentCursor = 0;
	let expanded = false;
	let scroll = 0;
	let filter = 0;
	let notice = "";
	let saving: "project" | "personal" | undefined;
	let frame = 0;
	let followLive = true;

	const unsubscribe = host.subscribe(requestRender);
	const ticker = setInterval(() => {
		if (current()?.state.agents.some(a => a.status === "running")) { frame++; requestRender(); }
	}, 120);

	const current = (): WorkflowRun | undefined => host.runs()[runIndex];
	const groups = () => { const run = current(); return run ? phaseGroups(run) : []; };
	const visibleAgents = (): AgentRecord[] => {
		const allowed = FILTERS[filter];
		return (groups()[phaseCursor]?.agents ?? []).filter(a => !allowed || allowed.includes(a.status));
	};
	const selectedAgent = (): AgentRecord | undefined => (level === "phases" ? undefined : visibleAgents()[agentCursor]);
	/** Box lines and pane titles in the full foreground colour, as Claude Code draws them. */
	const border = (text: string) => theme.fg("text", text);

	const glyph = (a: AgentRecord): string => {
		switch (a.status) {
			case "done": return theme.fg("success", "✔");
			case "cached": return theme.fg("success", "↺");
			case "running": return theme.fg("accent", SPINNER[frame % SPINNER.length]);
			case "failed": return theme.fg("error", "✗");
			case "stopped": return theme.fg("warning", "■");
			default: return theme.fg("muted", "⏺");
		}
	};
	const elapsed = (a: AgentRecord): string => (a.startedAt === undefined ? "" : duration((a.endedAt ?? Date.now()) - a.startedAt));
	/** A cursor column: `❯` on the focused row of the focused pane. */
	const cursor = (on: boolean): string => (on ? theme.fg("accent", "❯") : " ");

	const phaseRows = (width: number, height: number): string[] => {
		const all = groups();
		const markWidth = String(all.length).length;
		return all.map((g, i) => {
			const done = g.agents.filter(finished).length;
			const complete = g.agents.length > 0 && done === g.agents.length;
			const running = g.agents.some(a => a.status === "running");
			const failed = g.agents.some(a => a.status === "failed");
			const mark = complete
				? theme.fg(failed ? "error" : "success", failed ? "✗" : "✔").padStart(markWidth)
				: running
					? theme.fg("accent", SPINNER[frame % SPINNER.length]).padStart(markWidth)
					: theme.fg("muted", String(i + 1).padStart(markWidth));
			const on = i === phaseCursor;
			const name = g.title || "Workflow";
			const label = on ? theme.bold(theme.fg("accent", name)) : complete || running ? name : theme.fg("muted", name);
			const count = g.agents.length ? theme.fg(on ? "accent" : "muted", `${done}/${g.agents.length}`) : "";
			return fit(spread(`${cursor(on && level === "phases")} ${mark} ${label}`, count, width), width);
		}).concat(Array(height).fill(" ".repeat(width))).slice(0, height);
	};

	/** The agent list: full rows (model, tokens, duration) when wide, names only when it is the narrow left pane. */
	const agentRows = (width: number, height: number, narrow: boolean): string[] => {
		const agents = visibleAgents();
		const blank = " ".repeat(width);
		if (!agents.length) return [fit(theme.fg("muted", filter ? `  no ${FILTER_NAMES[filter]} agents` : "  no agents yet"), width), ...Array(height - 1).fill(blank)];
		agentCursor = Math.min(agentCursor, agents.length - 1);
		const top = Math.max(0, Math.min(agentCursor - Math.floor(height / 2), agents.length - height));
		const facts = (a: AgentRecord): string =>
			[a.model, a.status === "queued" ? undefined : `${tokens(a.tokens)} tokens`, a.attempt > 1 ? `retry ${a.attempt - 1}` : undefined].filter(Boolean).join(" · ");
		// Wide rows give the label whatever the facts and elapsed columns leave: cursor, glyph and gaps take 7 cells.
		const room = narrow
			? width - 4
			: Math.max(12, width - 7 - Math.max(...agents.map(a => visibleWidth(facts(a)))) - Math.max(...agents.map(a => visibleWidth(elapsed(a)))));
		const labelWidth = Math.min(room, Math.max(...agents.map(a => visibleWidth(a.label))));
		return agents.slice(top, top + height).map((a, i) => {
			const on = top + i === agentCursor;
			const focused = on && level !== "phases";
			const label = fit(a.label, labelWidth);
			const name = narrow ? (on ? theme.fg("accent", label) : label) : focused ? theme.bold(label) : a.status === "queued" ? theme.fg("muted", label) : label;
			if (narrow) return fit(`${cursor(on)} ${glyph(a)} ${name}`, width);
			return fit(spread(`${cursor(focused)}${glyph(a)} ${name}  ${theme.fg("muted", facts(a))}`, theme.fg("muted", elapsed(a)), width - 1), width);
		}).concat(Array(height).fill(blank)).slice(0, height);
	};

	const detailRows = (a: AgentRecord, width: number, height: number): string[] => {
		const result = a.result === undefined || a.result === null ? "" : typeof a.result === "string" ? a.result : JSON.stringify(a.result, null, 2);
		const head = (text: string) => theme.bold(text);
		const tools = expanded ? a.tools : a.tools.slice(-10);
		const lines = [
			`${glyph(a)} ${STATUS_NAMES[a.status]}${a.model ? ` · ${a.model}` : ""}${a.attempt > 1 ? ` · attempt ${a.attempt}` : ""}`,
			theme.fg("muted", [`${tokens(a.tokens)} tokens`, `${a.tools.length} tool call${a.tools.length === 1 ? "" : "s"}`, elapsed(a), a.cost ? `$${a.cost.toFixed(3)}` : ""].filter(Boolean).join(" · ")),
			"",
			head("Prompt"),
			...wrap(expanded ? a.prompt : a.prompt.split("\n").slice(0, 6).join("\n"), width, "  "),
			"",
			head("Activity") + theme.fg("muted", expanded ? " · ⏎ collapse" : " · ⏎ expand"),
			...(tools.length ? [] : [theme.fg("muted", finished(a) ? "  (no tool calls)" : "  (none yet)")]),
			...(a.tools.length > tools.length ? [theme.fg("muted", `  … ${a.tools.length - tools.length} earlier`)] : []),
			...tools.flatMap(t => {
				const mark = t.state === "running" ? theme.fg("accent", SPINNER[frame % SPINNER.length]) : t.state === "error" ? theme.fg("error", "⏺") : theme.fg("success", "⏺");
				const args = t.args.replace(/\s+/g, " ");
				return expanded ? [`  ${mark} ${t.name}`, ...wrap(args, width, theme.fg("muted", "    "))] : [fit(`  ${mark} ${t.name}${args ? theme.fg("muted", `(${args})`) : ""}`, width)];
			}),
			"",
			head(a.error ? "Error" : "Outcome"),
			...(a.error ? wrap(a.error, width, "  ").map(l => theme.fg("error", l)) : result ? wrap(expanded ? result : result.split("\n").slice(0, 16).join("\n"), width, "  ") : [theme.fg("muted", finished(a) ? "  (none)" : "  (pending)")]),
		];
		scroll = Math.max(0, Math.min(scroll, lines.length - height));
		return lines.slice(scroll, scroll + height).map(l => fit(l, width)).concat(Array(height).fill(" ".repeat(width))).slice(0, height);
	};

	/** `╭ title ───` exactly `width` cells. */
	const titled = (corner: string, title: string, width: number): string => {
		const cut = truncate(` ${title} `, Math.max(0, width - 1));
		return border(corner + cut + "─".repeat(Math.max(0, width - 1 - visibleWidth(cut))));
	};

	const footer = (): string => {
		if (saving) return `Save as /${current()?.state.name} in ${saving === "project" ? theme.fg("accent", "project .omp/workflows") : theme.fg("accent", "personal ~/.omp/agent/workflows")} · Tab to switch · Enter to save · Esc to cancel`;
		if (notice) return notice;
		const run = current();
		const live = run?.state.status === "running" || run?.state.status === "paused";
		const pause = live ? `p to ${run?.state.status === "paused" ? "resume" : "pause"} · ` : "";
		const runs = host.runs().length > 1 ? ` · [ ] run ${runIndex + 1}/${host.runs().length}` : "";
		const agent = selectedAgent();
		const agentKeys = agent?.status === "running" ? "x to stop agent · r to restart · " : "";
		const move = "↑↓/jk move · →/l open · ←/h back";
		if (level === "detail") return `↑↓/jk switch agent · PgUp/PgDn scroll · ${agentKeys}s save · Enter ${expanded ? "collapse" : "expand"} · ←/h back${runs}`;
		if (level === "agents") return `${move} · ${agentKeys}${pause}f filter: ${FILTER_NAMES[filter]} · s save${runs}`;
		return `↑↓/jk move · →/l open · ${live ? "x stop workflow · " : ""}${pause}s save · Esc close${runs}`;
	};

	return {
		render(width: number): string[] {
			const run = current();
			if (!run) return [fit(theme.fg("muted", "No workflow runs in this session. Esc to close."), width)];
			const s = run.state;
			const all = phaseGroups(run);
			if (followLive && level === "phases") {
				const live = all.findIndex(g => g.agents.some(a => a.status === "running" || a.status === "queued"));
				if (live >= 0) phaseCursor = live;
			}
			phaseCursor = Math.max(0, Math.min(phaseCursor, all.length - 1));
			const group = all[phaseCursor];
			const state = s.status === "running" ? "" : ` · ${s.status === "completed" ? "done" : s.status}`;
			const progress = theme.fg("muted", `${s.agents.filter(finished).length}/${s.agents.length} agents · ${duration((s.endedAt ?? Date.now()) - s.startedAt)}${state}`);
			const out = [
				border("▔".repeat(width)),
				fit(` ${theme.bold(theme.fg("accent", s.name))}`, width),
				spread(` ${theme.fg("muted", s.description)}`, progress, width),
				...s.logs.slice(-2).map(l => fit(theme.fg("muted", `   › ${l}`), width)),
			];
			const tail = [s.error ? fit(theme.fg("error", ` Error: ${s.error}`), width) : undefined, fit(` ${theme.fg("muted", footer())}`, width)].filter(l => l !== undefined);
			const bodyHeight = Math.max(3, size().rows - out.length - tail.length - 3);
			const count = group?.agents.length ?? 0;
			const groupTitle = `${group?.title || "Workflow"} · ${count} agent${count === 1 ? "" : "s"}${filter ? ` · ${FILTER_NAMES[filter]}` : ""}`;
			const detail = level === "detail" ? selectedAgent() : undefined;
			const leftInner = detail
				? Math.min(Math.floor(width / 3), Math.max(16, ...visibleAgents().map(a => visibleWidth(a.label) + 6), visibleWidth(groupTitle) + 4))
				: Math.min(Math.floor(width / 3), Math.max(16, ...all.map(g => visibleWidth(g.title || "Workflow") + String(all.length).length + 12)));
			const rightInner = width - leftInner - 5;
			const left = detail ? agentRows(leftInner - 1, bodyHeight, true) : phaseRows(leftInner - 1, bodyHeight);
			const right = detail ? detailRows(detail, rightInner, bodyHeight) : agentRows(rightInner, bodyHeight, false);
			out.push(` ${titled("╭", detail ? groupTitle : "Phases", leftInner + 1)}${titled("┬", detail ? detail.label : groupTitle, rightInner + 2)}${border("╮")}`);
			for (let i = 0; i < bodyHeight; i++) out.push(` ${border("│")} ${left[i]}${border("│")} ${right[i]}${border("│")}`);
			out.push(` ${border(`╰${"─".repeat(leftInner)}┴${"─".repeat(rightInner + 1)}╯`)}`);
			return [...out, ...tail];
		},

		handleInput(data: string): void {
			const run = current();
			notice = "";
			const enter = data === "\r" || data === "\n";
			if (saving && run) {
				if (data === "\t") saving = saving === "project" ? "personal" : "project";
				else if (enter) {
					const name = run.state.name;
					host.save(run, saving).then(
						path => { notice = theme.fg("success", `Saved to ${path}; run it with /${name}`); requestRender(); },
						error => { notice = theme.fg("error", `Save failed: ${error instanceof Error ? error.message : error}`); requestRender(); },
					);
					saving = undefined;
				} else if (data === "\x1b") saving = undefined;
				requestRender();
				return;
			}
			const key = ({ h: "\x1b[D", j: "\x1b[B", k: "\x1b[A", l: "\x1b[C" } as Record<string, string>)[data] ?? data;
			const up = key === "\x1b[A";
			const down = key === "\x1b[B";
			const deeper = key === "\x1b[C" || enter;
			const back = key === "\x1b[D" || key === "\x1b";
			if (up || down) {
				const delta = up ? -1 : 1;
				if (level === "phases") { followLive = false; phaseCursor = Math.max(0, Math.min(groups().length - 1, phaseCursor + delta)); agentCursor = 0; }
				else { agentCursor = Math.max(0, Math.min(visibleAgents().length - 1, agentCursor + delta)); scroll = 0; }
			} else if (deeper) {
				followLive = false;
				if (level === "phases") { if (visibleAgents().length) level = "agents"; }
				else if (level === "agents") { if (visibleAgents().length) { level = "detail"; scroll = 0; expanded = false; } }
				else if (enter) expanded = !expanded;
			} else if (back) {
				if (level === "detail") level = "agents";
				else if (level === "agents") level = "phases";
				else if (key === "\x1b") { clearInterval(ticker); unsubscribe(); close(); return; }
			} else if (level === "detail" && (key === "\x1b[5~" || key === "\x1b[6~")) {
				scroll = Math.max(0, scroll + (key === "\x1b[6~" ? 1 : -1) * Math.max(1, size().rows - 12));
			} else if (data === "[" || data === "]") {
				const count = Math.max(1, host.runs().length);
				runIndex = (runIndex + (data === "]" ? 1 : count - 1)) % count;
				level = "phases"; phaseCursor = 0; agentCursor = 0; followLive = true;
			} else if (data === "f" && level === "agents") { filter = (filter + 1) % FILTERS.length; agentCursor = 0; }
			else if (data === "p") run?.pause();
			else if (data === "x") {
				const agent = selectedAgent();
				if (agent) { if (agent.status === "running") run?.stopAgent(agent.index); }
				else void run?.stop();
			} else if (data === "r") {
				const agent = selectedAgent();
				if (agent) run?.restartAgent(agent.index);
			} else if (data === "s" && run) saving = "project";
			requestRender();
		},

		dispose(): void { clearInterval(ticker); unsubscribe(); },
	};
}
