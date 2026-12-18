import {
	TypedEventTarget,
	areUint8ArraysEqual,
	isUint8Array,
} from "@zwave-js/shared";
import type { Database } from "@zwave-js/shared/bindings";
import { isArray, isObject } from "alcalzone-shared/typeguards";

import type { CommandClasses } from "../definitions/CommandClasses.js";
import {
	ZWaveError,
	ZWaveErrorCodes,
	isZWaveError,
} from "../error/ZWaveError.js";
import type { ValueMetadata } from "../values/Metadata.js";

import { type IndexEntry, ValueDBIndex } from "./ValueDBIndex.js";
import type {
	MetadataUpdatedArgs,
	SetValueOptions,
	ValueAddedArgs,
	ValueID,
	ValueNotificationArgs,
	ValueRemovedArgs,
	ValueUpdatedArgs,
} from "./_Types.js";

type ValueAddedCallback = (args: ValueAddedArgs) => void;
type ValueUpdatedCallback = (args: ValueUpdatedArgs) => void;
type ValueRemovedCallback = (args: ValueRemovedArgs) => void;
type ValueNotificationCallback = (args: ValueNotificationArgs) => void;
type MetadataUpdatedCallback = (args: MetadataUpdatedArgs) => void;

interface ValueDBEventCallbacks {
	"value added": ValueAddedCallback;
	"value updated": ValueUpdatedCallback;
	"value removed": ValueRemovedCallback;
	"value notification": ValueNotificationCallback;
	"metadata updated": MetadataUpdatedCallback;
}

type ValueDBEvents = Extract<keyof ValueDBEventCallbacks, string>;

export function isValueID(param: Record<any, any>): param is ValueID {
	// commandClass is mandatory and must be numeric
	if (typeof param.commandClass !== "number") return false;
	// property is mandatory and must be a number or string
	if (
		typeof param.property !== "number"
		&& typeof param.property !== "string"
	) {
		return false;
	}
	// propertyKey is optional and must be a number or string
	if (
		param.propertyKey != undefined
		&& typeof param.propertyKey !== "number"
		&& typeof param.propertyKey !== "string"
	) {
		return false;
	}
	// endpoint is optional and must be a number
	if (param.endpoint != undefined && typeof param.endpoint !== "number") {
		return false;
	}
	return true;
}

export function assertValueID(
	param: Record<any, any>,
): asserts param is ValueID {
	if (!isValueID(param)) {
		throw new ZWaveError(
			`Invalid ValueID passed!`,
			ZWaveErrorCodes.Argument_Invalid,
		);
	}
}

/**
 * Ensures all Value ID properties are in the same order and there are no extraneous properties.
 * A normalized value ID can be used as a database key */
export function normalizeValueID(valueID: ValueID): ValueID {
	// valueIdToString is used by all other methods of the Value DB.
	// Since those may be called by unsanitized value IDs, we need
	// to make sure we have a valid value ID at our hands
	assertValueID(valueID);
	const { commandClass, endpoint, property, propertyKey } = valueID;

	const normalized: ValueID = {
		commandClass,
		endpoint: endpoint ?? 0,
		property,
	};
	if (propertyKey != undefined) normalized.propertyKey = propertyKey;
	return normalized;
}

export function valueIdToString(valueID: ValueID): string {
	return JSON.stringify(normalizeValueID(valueID));
}

/**
 * Compares two values and checks if they are equal.
 * This is a portable, but weak version of isDeepStrictEqual, limited to the types of values
 * that can be stored in the Value DB.
 */
export function valueEquals(a: unknown, b: unknown): boolean {
	switch (typeof a) {
		case "bigint":
		case "boolean":
		case "number":
		case "string":
		case "undefined":
			return a === b;

		case "function":
		case "symbol":
			// These cannot be stored in the value DB
			return false;
	}

	if (a === null) return b === null;

	if (isUint8Array(a)) {
		return isUint8Array(b) && areUint8ArraysEqual(a, b);
	}

	if (isArray(a)) {
		return (
			isArray(b)
			&& a.length === b.length
			&& a.every((v, i) => valueEquals(v, b[i]))
		);
	}

	if (isObject(a)) {
		if (!isObject(b)) return false;
		const allKeys = new Set([...Object.keys(a), ...Object.keys(b)]);
		return [...allKeys].every((k) =>
			valueEquals((a as any)[k], (b as any)[k]),
		);
	}

	return false;
}

