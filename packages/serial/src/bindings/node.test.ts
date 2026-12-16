import { ZWaveErrorCodes, assertZWaveError } from "@zwave-js/core";
import { type ExpectStatic, test } from "vitest";

import { serial } from "./node.js";

const key = Buffer.from("zwave-js test key, not a secret!").toString("base64");

async function assertRejectsWithoutKey(
	expect: ExpectStatic,
	path: string,
): Promise<void> {
	await assertZWaveError(expect, () => serial.createFactoryByPath!(path), {
		errorCode: ZWaveErrorCodes.Driver_InvalidOptions,
	});
	const error = await serial.createFactoryByPath!(path).catch((e) => e);
	expect(error.cause).toBeUndefined();
	expect(error.message).not.toContain(key);
	expect(error.stack).not.toContain(key);
	expect(JSON.stringify(error)).not.toContain(key);
}

test("createFactoryByPath() rejects an esphome:// URL with an invalid port without leaking the key", async (t) => {
	await assertRejectsWithoutKey(
		t.expect,
		`esphome://127.0.0.1:99999?key=${key}`,
	);
});

test("createFactoryByPath() rejects an esphome:// URL with an invalid host without leaking the key", async (t) => {
	await assertRejectsWithoutKey(
		t.expect,
		`esphome://bad host:6053?key=${key}`,
	);
});

test("createFactoryByPath() rejects an esphome:// URL without a query delimiter without leaking the key", async (t) => {
	await assertRejectsWithoutKey(
		t.expect,
		`esphome://127.0.0.1:6053&key=${key}`,
	);
});

test("createFactoryByPath() rejects a tcp:// URL with an invalid port", async (t) => {
	await assertZWaveError(
		t.expect,
		() => serial.createFactoryByPath!("tcp://127.0.0.1:99999"),
		{ errorCode: ZWaveErrorCodes.Driver_InvalidOptions },
	);
});
