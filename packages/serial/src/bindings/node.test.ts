import { ZWaveErrorCodes, assertZWaveError } from "@zwave-js/core";
import { test } from "vitest";

import { serial } from "./node.js";

const key = "Kx4Wz8Ld0pRj1vQs5yTn3mHb7cGf2eAu9iOk6xZw0Ns=";

test("createFactoryByPath() rejects an esphome:// URL with an invalid port without leaking the key", async (t) => {
	const path = `esphome://127.0.0.1:99999?key=${key}`;
	await assertZWaveError(t.expect, () => serial.createFactoryByPath!(path), {
		errorCode: ZWaveErrorCodes.Driver_InvalidOptions,
	});
	const error = await serial.createFactoryByPath!(path).catch((e) => e);
	t.expect(error.message).not.toContain(key);
});

test("createFactoryByPath() rejects an esphome:// URL with an invalid host without leaking the key", async (t) => {
	const path = `esphome://bad host:6053?key=${key}`;
	await assertZWaveError(t.expect, () => serial.createFactoryByPath!(path), {
		errorCode: ZWaveErrorCodes.Driver_InvalidOptions,
	});
	const error = await serial.createFactoryByPath!(path).catch((e) => e);
	t.expect(error.message).not.toContain(key);
});

test("createFactoryByPath() rejects a tcp:// URL with an invalid port", async (t) => {
	await assertZWaveError(
		t.expect,
		() => serial.createFactoryByPath!("tcp://127.0.0.1:99999"),
		{ errorCode: ZWaveErrorCodes.Driver_InvalidOptions },
	);
});
