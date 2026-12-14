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

test("parse() -> should parse 0xff as infinite", (t) => {
	const timeout = Timeout.parse(0xff);
	t.expect(timeout.unit).toBe("infinite");
	t.expect(timeout.serialize()).toBe(0xff);
});

test("parse() -> should parse 0x00 as none", (t) => {
	t.expect(Timeout.parse(0x00).unit).toBe("none");
});
