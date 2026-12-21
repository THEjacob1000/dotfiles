// generated-by: numen-sync
import { spawn } from "node:child_process";
import type { CommandConfig } from "./recall";

const MAX_REQUEST = 256 * 1024;
const MAX_CONTENT_BYTES = 64 * 1024;
const MAX_RESPONSE = 1024;
const TIMEOUT_MS = 2500;

export class CaptureError extends Error {
	constructor(readonly category: "aborted" | "too-large" | "timeout" | "transport" | "protocol" | "queue-full" | "queue-busy") {
		super(category);
	}
}

export function capture(command: CommandConfig, itemId: string, content: string, ttlSeconds: number, signal?: AbortSignal): Promise<void> {
	if (signal?.aborted) return Promise.reject(new CaptureError("aborted"));
	const now = Date.now();
	const request = Buffer.from(`${JSON.stringify({ version: 1, source: "omp_prompt", item_id: itemId,
		observed_at: new Date(now).toISOString(), expires_at: new Date(now + ttlSeconds * 1000).toISOString(), content })}\n`);
	if (Buffer.byteLength(content) > MAX_CONTENT_BYTES || request.length > MAX_REQUEST) return Promise.reject(new CaptureError("too-large"));
	const { promise, resolve, reject } = Promise.withResolvers<void>();
	const child = spawn(command.command, command.args, { stdio: ["pipe", "pipe", "ignore"] });
	let failure: CaptureError | undefined;
	let response = Buffer.alloc(0);
	let escalation: NodeJS.Timeout | undefined;
	const stop = (error: CaptureError) => {
		if (failure) return;
		failure = error;
		child.kill("SIGTERM");
		escalation = setTimeout(() => {
			child.kill("SIGKILL");
			child.stdin.destroy();
			child.stdout.destroy();
		}, 200);
		escalation.unref();
	};
	const onAbort = () => stop(new CaptureError("aborted"));
	const timer = setTimeout(() => stop(new CaptureError("timeout")), TIMEOUT_MS);
	signal?.addEventListener("abort", onAbort, { once: true });
	child.on("error", () => stop(new CaptureError("transport")));
	child.stdin.on("error", () => stop(new CaptureError("transport")));
	child.stdout.on("data", (chunk: Buffer) => {
		if (failure) return;
		if (response.length + chunk.length > MAX_RESPONSE) return stop(new CaptureError("protocol"));
		response = Buffer.concat([response, chunk]);
	});
	child.on("close", code => {
		clearTimeout(timer);
		clearTimeout(escalation);
		signal?.removeEventListener("abort", onAbort);
		// Do not release the next capture until this writer has exited.
		if (failure) return reject(failure);
		if (code !== 0 || response.length < 2 || response[response.length - 1] !== 10 || response.subarray(0, -1).includes(10)) {
			return reject(new CaptureError("transport"));
		}
		let value: unknown;
		try {
			value = JSON.parse(response.subarray(0, -1).toString("utf8"));
		} catch {
			return reject(new CaptureError("protocol"));
		}
		if (!value || typeof value !== "object" || !("ok" in value)) return reject(new CaptureError("protocol"));
		if (value.ok === false && "error" in value) {
			if (value.error === "QUEUE_FULL") return reject(new CaptureError("queue-full"));
			if (value.error === "QUEUE_BUSY") return reject(new CaptureError("queue-busy"));
			return reject(new CaptureError("protocol"));
		}
		if (value.ok !== true || !("status" in value) || (value.status !== "queued" && value.status !== "duplicate")) return reject(new CaptureError("protocol"));
		resolve();
	});
	child.stdin.end(request);
	if (signal?.aborted) onAbort();
	return promise;
}
