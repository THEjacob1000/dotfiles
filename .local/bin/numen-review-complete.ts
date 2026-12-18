import { realpathSync } from "node:fs";
import { basename, join } from "node:path";
import type * as PiAi from "@oh-my-pi/pi-ai";
import type * as PiAiError from "@oh-my-pi/pi-ai/error";
import type * as PiCodingAgent from "@oh-my-pi/pi-coding-agent";

export interface CompletionArgs {
	modelId: string;
	maxTokens: number;
}

type ErrorCode = "args" | "auth" | "transport";

class CompletionError extends Error {
	constructor(readonly code: ErrorCode) {
		super(code);
	}
}

interface Dependencies {
	complete(args: CompletionArgs, prompt: string): Promise<string>;
}

interface RunResult {
	code: number;
	stdout?: string;
	stderr?: string;
}

const USAGE = "usage: numen-review-complete <model-id> <max-output-tokens>";

export function parseArgs(args: string[]): CompletionArgs {
	if (args.length !== 2) throw new Error(USAGE);
	const [modelId, tokenText] = args;
	if (!modelId?.trim()) throw new Error("model id is required");
	const slash = modelId.indexOf("/");
	if (slash <= 0 || slash === modelId.length - 1) throw new Error("model id must be provider-qualified");
	if (!/^[1-9]\d*$/.test(tokenText ?? "")) throw new Error("tokens must be a positive integer");
	const maxTokens = Number(tokenText);
	if (!Number.isSafeInteger(maxTokens)) throw new Error("tokens must be a safe integer");
	return { modelId, maxTokens };
}

async function loadOmp() {
	const executable = Bun.which("omp");
	if (!executable) throw new CompletionError("transport");
	// Anchor resolution at the installed CLI, not the checkout or the run directory.
	const target = realpathSync(executable);
	const cli = basename(target) === "mise" && process.env.HOME
		? realpathSync(join(process.env.HOME, ".local/share/mise/installs/npm-oh-my-pi-pi-coding-agent/latest/bin/omp"))
		: target;
	return Promise.all([
		import(Bun.resolveSync("@oh-my-pi/pi-ai", cli)) as Promise<typeof PiAi>,
		import(Bun.resolveSync("@oh-my-pi/pi-ai/error", cli)) as Promise<typeof PiAiError>,
		import(Bun.resolveSync("@oh-my-pi/pi-coding-agent", cli)) as Promise<typeof PiCodingAgent>,
	]);
}

async function complete({ modelId, maxTokens }: CompletionArgs, prompt: string): Promise<string> {
	const [{ completeSimple }, { Flag, classify, classifyMessage, is }, { ModelRegistry, Settings, discoverAuthStorage }] =
		await loadOmp();
	const slash = modelId.indexOf("/");
	const provider = modelId.slice(0, slash);
	const id = modelId.slice(slash + 1);
	try {
		const registrySettings = await Settings.init({ cwd: process.cwd() });
		const authStorage = await discoverAuthStorage(undefined, { settings: registrySettings, cwd: process.cwd() });
		try {
			const registry = new ModelRegistry(authStorage, undefined, { settings: registrySettings });
			await registry.hydrateCredentialScopedModelCaches();
			const model = registry.find(provider, id);
			if (!model) throw new CompletionError("args");
			if (await registry.getApiKey(model) === undefined) throw new CompletionError("auth");
			const message = await completeSimple(
				model,
				{ messages: [{ role: "user", content: prompt, timestamp: Date.now() }] },
				{ apiKey: registry.resolver(model), maxTokens },
			);
			if (message.stopReason === "error" || message.stopReason === "aborted") {
				throw new CompletionError(is(classifyMessage(message), Flag.AuthFailed) ? "auth" : "transport");
			}
			return message.content
				.filter((part): part is Extract<(typeof message.content)[number], { type: "text" }> => part.type === "text")
				.map(part => part.text)
				.join("");
		} finally {
			authStorage.close();
		}
	} catch (error) {
		if (error instanceof CompletionError) throw error;
		throw new CompletionError(is(classify(error), Flag.AuthFailed) ? "auth" : "transport");
	}
}

export async function run(args: string[], prompt: string, dependencies: Dependencies = { complete }): Promise<RunResult> {
	let parsed: CompletionArgs;
	try {
		parsed = parseArgs(args);
	} catch {
		return { code: 2, stderr: "args\n" };
	}
	if (!prompt.trim()) return { code: 2, stderr: "prompt\n" };
	try {
		return { code: 0, stdout: await dependencies.complete(parsed, prompt) };
	} catch (error) {
		return { code: 1, stderr: `${error instanceof CompletionError ? error.code : "transport"}\n` };
	}
}

if (import.meta.main) {
	const result = await run(Bun.argv.slice(2), await Bun.stdin.text());
	if (result.stdout !== undefined) await Bun.write(Bun.stdout, result.stdout);
	if (result.stderr !== undefined) await Bun.write(Bun.stderr, result.stderr);
	// Provider SDK sockets and timers keep the loop alive after the one completion.
	process.exit(result.code);
}
