import { test } from "vitest";

import { stripSecretsFromPortPath } from "./SerialPortPath.js";

test("stripSecretsFromPortPath returns device paths unchanged", (t) => {
	for (const path of [
		"/dev/ttyACM0",
		"/dev/serial/by-id/usb-Nabu_Casa_ZWA-2_80B54EE5E010-if00",
		"COM3",
	]) {
		t.expect(stripSecretsFromPortPath(path)).toBe(path);
	}
});

test("stripSecretsFromPortPath keeps host and port of URLs", (t) => {
	t.expect(stripSecretsFromPortPath("tcp://192.168.1.2:3333")).toBe(
		"tcp://192.168.1.2:3333",
	);
	t.expect(stripSecretsFromPortPath("esphome://zwa-2.local:6053")).toBe(
		"esphome://zwa-2.local:6053",
	);
});

test("stripSecretsFromPortPath removes the ESPHome encryption key", (t) => {
	t.expect(
		stripSecretsFromPortPath(
			"esphome://zwa-2.local:6053?key=AbC+dEf/GhIjKlMnOpQrStUvWxYz0123456789abcd=",
		),
	).toBe("esphome://zwa-2.local:6053");
});

test("stripSecretsFromPortPath removes credentials from URLs", (t) => {
	t.expect(stripSecretsFromPortPath("tcp://user:secret@host:3333")).toBe(
		"tcp://host:3333",
	);
});
