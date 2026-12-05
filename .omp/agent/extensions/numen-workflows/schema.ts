// generated-by: numen-sync
/**
 * Structured agent output: the JSON Schema subset workflow scripts use, a
 * static contradiction check run before any agent starts, and extraction of
 * the JSON value an agent ends its reply with.
 */

export type JsonSchema = {
	type?: string | string[];
	properties?: Record<string, JsonSchema>;
	required?: string[];
	additionalProperties?: boolean | JsonSchema;
	items?: JsonSchema;
	enum?: unknown[];
	minItems?: number;
	maxItems?: number;
};

const kind = (v: unknown): string =>
	v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v;

/** Throws when the schema provably contradicts itself, so the subagent never starts. */
export function checkSchema(schema: JsonSchema, path = "$"): void {
	if (typeof schema !== "object" || schema === null) throw new Error(`schema at ${path} must be an object`);
	if (schema.additionalProperties === false && schema.required)
		for (const key of schema.required)
			if (!schema.properties || !(key in schema.properties))
				throw new Error(`schema at ${path} requires "${key}" but additionalProperties: false rules it out`);
	if (schema.minItems !== undefined && schema.maxItems !== undefined && schema.minItems > schema.maxItems)
		throw new Error(`schema at ${path} has minItems > maxItems`);
	for (const [key, sub] of Object.entries(schema.properties ?? {})) checkSchema(sub, `${path}.${key}`);
	if (schema.items) checkSchema(schema.items, `${path}[]`);
	if (typeof schema.additionalProperties === "object") checkSchema(schema.additionalProperties, `${path}.*`);
}

/** Returns the first violation, or undefined when `value` conforms. */
export function validate(value: unknown, schema: JsonSchema, path = "$"): string | undefined {
	if (schema.enum && !schema.enum.some(e => JSON.stringify(e) === JSON.stringify(value))) return `${path} is not one of the allowed values`;
	if (schema.type) {
		const types = Array.isArray(schema.type) ? schema.type : [schema.type];
		const k = kind(value);
		if (!types.some(t => t === k || (t === "number" && k === "integer"))) return `${path} must be ${types.join(" | ")}, got ${k}`;
	}
	if (Array.isArray(value)) {
		if (schema.minItems !== undefined && value.length < schema.minItems) return `${path} needs at least ${schema.minItems} items`;
		if (schema.maxItems !== undefined && value.length > schema.maxItems) return `${path} allows at most ${schema.maxItems} items`;
		if (schema.items) for (let i = 0; i < value.length; i++) {
			const error = validate(value[i], schema.items, `${path}[${i}]`);
			if (error) return error;
		}
	} else if (kind(value) === "object") {
		const obj = value as Record<string, unknown>;
		for (const key of schema.required ?? []) if (!(key in obj)) return `${path}.${key} is required`;
		for (const [key, v] of Object.entries(obj)) {
			const sub = schema.properties?.[key];
			if (sub) {
				const error = validate(v, sub, `${path}.${key}`);
				if (error) return error;
			} else if (schema.additionalProperties === false) return `${path}.${key} is not allowed`;
			else if (typeof schema.additionalProperties === "object") {
				const error = validate(v, schema.additionalProperties, `${path}.${key}`);
				if (error) return error;
			}
		}
	}
}

/** The JSON value a reply ends with: the whole reply, else its last fenced block. */
export function extractJson(text: string): unknown {
	const trimmed = text.trim();
	try { return JSON.parse(trimmed); } catch { /* fall through to fenced blocks */ }
	const fences = [...trimmed.matchAll(/```(?:json)?\s*\n([\s\S]*?)```/g)];
	const last = fences.at(-1);
	if (!last) throw new Error("reply contains no JSON value");
	return JSON.parse(last[1]);
}

export function schemaInstruction(schema: JsonSchema): string {
	return `\n\nWhen you are done, reply with ONLY one JSON value (no prose, optionally inside a single \`\`\`json fence) matching this JSON Schema:\n${JSON.stringify(schema)}`;
}