/**
 * The value store for a single node
 */
export class ValueDB extends TypedEventTarget<ValueDBEventCallbacks> {
	// This is a wrapper around the driver's on-disk value and metadata key value stores

	/**
	 * @param nodeId The ID of the node this Value DB belongs to
	 * @param valueDB The DB instance which stores values
	 * @param metadataDB The DB instance which stores metadata
	 * @param ownKeys An optional pre-created index of this ValueDB's own keys
	 */
	public constructor(
		nodeId: number,
		valueDB: Database<unknown>,
		metadataDB: Database<ValueMetadata>,
		ownKeys?: Set<string>,
	) {
		super();
		this.nodeId = nodeId;
		this._db = valueDB;
		this._metadata = metadataDB;

		this._index = ownKeys
			? ValueDBIndex.fromKeys(nodeId, ownKeys)
			: this.buildIndex();
	}

	private nodeId: number;
	private _db: Database<unknown>;
	private _metadata: Database<ValueMetadata>;
	private _index: ValueDBIndex;

	private buildIndex(): ValueDBIndex {
		const prefix = `{"nodeId":${this.nodeId},`;
		const index = new ValueDBIndex(this.nodeId);
		for (const key of this._db.keys()) {
			if (key.startsWith(prefix)) index.addKey(key);
		}
		for (const key of this._metadata.keys()) {
			if (key.startsWith(prefix)) index.addKey(key);
		}
		return index;
	}

	private valueIdToDBKey(valueID: ValueID): string {
		return JSON.stringify({
			nodeId: this.nodeId,
			...normalizeValueID(valueID),
		});
	}

	/**
	 * Stores a value for a given value id
	 */
	public setValue(
		valueId: ValueID,
		value: unknown,
		options: SetValueOptions = {},
	): void {
		let dbKey: string;
		try {
			dbKey = this.valueIdToDBKey(valueId);
		} catch (e) {
			if (
				isZWaveError(e)
				&& e.code === ZWaveErrorCodes.Argument_Invalid
				&& options.noThrow === true
			) {
				// ignore invalid value IDs
				return;
			}
			throw e;
		}

		if (options.stateful !== false) {
			const cbArg: ValueAddedArgs | ValueUpdatedArgs = {
				...valueId,
				newValue: value,
			};
			let event: ValueDBEvents;
			if (this._db.has(dbKey)) {
				event = "value updated";
				(cbArg as ValueUpdatedArgs).prevValue = this._db.get(dbKey);
				if (options.source) {
					(cbArg as ValueUpdatedArgs).source = options.source;
				}
			} else {
				event = "value added";
			}

			this._index.addKey(dbKey);
			this._db.set(dbKey, value, options.updateTimestamp !== false);
			if (valueId.commandClass >= 0 && options.noEvent !== true) {
				this.emit(event, cbArg);
			}
		} else if (valueId.commandClass >= 0) {
			// For non-stateful values just emit a notification
			this.emit("value notification", {
				...valueId,
				value,
			});
		}
	}

	/**
	 * Removes a value for a given value id
	 */
	public removeValue(
		valueId: ValueID,
		options: SetValueOptions = {},
	): boolean {
		const dbKey: string = this.valueIdToDBKey(valueId);
		if (!this._metadata.has(dbKey)) {
			this._index.delete(dbKey);
		}
		if (this._db.has(dbKey)) {
			const prevValue = this._db.get(dbKey);
			this._db.delete(dbKey);

			if (valueId.commandClass >= 0 && options.noEvent !== true) {
				const cbArg: ValueRemovedArgs = {
					...valueId,
					prevValue,
				};
				this.emit("value removed", cbArg);
			}
			return true;
		}
		return false;
	}

