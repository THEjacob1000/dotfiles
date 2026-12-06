// generated-by: numen-sync
/**
 * The approval card shown before a workflow starts, in place of the editor: what the script will
 * do, read from its source without running it, and the choice to run it.
 *
 * Keys: ↑/↓ or k/j choose, Enter confirms, 1–4 pick an option directly, y runs, n or Esc declines,
 * v shows the numbered script (↑/↓, PgUp/PgDn scroll; v or Esc returns), PgUp/PgDn scroll a long plan.
 */
import type { ExtensionTheme } from "@oh-my-pi/pi-coding-agent";
import { truncate, visibleWidth } from "@oh-my-pi/pi-tui/text/width";
import type { WorkflowMeta } from "./script";

/** One `agent()` call in the script's source. */
export interface AgentSite {
	label?: string;
	/** The prompt as written: a literal with its `${…}` expressions kept, or the expression that builds it. */
	prompt: string;
	literal: boolean;
	schema: boolean;
	model?: string;
}

export interface ScriptPlan {
	phases: string[];
	/** Phases named by an expression, known only at run time. */
	dynamicPhases: boolean;
	agents: AgentSite[];
}

export type ApprovalChoice = "run" | "always" | "decline";

/** Index just past the string, template or comment that starts at `i`, or `i` when none does. */
function skipLiteral(src: string, i: number): number {
	const c = src[i];
	if (c === "/" && src[i + 1] === "/") {
		const end = src.indexOf("\n", i);
		return end < 0 ? src.length : end;
	}
	if (c === "/" && src[i + 1] === "*") {
		const end = src.indexOf("*/", i + 2);
		return end < 0 ? src.length : end + 2;
	}
	if (c === "'" || c === '"') {
		for (let j = i + 1; j < src.length; j++) {
			if (src[j] === "\\") j++;
			else if (src[j] === c || src[j] === "\n") return j + 1;
		}
		return src.length;
	}
	if (c === "`") {
		for (let j = i + 1; j < src.length; j++) {
			if (src[j] === "\\") j++;
			else if (src[j] === "`") return j + 1;
			else if (src[j] === "$" && src[j + 1] === "{") j = closing(src, j + 1);
		}
		return src.length;
	}
	return i;
}

const PAIRS: Record<string, string> = { "(": ")", "{": "}", "[": "]" };

/** Index of the bracket that closes the one at `open`, skipping strings, templates and comments. */
function closing(src: string, open: number): number {
	const o = src[open];
	const c = PAIRS[o];
	let depth = 0;
	for (let i = open; i < src.length;) {
		const next = skipLiteral(src, i);
		if (next !== i) { i = next; continue; }
		if (src[i] === o) depth++;
		else if (src[i] === c && --depth === 0) return i;
		i++;
	}
	return src.length;
}

/** The first top-level argument of an argument list, and the rest after its comma. */
function firstArgument(args: string): [string, string] {
	for (let i = 0; i < args.length;) {
		const next = skipLiteral(args, i);
		if (next !== i) { i = next; continue; }
		if (PAIRS[args[i]]) { i = closing(args, i) + 1; continue; }
		if (args[i] === ",") return [args.slice(0, i).trim(), args.slice(i + 1)];
		i++;
	}
	return [args.trim(), ""];
}

/** A string or template literal's text, `${…}` expressions kept short enough to read; undefined when `arg` is not a literal. */
function literalText(arg: string): string | undefined {
	const quote = arg[0];
	if (!(quote === "'" || quote === '"' || quote === "`") || skipLiteral(arg, 0) !== arg.length) return undefined;
	const inner = arg.slice(1, -1);
	if (quote !== "`") return inner.replace(/\\n/g, "\n").replace(/\\(.)/g, "$1");
	let out = "";
	for (let i = 0; i < inner.length; i++) {
		if (inner[i] === "\\") { out += inner[i + 1] === "n" ? "\n" : inner[i + 1]; i++; continue; }
		if (inner[i] === "$" && inner[i + 1] === "{") {
			const end = closing(inner, i + 1);
			const expr = inner.slice(i + 2, end).trim();
			out += expr.length <= 24 ? `\${${expr}}` : "${…}";
			i = end;
			continue;
		}
		out += inner[i];
	}
	return out;
}

