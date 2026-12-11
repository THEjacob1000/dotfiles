// generated-by: numen-sync
import { appendFile, mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { ExtensionAPI } from "@oh-my-pi/pi-coding-agent";

export default function problemReport(pi: ExtensionAPI): void {
	const parameters = pi.arktype({
		kind: "'missing_file' | 'credential' | 'tool_failure' | 'environment' | 'task_spec' | 'other'",
		detail: "1 <= string <= 4096",
	});
	pi.registerTool<typeof parameters>({
		name: "report_problem",
		label: "Report Problem",
		description: "Record a problem with the task or environment for later harness fixes, especially in unattended runs. Examples: a file the task names is missing, a credential fails, a tool fails without an error, or instructions conflict. Leave out secrets. This report does not replace telling the user.",
		loadMode: "essential",
		parameters,
		async execute(_id, { kind, detail }, _signal, _update, ctx) {
			const dir = join(process.env.XDG_STATE_HOME || join(homedir(), ".local", "state"), "numen");
			const record = {
				at: new Date().toISOString(), kind, detail, cwd: ctx.cwd,
				sessionId: ctx.sessionManager.getSessionId(), agentId: ctx.agent.id, agentKind: ctx.agent.kind,
			};
			await mkdir(dir, { recursive: true, mode: 0o700 });
			await appendFile(join(dir, "problem-reports.jsonl"), `${JSON.stringify(record)}\n`, { mode: 0o600 });
			return { content: [{ type: "text", text: "Problem recorded locally." }] };
		},
	});
}