	/**
	 * Retrieves a value for a given value id
	 */
	public getValue<T = unknown>(valueId: ValueID): T | undefined {
		const key = this.valueIdToDBKey(valueId);
		return this._db.get(key) as T | undefined;
	}

	/**
	 * Checks if a value for a given value id exists in this ValueDB
	 */
	public hasValue(valueId: ValueID): boolean {
		const key = this.valueIdToDBKey(valueId);
		return this._db.has(key);
	}

	/** Returns all values whose id matches the given predicate */
	public findValues(
		predicate: (id: ValueID) => boolean,
	): (ValueID & { value: unknown })[] {
		const ret: ReturnType<ValueDB["findValues"]> = [];
		for (const entry of this._index.entries()) {
			if (!this._db.has(entry.key)) continue;
			const valueId = toValueID(entry);
			if (predicate(valueId)) {
				ret.push({ ...valueId, value: this._db.get(entry.key) });
			}
		}
		return ret;
	}

	/**
	 * Returns all values that are stored for a given CC.
	 * With `filter`, returns only the values of `filter.endpoint`, and of `filter.property` if it is set.
	 * The result has the same entries in the same order as `getValues(forCC)` filtered by these fields.
	 */
	public getValues(
		forCC: CommandClasses,
		filter?: { endpoint: number; property?: string | number },
	): (ValueID & { value: unknown })[] {
		const ret: ReturnType<ValueDB["getValues"]> = [];
		const entries = this._index.ofCC(forCC);
		if (!entries) return ret;
		const endpoint = filter ? (filter.endpoint ?? 0) : undefined;
		const property = filter?.property;
		for (const entry of entries) {
			if (endpoint !== undefined && entry.endpoint !== endpoint) continue;
			if (property !== undefined && entry.property !== property) continue;
			if (!this._db.has(entry.key)) continue;
			ret.push(withValue(entry, this._db.get(entry.key)));
		}
		return ret;
	}

	/**
	 * Returns when the given value id was last updated
	 */
	public getTimestamp(valueId: ValueID): number | undefined {
		const key = this.valueIdToDBKey(valueId);
		return this._db.getTimestamp(key);
	}

	/** Clears all values from the value DB */
	public clear(options: SetValueOptions = {}): void {
		for (const entry of this._index.entries()) {
			const key = entry.key;
			const emitEvents =
				entry.commandClass >= 0 && options.noEvent !== true;

			if (this._db.has(key)) {
				const prevValue = this._db.get(key);
				this._db.delete(key);

				if (emitEvents) {
					const cbArg: ValueRemovedArgs = {
						...toValueID(entry),
						prevValue,
					};
					this.emit("value removed", cbArg);
				}
			}
			if (this._metadata.has(key)) {
				this._metadata.delete(key);

				if (emitEvents) {
					const cbArg: MetadataUpdatedArgs = {
						...toValueID(entry),
						metadata: undefined,
					};
					this.emit("metadata updated", cbArg);
				}
			}
		}
		// Delete keys without an entry silently because they have no valid value ID
		for (const key of this._index.rejectedKeys()) {
			if (this._db.has(key)) this._db.delete(key);
			if (this._metadata.has(key)) this._metadata.delete(key);
		}
		this._index.clear();
	}

