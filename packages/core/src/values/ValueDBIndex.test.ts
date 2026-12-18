import { test } from "vitest";

import { normalizeValueID } from "./ValueDB.js";
import { type IndexEntry, ValueDBIndex, parseDBKey } from "./ValueDBIndex.js";
import type { ValueID } from "./_Types.js";

// `toDBKey` writes the same keys as valueIdToDBKey in ValueDB.ts
function toDBKey(nodeId: number, valueId: ValueID): string {
	return JSON.stringify({ nodeId, ...normalizeValueID(valueId) });
}

function createRandom(seed: number): () => number {
	return () => {
		seed = (seed * 1103515245 + 12345) & 0x7fffffff;
		return seed / 0x7fffffff;
	};
}

test("parseDBKey() returns the normalized value ID of every key valueIdToDBKey writes", (t) => {
	const valueIds: ValueID[] = [
		{ commandClass: 37, property: "currentValue" },
		{ commandClass: 37, endpoint: 2, property: "currentValue" },
		{ commandClass: 112, property: 3, propertyKey: 0xff00 },
		{ commandClass: 113, property: "Home Security", propertyKey: 0 },
		{ commandClass: 50, property: "value", propertyKey: "1" },
		{
			commandClass: 37.5 as number,
			endpoint: 0.5,
			property: 1.5,
			propertyKey: 2.5,
		},
		{ commandClass: 1e-7 as number, property: 1e21, propertyKey: 5e-324 },
		{ commandClass: 37, endpoint: -0, property: -0, propertyKey: -0 },
		{ commandClass: -1 as number, property: "" },
		{ commandClass: 37, property: "a\\b", propertyKey: "line\nbreak" },
		{ commandClass: 37, property: 'k"x', propertyKey: "tab\t" },
		{ commandClass: 37, property: "\ud800", propertyKey: "ä\u{1f600}" },
		{ commandClass: 37, property: ',"commandClass":38,' },
	];

	// Every written key parses to the node ID and the normalized value ID
	for (const valueId of valueIds) {
		const key = toDBKey(7, valueId);
		// The key stores -0 as 0
		const normalized: ValueID = JSON.parse(
			JSON.stringify(normalizeValueID(valueId)),
		);
		const parsed = parseDBKey(key);
		t.expect(parsed).toStrictEqual({
			nodeId: 7,
			entry: {
				commandClass: normalized.commandClass,
				endpoint: normalized.endpoint,
				property: normalized.property,
				propertyKey: normalized.propertyKey,
				key,
			},
		});
	}

	// A key written from -0 parses to +0
	const parsed = parseDBKey(toDBKey(7, { commandClass: 37, property: -0 }));
	t.expect(Object.is(parsed?.entry.property, 0)).toBe(true);
});

test("parseDBKey() rejects keys that valueIdToDBKey does not write", (t) => {
	const keys = [
		// NaN and Infinity are written as null
		toDBKey(7, { commandClass: 37, property: NaN }),
		toDBKey(7, { commandClass: 37, property: "p", propertyKey: Infinity }),
		toDBKey(7, { commandClass: NaN, property: "p" }),
		`{"nodeId":7,"commandClass":37,"property":"currentValue"}`,
		`{"nodeId":7,"commandClass":37x,"endpoint":0,"property":"currentValue"}`,
		`{"nodeId":7,"commandClass": 37,"endpoint":0,"property":"currentValue"}`,
		`{"nodeId":7,"commandClass":037,"endpoint":0,"property":"currentValue"}`,
		`{"nodeId":7,"commandClass":37.0,"endpoint":0,"property":"currentValue"}`,
		`{"nodeId":7,"commandClass":0x25,"endpoint":0,"property":"currentValue"}`,
		`{"nodeId":7,"commandClass":1e21,"endpoint":0,"property":"currentValue"}`,
		`{"nodeId":7,"endpoint":0,"commandClass":37,"property":"currentValue"}`,
		`{"nodeId":7,"commandClass":37,"endpoint":0,"property":"currentValue"} `,
		`{"nodeId":7,"commandClass":37,"endpoint":0,"property":"currentValue"}x`,
		`{"nodeId":7,"commandClass":37,"endpoint":0,"property":"currentValue","propertyKey":null}`,
		`{"nodeId":7,"commandClass":37,"endpoint":0,"property":"currentValue","propertyKey":1,"x":1}`,
		`{"nodeId":7,"commandClass":37,"endpoint":0,"property":{"a":1}}`,
		`{"nodeId":7,"commandClass":37,"endpoint":0,"property":"\\u0061"}`,
		`{"nodeId":7,"commandClass":37,"endpoint":0,"property":"curr`,
		`{"nodeId":7,"commandClass":37,"endpoint<\u0011"property":"x"}`,
		`{"nodeId":7.5,"commandClass":37,"endpoint":0,"property":"currentValue"}`,
		`{"nodeId":"7","commandClass":37,"endpoint":0,"property":"currentValue"}`,
		`[7,37,0,"currentValue"]`,
		`null`,
		`garbage`,
		``,
	];

	// `parseDBKey()` rejects every key
	for (const key of keys) {
		t.expect(parseDBKey(key), key).toBeUndefined();
	}
});

