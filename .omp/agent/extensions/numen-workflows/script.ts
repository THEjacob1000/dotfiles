// generated-by: numen-sync
/**
 * Workflow script parsing.
 *
 * A script is `export const meta = { … }` (a plain literal, parsed without
 * evaluating anything) followed by a body of plain JavaScript with top-level
 * `await`. The body itself runs in `script-worker.ts`.
 */
// node:vm: Bun has no API that compiles without running.
import vm from "node:vm";

/** Wraps a body as an async arrow; the script worker evaluates it inside a fresh context. */
export const wrap = (body: string): string => `(async (agent, pipeline, parallel, phase, log, args) => {"use strict";\n${body}\n})`;

export interface WorkflowMeta {
	name: string;
	description: string;
	phases?: string[];
}

export interface ParsedScript {
	meta?: WorkflowMeta;
	body: string;
}

const NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** Parses one JavaScript literal (object, array, string, number, boolean, null) at `start`. */
class LiteralParser {
	i: number;
	constructor(readonly src: string, start: number) { this.i = start; }

	fail(what: string): never { throw new SyntaxError(`meta must be a plain literal: ${what} at offset ${this.i}`); }

	skip(): void {
		for (;;) {
			const rest = this.src.slice(this.i);
			const ws = /^(?:\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/)/.exec(rest);
			if (!ws) return;
			this.i += ws[0].length;
		}
	}

	value(): unknown {
		this.skip();
		const c = this.src[this.i];
		if (c === "{") return this.object();
		if (c === "[") return this.array();
		if (c === "'" || c === '"' || c === "`") return this.string();
		const word = /^(?:true|false|null|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)(?![\w$])/i.exec(this.src.slice(this.i));
		if (!word) this.fail("unsupported value");
		this.i += word[0].length;
		return word[0] === "true" ? true : word[0] === "false" ? false : word[0] === "null" ? null : Number(word[0]);
	}

	string(): string {
		const quote = this.src[this.i++];
		let out = "";
		for (;;) {
			const c = this.src[this.i++];
			if (c === undefined) this.fail("unterminated string");
			if (c === quote) return out;
			if (quote === "`" && c === "$" && this.src[this.i] === "{") this.fail("template substitution");
			if (c === "\\") {
				const e = this.src[this.i++];
				const hex = (n: number) => {
					const digits = this.src.slice(this.i, this.i + n);
					if (digits.length !== n || !/^[0-9a-f]+$/i.test(digits)) this.fail("bad escape");
					this.i += n;
					return String.fromCharCode(parseInt(digits, 16));
				};
				const simple: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", v: "\v", 0: "\0" };
				out += e === "u" ? hex(4) : e === "x" ? hex(2) : (simple[e] ?? e);
			} else out += c;
		}
	}

	key(): string {
		this.skip();
		const c = this.src[this.i];
		if (c === "'" || c === '"') return this.string();
		const id = /^[A-Za-z_$][\w$]*/.exec(this.src.slice(this.i));
		if (!id) this.fail("unsupported key");
		this.i += id[0].length;
		return id[0];
	}

	object(): Record<string, unknown> {
		this.i++;
		const out: Record<string, unknown> = {};
		for (;;) {
			this.skip();
			if (this.src[this.i] === "}") { this.i++; return out; }
			const k = this.key();
			this.skip();
			if (this.src[this.i++] !== ":") this.fail("expected ':'");
			out[k] = this.value();
			this.skip();
			if (this.src[this.i] === ",") this.i++;
			else if (this.src[this.i] !== "}") this.fail("expected ',' or '}'");
		}
	}

	array(): unknown[] {
		this.i++;
		const out: unknown[] = [];
		for (;;) {
			this.skip();
			if (this.src[this.i] === "]") { this.i++; return out; }
			out.push(this.value());
			this.skip();
			if (this.src[this.i] === ",") this.i++;
			else if (this.src[this.i] !== "]") this.fail("expected ',' or ']'");
		}
	}
}

function toMeta(value: unknown): WorkflowMeta {
	if (typeof value !== "object" || value === null || Array.isArray(value)) throw new SyntaxError("meta must be an object");
	const { name, description, phases } = value as Record<string, unknown>;
	if (typeof name !== "string" || !NAME.test(name)) throw new SyntaxError("meta.name must be lowercase kebab-case");
	if (typeof description !== "string" || !description.trim()) throw new SyntaxError("meta.description is required");
	if (phases === undefined) return { name, description };
	if (!Array.isArray(phases)) throw new SyntaxError("meta.phases must be an array");
	return {
		name,
		description,
		phases: phases.map(p => {
			const title = typeof p === "string" ? p : (p as { title?: unknown } | null)?.title;
			if (typeof title !== "string") throw new SyntaxError("each meta.phases entry needs a title");
			return title;
		}),
	};
}

/** Splits a script into its literal `meta` block and its body. */
export function parseScript(source: string): ParsedScript {
	const head = /^(?:\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/)*export\s+const\s+meta\s*=\s*/.exec(source);
	let body = source;
	let meta: WorkflowMeta | undefined;
	if (head) {
		const parser = new LiteralParser(source, head[0].length);
		meta = toMeta(parser.value());
		parser.skip();
		if (source[parser.i] === ";") parser.i++;
		body = source.slice(parser.i);
	}
	return { meta, body };
}

/** Throws a `SyntaxError` when the body does not parse; runs nothing. */
export function checkSyntax(body: string): void {
	new vm.Script(wrap(body));
}
