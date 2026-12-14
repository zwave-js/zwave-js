import { test } from "vitest";

import { Timeout } from "./Timeout.js";

test("constructor() -> should keep the infinite unit", (t) => {
	const timeout = new Timeout(0, "infinite");
	t.expect(timeout.unit).toBe("infinite");
	t.expect(timeout.serialize()).toBe(0xff);
	t.expect(timeout.toJSON()).toBe("infinite");
});

test("constructor() -> should turn a zero seconds or minutes timeout into none", (t) => {
	for (const unit of ["seconds", "minutes"] as const) {
		const timeout = new Timeout(0, unit);
		t.expect(timeout.unit).toBe("none");
		t.expect(timeout.serialize()).toBe(0x00);
	}
});

test("parse() -> decodes every range of the timeout encoding", (t) => {
	const tests = [
		{ payload: 0x00, unit: "none", value: 0 },
		{ payload: 0x01, unit: "seconds", value: 1 },
		{ payload: 0x3c, unit: "seconds", value: 60 },
		{ payload: 0x41, unit: "minutes", value: 2 },
		{ payload: 0x7f, unit: "minutes", value: 64 },
		{ payload: 0x80, unit: "minutes", value: 65 },
		{ payload: 0xbf, unit: "minutes", value: 128 },
		{ payload: 0xc0, unit: "minutes", value: 129 },
		{ payload: 0xfe, unit: "minutes", value: 191 },
		{ payload: 0xff, unit: "infinite", value: 0 },
	] as const;
	for (const { payload, unit, value } of tests) {
		const timeout = Timeout.parse(payload);
		t.expect(timeout?.unit, `payload 0x${payload.toString(16)}`).toBe(unit);
		t.expect(timeout?.value, `payload 0x${payload.toString(16)}`).toBe(
			value,
		);
	}
});

test("parse() -> returns undefined for reserved values", (t) => {
	for (const payload of [0x3d, 0x3e, 0x3f, 0x40]) {
		t.expect(Timeout.parse(payload)).toBeUndefined();
	}
});

test("parse() -> returns undefined for undefined", (t) => {
	t.expect(Timeout.parse(undefined)).toBeUndefined();
});

test("serialize() -> encodes every range of the timeout encoding", (t) => {
	const tests = [
		{ timeout: new Timeout(0, "none"), expected: 0x00 },
		{ timeout: new Timeout(1, "seconds"), expected: 0x01 },
		{ timeout: new Timeout(60, "seconds"), expected: 0x3c },
		{ timeout: new Timeout(1, "minutes"), expected: 0x3c },
		{ timeout: new Timeout(2, "minutes"), expected: 0x41 },
		{ timeout: new Timeout(5, "minutes"), expected: 0x44 },
		{ timeout: new Timeout(64, "minutes"), expected: 0x7f },
		{ timeout: new Timeout(65, "minutes"), expected: 0x80 },
		{ timeout: new Timeout(120, "minutes"), expected: 0xb7 },
		{ timeout: new Timeout(191, "minutes"), expected: 0xfe },
		{ timeout: new Timeout(1, "infinite"), expected: 0xff },
	];
	for (const { timeout, expected } of tests) {
		t.expect(timeout.serialize(), timeout.toString()).toBe(expected);
	}
});

test("serialize() -> clamps values outside the encodable range", (t) => {
	t.expect(new Timeout(75, "seconds").serialize()).toBe(0x3c);
	t.expect(new Timeout(250, "minutes").serialize()).toBe(0xfe);
});

test("parse() and serialize() -> round-trip all non-reserved values", (t) => {
	for (let payload = 0x00; payload <= 0xff; payload++) {
		const timeout = Timeout.parse(payload);
		if (!timeout) continue;
		t.expect(timeout.serialize()).toBe(payload);
	}
});