test("parseDBKey() accepts a corrupted key only if valueIdToDBKey writes it back unchanged", (t) => {
	const valueIds: ValueID[] = [
		{ commandClass: 37, endpoint: 1, property: "currentValue" },
		{ commandClass: 112, property: 12, propertyKey: 255 },
		{
			commandClass: 113,
			endpoint: 3,
			property: "Access Control",
			propertyKey: "Door state",
		},
	];
	const replacements = '0123456789.-+eE",:{}[] \\nx'.split("");
	const random = createRandom(4711);
	let accepted = 0;
	// Replace, insert or remove one character of a valid key 3000 times
	for (let i = 0; i < 3000; i++) {
		const original = toDBKey(10 + (i % 3), valueIds[i % valueIds.length]);
		const pos = Math.floor(random() * original.length);
		const char = replacements[Math.floor(random() * replacements.length)];
		const mode = random();
		let key: string;
		if (mode < 0.4) {
			key = original.slice(0, pos) + char + original.slice(pos + 1);
		} else if (mode < 0.7) {
			key = original.slice(0, pos) + char + original.slice(pos);
		} else {
			key = original.slice(0, pos) + original.slice(pos + 1);
		}

		// An accepted key must be what toDBKey writes for the parsed IDs
		const parsed = parseDBKey(key);
		if (!parsed) continue;
		accepted++;
		const { commandClass, endpoint, property, propertyKey } = parsed.entry;
		const valueId: ValueID = { commandClass, endpoint, property };
		if (propertyKey !== undefined) valueId.propertyKey = propertyKey;
		t.expect(toDBKey(parsed.nodeId, valueId), key).toBe(key);
		t.expect(parsed.entry.key).toBe(key);
	}
	// Changed digits and string characters must still parse
	t.expect(accepted).toBeGreaterThan(100);
});

test("ValueDBIndex keeps each CC set equal to the index filtered by that CC, in the same order", (t) => {
	const random = createRandom(1234);
	const pick = <T>(items: readonly T[]): T =>
		items[Math.floor(random() * items.length)];
	const ccs = [32, 37, 38, 37.5, 112];
	const properties = [0, 1, "1", "currentValue", 'q"x'];
	// Build a pool of keys of node 5, one key of node 6 and two keys parseDBKey rejects
	const keyPool: string[] = [];
	for (const commandClass of ccs) {
		for (const endpoint of [0, 1]) {
			for (const property of properties) {
				keyPool.push(toDBKey(5, { commandClass, endpoint, property }));
				keyPool.push(
					toDBKey(5, {
						commandClass,
						endpoint,
						property,
						propertyKey: 1,
					}),
				);
			}
		}
	}
	keyPool.push(
		toDBKey(6, { commandClass: 37, property: "currentValue" }),
		toDBKey(5, { commandClass: 37, property: NaN }),
		`{"nodeId":5,"commandClass":37x,"endpoint":0,"property":"currentValue"}`,
	);

	function check(index: ValueDBIndex, expectedKeys: string[]): void {
		// The index holds the expected keys in order
		const keys = [...index.keys()];
		t.expect(keys).toStrictEqual(expectedKeys);
		t.expect(index.size).toBe(expectedKeys.length);
		const entries = [...index.entries()];
		t.expect(entries.map((e) => e.key)).toStrictEqual(keys);

		// Each CC set holds the same entries in the same order as the filtered index
		const byCC = index["byCC"] as Map<number, Set<IndexEntry>>;
		const ccsInIndex = new Set(entries.map((e) => e.commandClass));
		t.expect(new Set(byCC.keys())).toStrictEqual(ccsInIndex);
		for (const cc of ccsInIndex) {
			const actual = [...index.ofCC(cc)!];
			const expected = entries.filter((e) => e.commandClass === cc);
			t.expect(actual.length).toBeGreaterThan(0);
			t.expect(
				actual.length === expected.length
					&& actual.every((e, i) => e === expected[i]),
			).toBe(true);
		}
	}

	// Apply random adds, deletes and clears to the index and to two reference sets
	for (let c = 0; c < 20; c++) {
		const index = new ValueDBIndex(5);
		// `expected` holds the added keys of node 5 that parseDBKey accepts, in the order they were added
		const expected = new Set<string>();
		const rejected = new Set<string>();
		for (let s = 0; s < 200; s++) {
			const key = pick(keyPool);
			const op = random();
			if (op < 0.55) {
				index.addKey(key);
				if (parseDBKey(key)?.nodeId === 5) expected.add(key);
				else rejected.add(key);
			} else if (op < 0.97) {
				index.delete(key);
				expected.delete(key);
				rejected.delete(key);
			} else {
				index.clear();
				expected.clear();
				rejected.clear();
			}
			// The index matches both reference sets after every step
			check(index, [...expected]);
			t.expect(new Set(index.rejectedKeys())).toStrictEqual(rejected);
		}
	}
});

test("ValueDBIndex.fromKeys() indexes the node's valid keys in the given order and rejects the others", (t) => {
	// Mix valid keys of node 5 with a key parseDBKey rejects and a key of node 55
	const keys = [
		toDBKey(5, { commandClass: 38, property: "targetValue" }),
		toDBKey(5, { commandClass: 37, property: "currentValue" }),
		`{"nodeId":5,"commandClass":037,"endpoint":0,"property":"currentValue"}`,
		toDBKey(5, { commandClass: 38, property: "currentValue" }),
		toDBKey(55, { commandClass: 38, property: "currentValue" }),
	];
	const index = ValueDBIndex.fromKeys(5, keys);

	// The valid keys keep their order and the other two are rejected
	t.expect([...index.keys()]).toStrictEqual([keys[0], keys[1], keys[3]]);
	t.expect([...index.ofCC(38)!].map((e) => e.key)).toStrictEqual([
		keys[0],
		keys[3],
	]);
	t.expect([...index.rejectedKeys()]).toStrictEqual([keys[2], keys[4]]);
	t.expect(index.ofCC(39)).toBeUndefined();
});
