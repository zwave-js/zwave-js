import type { CommandClasses } from "../definitions/CommandClasses.js";

/** One key of a node that the value DB, the metadata DB or both hold */
export interface IndexEntry {
	readonly commandClass: CommandClasses;
	readonly endpoint: number;
	readonly property: string | number;
	// `propertyKey` is always an own property, so every entry has the same shape
	readonly propertyKey: string | number | undefined;
	readonly key: string;
}

function isFiniteNumber(value: unknown): value is number {
	return typeof value === "number" && Number.isFinite(value);
}

function isPropertyType(value: unknown): value is string | number {
	return typeof value === "string" || isFiniteNumber(value);
}

/**
 * Parses a value DB key. Returns undefined unless valueIdToDBKey would
 * produce exactly this string for the returned node ID and value ID.
 */
export function parseDBKey(
	key: string,
): { nodeId: number; entry: IndexEntry } | undefined {
	let parsed: unknown;
	try {
		parsed = JSON.parse(key);
	} catch {
		return;
	}
	if (typeof parsed !== "object" || parsed === null) return;

	const { nodeId, commandClass, endpoint, property, propertyKey } =
		parsed as Record<string, unknown>;
	if (
		!Number.isInteger(nodeId)
		|| !isFiniteNumber(commandClass)
		|| !isFiniteNumber(endpoint)
		|| !isPropertyType(property)
		|| (propertyKey !== undefined && !isPropertyType(propertyKey))
	) {
		return;
	}

	// This must match valueIdToDBKey in ValueDB.ts, including the field order
	const canonical =
		propertyKey === undefined
			? JSON.stringify({ nodeId, commandClass, endpoint, property })
			: JSON.stringify({
					nodeId,
					commandClass,
					endpoint,
					property,
					propertyKey,
				});
	if (canonical !== key) return;

	return {
		nodeId: nodeId as number,
		entry: {
			commandClass,
			endpoint,
			property,
			propertyKey,
			key,
		},
	};
}

/**
 * The keys of one node's value DB, each parsed once, in the order they were added.
 * Adding a key that is already indexed keeps its position.
 */
export class ValueDBIndex {
	public constructor(nodeId: number) {
		this.nodeId = nodeId;
	}

	/** Builds the index from keys in the order given. Keys that parseDBKey rejects or that belong to another node go to `rejectedKeys()` */
	public static fromKeys(
		nodeId: number,
		keys: Iterable<string>,
	): ValueDBIndex {
		const index = new ValueDBIndex(nodeId);
		for (const key of keys) index.addKey(key);
		return index;
	}

	private readonly nodeId: number;
	// Map and Set iterate in insertion order. Scans rely on this to return keys in the order they were added
	private readonly byKey = new Map<string, IndexEntry>();
	// Each set receives the same additions and removals as byKey
	private readonly byCC = new Map<CommandClasses, Set<IndexEntry>>();
	private readonly rejected = new Set<string>();

	public get size(): number {
		return this.byKey.size;
	}

	public has(key: string): boolean {
		return this.byKey.has(key);
	}

	public keys(): IterableIterator<string> {
		return this.byKey.keys();
	}

	public entries(): IterableIterator<IndexEntry> {
		return this.byKey.values();
	}

	/** Returns the live set of entries of the CC. Callers must not change it */
	public ofCC(cc: CommandClasses): ReadonlySet<IndexEntry> | undefined {
		return this.byCC.get(cc);
	}

	/**
	 * Appends the key. Does nothing if it is indexed already.
	 * Records it in `rejectedKeys()` if parseDBKey rejects it or if it belongs to another node.
	 */
	public addKey(key: string): void {
		if (this.byKey.has(key) || this.rejected.has(key)) return;

		const parsed = parseDBKey(key);
		if (parsed?.nodeId !== this.nodeId) {
			this.rejected.add(key);
			return;
		}
		const entry = parsed.entry;
		this.byKey.set(key, entry);
		let ccEntries = this.byCC.get(entry.commandClass);
		if (!ccEntries) {
			ccEntries = new Set();
			this.byCC.set(entry.commandClass, ccEntries);
		}
		ccEntries.add(entry);
	}

	public delete(key: string): void {
		const entry = this.byKey.get(key);
		if (!entry) {
			this.rejected.delete(key);
			return;
		}
		this.byKey.delete(key);
		const ccEntries = this.byCC.get(entry.commandClass)!;
		ccEntries.delete(entry);
		if (ccEntries.size === 0) this.byCC.delete(entry.commandClass);
	}

	/** Returns the keys passed to `addKey` that have no entry and were not deleted since */
	public rejectedKeys(): IterableIterator<string> {
		return this.rejected.values();
	}

	public clear(): void {
		this.byKey.clear();
		this.byCC.clear();
		this.rejected.clear();
	}
}
