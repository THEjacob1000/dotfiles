// generated-by: numen-sync
/**
 * Runs one workflow script body on its own thread, so a script that never
 * yields cannot freeze the OMP session and `stop()` can terminate it.
 *
 * The body runs in a fresh `node:vm` context: none of Bun, process, fetch or
 * require exist there, clocks and randomness throw, and every helper reaches
 * the runtime only by message. This is not a security boundary (the model that
 * writes the script already has a shell); it keeps the script to
 * orchestration and keeps a relaunch deterministic.
 */
// node:vm: Bun has no realm API of its own.
import vm from "node:vm";
import { wrap } from "./script";

export const MAX_FANOUT = 4096;

declare const self: Worker;

export type FromScript =
	| { type: "agent"; id: number; prompt: unknown; options: unknown }
	| { type: "phase"; title: string }
	| { type: "log"; message: string }
	| { type: "done"; result: unknown }
	| { type: "error"; message: string; stop: boolean };

export type ToScript =
	| { type: "start"; body: string; args: unknown }
	| { type: "reply"; id: number; ok: true; value: unknown }
	| { type: "reply"; id: number; ok: false; message: string; stop: boolean };

const DETERMINISM = `(() => {
	const RealDate = Date;
	const refuse = what => { throw new Error(what + " is unavailable in workflow scripts; pass a timestamp in through args"); };
	function DetDate(...a) {
		if (!new.target) refuse("Date()");
		if (a.length === 0) refuse("new Date()");
		return Reflect.construct(RealDate, a, new.target);
	}
	Object.setPrototypeOf(DetDate, RealDate);
	DetDate.prototype = RealDate.prototype;
	DetDate.now = () => refuse("Date.now()");
	globalThis.Date = DetDate;
	Math.random = () => refuse("Math.random()");
})()`;

class StopError extends Error {}

const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
let seq = 0;
const post = (message: FromScript): void => self.postMessage(message);
const plain = (value: unknown): unknown => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

function agent(prompt: unknown, options?: unknown): Promise<unknown> {
	const id = ++seq;
	const { promise, resolve, reject } = Promise.withResolvers<unknown>();
	pending.set(id, { resolve, reject });
	post({ type: "agent", id, prompt, options: plain(options) });
	return promise;
}

async function fanOut(tasks: unknown): Promise<unknown[]> {
	if (!Array.isArray(tasks)) throw new TypeError("expected an array");
	if (tasks.length > MAX_FANOUT) throw new RangeError(`at most ${MAX_FANOUT} items per parallel() or pipeline() call, got ${tasks.length}`);
	return Promise.all(tasks.map(async task => {
		try { return await task(); } catch (error) {
			if (error instanceof StopError) throw error;
			return null;
		}
	}));
}

function start(body: string, args: unknown): void {
	const context = vm.createContext({});
	vm.runInContext(DETERMINISM, context);
	const script = vm.runInContext(wrap(body), context) as (...helpers: unknown[]) => Promise<unknown>; // the wrapper evaluates to this arrow
	script(
		agent,
		(items: unknown, fn: (item: unknown, index: number) => Promise<unknown>) =>
			Array.isArray(items) ? fanOut(items.map((item, i) => () => fn(item, i))) : Promise.reject(new TypeError("pipeline() expects an array")),
		fanOut,
		(title: unknown) => post({ type: "phase", title: String(title) }),
		(message: unknown) => post({ type: "log", message: String(message) }),
		args,
	).then(
		result => post({ type: "done", result: plain(result) }),
		error => post({ type: "error", message: error instanceof Error ? error.message : String(error), stop: error instanceof StopError }),
	);
}

self.onmessage = (event: MessageEvent<ToScript>) => {
	const message = event.data;
	if (message.type === "start") { start(message.body, message.args); return; }
	const waiter = pending.get(message.id);
	pending.delete(message.id);
	if (!waiter) return;
	if (message.ok) waiter.resolve(message.value);
	else waiter.reject(message.stop ? new StopError(message.message) : new Error(message.message));
};