	/**
	 * Stores metadata for a given value id
	 */
	public setMetadata(
		valueId: ValueID,
		metadata: ValueMetadata | undefined,
		options: SetValueOptions = {},
	): void {
		let dbKey: string;
		try {
			dbKey = this.valueIdToDBKey(valueId);
		} catch (e) {
			if (
				isZWaveError(e)
				&& e.code === ZWaveErrorCodes.Argument_Invalid
				&& options.noThrow === true
			) {
				// ignore invalid value IDs
				return;
			}
			throw e;
		}

		// Avoid emitting events when nothing actually changed
		const existing = this._metadata.get(dbKey);
		if (valueEquals(existing, metadata)) return;

		if (metadata) {
			this._index.addKey(dbKey);
			this._metadata.set(dbKey, metadata);
		} else {
			if (!this._db.has(dbKey)) {
				this._index.delete(dbKey);
			}
			this._metadata.delete(dbKey);
		}

		const cbArg: MetadataUpdatedArgs = {
			...valueId,
			metadata,
		};
		if (valueId.commandClass >= 0 && options.noEvent !== true) {
			this.emit("metadata updated", cbArg);
		}
	}

	/**
	 * Checks if metadata for a given value id exists in this ValueDB
	 */
	public hasMetadata(valueId: ValueID): boolean {
		const key = this.valueIdToDBKey(valueId);
		return this._metadata.has(key);
	}

	/**
	 * Retrieves metadata for a given value id
	 */
	public getMetadata(valueId: ValueID): ValueMetadata | undefined {
		const key = this.valueIdToDBKey(valueId);
		return this._metadata.get(key);
	}

	/**
	 * Returns all metadata that is stored for a given CC.
	 * With `filter`, returns only the metadata of `filter.endpoint`, and of `filter.property` if it is set.
	 * The result has the same entries in the same order as `getAllMetadata(forCC)` filtered by these fields.
	 */
	public getAllMetadata(
		forCC: CommandClasses,
		filter?: { endpoint: number; property?: string | number },
	): (ValueID & {
		metadata: ValueMetadata;
	})[] {
		const ret: ReturnType<ValueDB["getAllMetadata"]> = [];
		const entries = this._index.ofCC(forCC);
		if (!entries) return ret;
		const endpoint = filter ? (filter.endpoint ?? 0) : undefined;
		const property = filter?.property;
		for (const entry of entries) {
			if (endpoint !== undefined && entry.endpoint !== endpoint) continue;
			if (property !== undefined && entry.property !== property) continue;
			if (!this._metadata.has(entry.key)) continue;
			ret.push(withMetadata(entry, this._metadata.get(entry.key)!));
		}
		return ret;
	}

	/** Returns all values whose id matches the given predicate */
	public findMetadata(predicate: (id: ValueID) => boolean): (ValueID & {
		metadata: ValueMetadata;
	})[] {
		const ret: ReturnType<ValueDB["findMetadata"]> = [];
		for (const entry of this._index.entries()) {
			if (!this._metadata.has(entry.key)) continue;
			const valueId = toValueID(entry);
			if (predicate(valueId)) {
				ret.push({
					...valueId,
					metadata: this._metadata.get(entry.key)!,
				});
			}
		}
		return ret;
	}
}

// Results list their properties in this order and have a propertyKey only if the key has one
function toValueID(entry: IndexEntry): ValueID {
	return entry.propertyKey === undefined
		? {
				commandClass: entry.commandClass,
				endpoint: entry.endpoint,
				property: entry.property,
			}
		: {
				commandClass: entry.commandClass,
				endpoint: entry.endpoint,
				property: entry.property,
				propertyKey: entry.propertyKey,
			};
}

function withValue(
	entry: IndexEntry,
	value: unknown,
): ValueID & { value: unknown } {
	return entry.propertyKey === undefined
		? {
				commandClass: entry.commandClass,
				endpoint: entry.endpoint,
				property: entry.property,
				value,
			}
		: {
				commandClass: entry.commandClass,
				endpoint: entry.endpoint,
				property: entry.property,
				propertyKey: entry.propertyKey,
				value,
			};
}

function withMetadata(
	entry: IndexEntry,
	metadata: ValueMetadata,
): ValueID & { metadata: ValueMetadata } {
	return entry.propertyKey === undefined
		? {
				commandClass: entry.commandClass,
				endpoint: entry.endpoint,
				property: entry.property,
				metadata,
			}
		: {
				commandClass: entry.commandClass,
				endpoint: entry.endpoint,
				property: entry.property,
				propertyKey: entry.propertyKey,
				metadata,
			};
}