/** Reads what a script body will do: its phases and every `agent()` call, without running it. */
export function scriptPlan(body: string, meta: WorkflowMeta): ScriptPlan {
	const phases = [...(meta.phases ?? [])];
	const agents: AgentSite[] = [];
	let dynamicPhases = false;
	for (let i = 0; i < body.length;) {
		const next = skipLiteral(body, i);
		if (next !== i) { i = next; continue; }
		const ident = /^[A-Za-z_$][\w$]*/.exec(body.slice(i, i + 64))?.[0];
		if (!ident) { i++; continue; }
		const after = i + ident.length;
		const paren = /^\s*\(/.exec(body.slice(after, after + 32));
		if ((ident !== "agent" && ident !== "phase") || !paren || /[\w$.]/.test(body[i - 1] ?? "")) { i = after; continue; }
		const open = after + paren[0].length - 1;
		const [first, rest] = firstArgument(body.slice(open + 1, closing(body, open)));
		const text = literalText(first);
		if (ident === "phase") {
			if (text === undefined) dynamicPhases = true;
			else if (!phases.includes(text)) phases.push(text);
		} else {
			const label = /\blabel\s*:\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/.exec(rest);
			agents.push({
				label: label ? literalText(`${label[1]}${label[2]}${label[1]}`) : undefined,
				prompt: text ?? first,
				literal: text !== undefined,
				schema: /\bschema\s*:/.test(rest),
				model: /\bmodel\s*:\s*(['"`])([^'"`]+)\1/.exec(rest)?.[2],
			});
		}
		// Keep scanning inside the call: a prompt may embed another agent() call.
		i = open + 1;
	}
	return { phases, dynamicPhases, agents };
}

/** Pads or cuts `text` to exactly `width` cells. */
const fit = (text: string, width: number): string => {
	if (width <= 0) return "";
	const cut = truncate(text, width);
	return cut + " ".repeat(Math.max(0, width - visibleWidth(cut)));
};

/** Word-wraps plain text to `width` cells. */
function wrap(text: string, width: number): string[] {
	const out: string[] = [];
	for (const paragraph of text.split("\n")) {
		let line = "";
		for (const word of paragraph.split(/\s+/).filter(Boolean)) {
			if (line && visibleWidth(line) + 1 + visibleWidth(word) > width) { out.push(line); line = ""; }
			let rest = word;
			while (visibleWidth(rest) > width) {
				const cut = truncate(rest, width, "");
				out.push(cut);
				rest = rest.slice(cut.length);
			}
			line = line ? `${line} ${rest}` : rest;
		}
		out.push(line);
	}
	return out;
}

const PROMPT_LINES = 3;

export function createApprovalView(
	input: { meta: WorkflowMeta; plan: ScriptPlan; source: string; named?: string },
	theme: ExtensionTheme,
	size: () => { columns: number; rows: number },
	requestRender: () => void,
	done: (choice: ApprovalChoice) => void,
) {
	const { meta, plan, source, named } = input;
	const options: Array<{ label: string; choice: ApprovalChoice | "script" }> = [
		{ label: "Yes, run it", choice: "run" },
		...(named ? [{ label: `Yes, and don't ask again for ${named} in this project`, choice: "always" as const }] : []),
		{ label: "View raw script", choice: "script" },
		{ label: "No", choice: "decline" },
	];
	let cursor = 0;
	let showScript = false;
	let scroll = 0;
	let settled = false;
	const border = (text: string) => theme.fg("text", text);
	const muted = (text: string) => theme.fg("muted", text);
	const finish = (choice: ApprovalChoice) => { if (!settled) { settled = true; done(choice); } };

	const planRows = (width: number): string[] => {
		const rows = [...wrap(meta.description, width).map(muted), ""];
		rows.push(theme.bold("Phases"));
		if (!plan.phases.length) rows.push(muted(plan.dynamicPhases ? "  named while it runs" : "  none declared"));
		plan.phases.forEach((p, i) => rows.push(`  ${muted(String(i + 1).padStart(String(plan.phases.length).length))}  ${p}`));
		if (plan.phases.length && plan.dynamicPhases) rows.push(muted("  more may be named while it runs"));
		rows.push("", `${theme.bold("Agents")}${muted(` · ${plan.agents.length} agent() call${plan.agents.length === 1 ? "" : "s"} in the script; a call inside a loop, pipeline() or parallel() runs once per item`)}`);
		for (const site of plan.agents) {
			const tags = [site.schema ? "structured result" : "", site.model ? `model ${site.model}` : ""].filter(Boolean).join(" · ");
			rows.push(`  ${theme.fg("accent", "●")} ${theme.fg("accent", site.label ?? "(no label)")}${tags ? muted(`  ${tags}`) : ""}`);
			const lines = site.literal ? wrap(site.prompt, width - 4) : [`prompt built by ${site.prompt.replace(/\s+/g, " ")}`];
			rows.push(...lines.slice(0, PROMPT_LINES).map(l => `    ${site.literal ? l : muted(truncate(l, width - 4))}`));
			if (lines.length > PROMPT_LINES) rows.push(muted(`    … ${lines.length - PROMPT_LINES} more line${lines.length - PROMPT_LINES === 1 ? "" : "s"} (v to view the script)`));
		}
		rows.push("", ...wrap("Workflows run many agents in parallel and can use far more tokens than a normal turn. Stop one with /workflows or by asking.", width).map(l => theme.fg("warning", l)));
		return rows;
	};

	// Long lines wrap under a blank gutter rather than being cut, so every character of the script is reviewable.
	const scriptRows = (width: number): string[] => {
		const lines = source.split("\n");
		const gutter = String(lines.length).length;
		const room = Math.max(1, width - gutter - 2);
		return lines.flatMap((line, i) => {
			const pieces: string[] = [];
			let rest = line.replace(/\t/g, "  ");
			do {
				const cut = visibleWidth(rest) > room ? truncate(rest, room, "") : rest;
				pieces.push(cut);
				rest = rest.slice(cut.length);
			} while (rest);
			return pieces.map((p, j) => `${j ? " ".repeat(gutter) : muted(String(i + 1).padStart(gutter))}  ${p}`);
		});
	};

	return {
		render(width: number): string[] {
			const inner = Math.max(20, width - 4);
			const footer = showScript
				? "↑↓/jk scroll · PgUp/PgDn page · v or Esc back"
				: `↑↓/jk choose · Enter confirm · 1–${options.length} pick · v view script · Esc decline`;
			const choices = showScript ? [] : ["", ...options.map((o, i) => {
				const on = i === cursor;
				const text = `${i + 1}. ${o.label}`;
				return `${on ? theme.fg("accent", "❯") : " "} ${on ? theme.bold(theme.fg("accent", text)) : text}`;
			})];
			const body = showScript ? scriptRows(inner) : planRows(inner);
			// The card stays within the terminal: the body scrolls, the choices stay pinned.
			const room = Math.max(3, size().rows - 6 - choices.length);
			scroll = Math.max(0, Math.min(scroll, body.length - room));
			const shown = body.slice(scroll, scroll + room);
			const above = scroll > 0;
			const below = scroll + room < body.length;
			const title = ` Run workflow ${meta.name}? `;
			const hint = above || below ? muted(` ${above ? "↑" : ""}${below ? "↓" : ""} PgUp/PgDn `) : "";
			const top = `${border("╭─")}${theme.bold(theme.fg("accent", truncate(title, inner)))}${border("─".repeat(Math.max(0, inner + 1 - visibleWidth(title) - visibleWidth(hint))))}${hint}${border("╮")}`;
			return [
				top,
				...[...shown, ...choices].map(row => `${border("│")} ${fit(row, inner)} ${border("│")}`),
				border(`╰${"─".repeat(inner + 2)}╯`),
				` ${muted(truncate(footer, width - 1))}`,
			];
		},

		handleInput(data: string): void {
			const page = Math.max(1, size().rows - 12);
			if (data === "\x1b[5~" || data === "\x1b[6~") scroll = Math.max(0, scroll + (data === "\x1b[6~" ? page : -page));
			else if (showScript) {
				if (data === "\x1b[A" || data === "k") scroll = Math.max(0, scroll - 1);
				else if (data === "\x1b[B" || data === "j") scroll++;
				else if (data === "v" || data === "\x1b") { showScript = false; scroll = 0; }
			} else if (data === "\x1b[A" || data === "k") cursor = (cursor + options.length - 1) % options.length;
			else if (data === "\x1b[B" || data === "j") cursor = (cursor + 1) % options.length;
			else if (data === "v") { showScript = true; scroll = 0; }
			else if (data === "y") return finish("run");
			else if (data === "n" || data === "\x1b") return finish("decline");
			else if (/^[1-9]$/.test(data) || data === "\r" || data === "\n") {
				const index = /^[1-9]$/.test(data) ? Number(data) - 1 : cursor;
				const option = options[index];
				if (!option) return;
				cursor = index;
				if (option.choice === "script") { showScript = true; scroll = 0; }
				else return finish(option.choice);
			}
			requestRender();
		},
	};
}