/**
 * Really dumb but very fast way to parse one-lined JSON strings of the following schema
 * {
 *     nodeId: number,
 *     commandClass: number,
 *     endpoint: number,
 *     property: string | number,
 *     propertyKey: string | number,
 * }
 *
 * In benchmarks this was about 58% faster than JSON.parse
 */
export function dbKeyToValueIdFast(key: string): { nodeId: number } & ValueID {
	let start = 10; // {"nodeId":
	if (key.charCodeAt(start - 1) !== 58) {
		console.error(key.slice(start - 1));
		throw new Error("Invalid input format!");
	}
	let end = start + 1;
	const len = key.length;

	while (end < len && key.charCodeAt(end) !== 44) end++;
	const nodeId = parseInt(key.slice(start, end));

	start = end + 16; // ,"commandClass":
	if (key.charCodeAt(start - 1) !== 58) {
		throw new Error("Invalid input format!");
	}
	end = start + 1;
	while (end < len && key.charCodeAt(end) !== 44) end++;
	const commandClass = parseInt(key.slice(start, end));

	start = end + 12; // ,"endpoint":
	if (key.charCodeAt(start - 1) !== 58) {
		throw new Error("Invalid input format!");
	}
	end = start + 1;
	while (end < len && key.charCodeAt(end) !== 44) end++;
	const endpoint = parseInt(key.slice(start, end));

	start = end + 12; // ,"property":
	if (key.charCodeAt(start - 1) !== 58) {
		throw new Error("Invalid input format!");
	}

	let property;
	if (key.charCodeAt(start) === 34) {
		start++; // skip leading "
		end = start + 1;
		while (end < len && key.charCodeAt(end) !== 34) end++;
		property = key.slice(start, end);
		end++; // skip trailing "
	} else {
		end = start + 1;
		while (
			end < len
			&& key.charCodeAt(end) !== 44
			&& key.charCodeAt(end) !== 125
		) {
			end++;
		}
		property = parseInt(key.slice(start, end));
	}

	if (key.charCodeAt(end) !== 125) {
		let propertyKey;
		start = end + 15; // ,"propertyKey":
		if (key.charCodeAt(start - 1) !== 58) {
			throw new Error("Invalid input format!");
		}
		if (key.charCodeAt(start) === 34) {
			start++; // skip leading "
			end = start + 1;
			while (end < len && key.charCodeAt(end) !== 34) end++;
			propertyKey = key.slice(start, end);
			end++; // skip trailing "
		} else {
			end = start + 1;
			while (
				end < len
				&& key.charCodeAt(end) !== 44
				&& key.charCodeAt(end) !== 125
			) {
				end++;
			}
			propertyKey = parseInt(key.slice(start, end));
		}
		return {
			nodeId,
			commandClass,
			endpoint,
			property,
			propertyKey,
		};
	} else {
		return {
			nodeId,
			commandClass,
			endpoint,
			property,
		};
	}
}

/** Extracts an index for each node from one or more JSONL DBs */
export function indexDBsByNode(
	databases: Database<unknown>[],
): Map<number, Set<string>> {
	const indexes = new Map<number, Set<string>>();
	for (const db of databases) {
		for (const key of db.keys()) {
			const nodeId = extractNodeIdFromDBKeyFast(key);
			if (nodeId == undefined) continue;
			if (!indexes.has(nodeId)) {
				indexes.set(nodeId, new Set());
			}
			indexes.get(nodeId)!.add(key);
		}
	}
	return indexes;
}

function extractNodeIdFromDBKeyFast(key: string): number | undefined {
	const start = 10; // {"nodeId":
	if (key.charCodeAt(start - 1) !== 58) {
		// Invalid input format for a node value, assume it is for the driver
		return undefined;
	}
	let end = start + 1;
	const len = key.length;

	while (end < len && key.charCodeAt(end) !== 44) end++;
	return parseInt(key.slice(start, end));
}
