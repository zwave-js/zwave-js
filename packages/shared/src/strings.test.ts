import { test } from "vitest";

import { Bytes } from "./Bytes.js";
import {
	cpp2js,
	stripControlCharacters,
	isPrintableASCIIWithWhitespace,
	num2hex,
	stringToUint8ArrayUTF16BE,
	stripURLSecrets,
	uint8ArrayToStringUTF16BE,
} from "./strings.js";

test("cpp2js() -> should truncate null-terminated strings", (t) => {
	const testCases = [
		["abc\0def", "abc"],
		["\0def", ""],
		["abcdef\0", "abcdef"],
	];
	for (const [inp, out] of testCases) {
		t.expect(cpp2js(inp)).toBe(out);
	}
});

test("cpp2js() -> should just return non-terminated strings", (t) => {
	const testCases = ["abc", "def", "abcdef"];
	for (const tc of testCases) {
		t.expect(cpp2js(tc)).toBe(tc);
	}
});

test(`num2hex() -> should return "undefined" when the input is null or undefined`, (t) => {
	t.expect(num2hex(null)).toBe("undefined");
	t.expect(num2hex(undefined)).toBe("undefined");
});

test("num2hex() -> should return an even number lowercase hex digits prefixed with 0x", (t) => {
	const testCases: [number, string][] = [
		[1, "0x01"],
		[0xfed, "0x0fed"],
	];
	for (const [inp, out] of testCases) {
		t.expect(num2hex(inp)).toBe(out);
	}
});

test("num2hex() -> when the uppercase parameter is true, the hex digits should be uppercase", (t) => {
	t.expect(num2hex(0xabc123, true)).toBe("0xABC123");
});

test("isPrintableASCIIWithWhitespace() -> should return true for ASCII strings that start or end with newlines", (t) => {
	const testCases = [
		["abcdef\n\r", true],
		["\n\r", true],
		["", true],
		["\r\n \n\r", true],
		["ß", false],
		["\r\nß\r\n", false],
	] as const;
	for (const [inp, result] of testCases) {
		t.expect(isPrintableASCIIWithWhitespace(inp)).toBe(result);
	}
});

test("stringToUint8ArrayUTF16BE / uint8ArrayToStringUTF16BE", (t) => {
	const testCases = [
		["a", [0x00, 0x61]],
		["\u00e4", [0x00, 0xe4]],
		["🐔", [0xd8, 0x3d, 0xdc, 0x14]],
	] as const;
	for (const [inp, out] of testCases) {
		// One way
		t.expect(stringToUint8ArrayUTF16BE(inp)).toStrictEqual(Bytes.from(out));
		// And back
		t.expect(uint8ArrayToStringUTF16BE(Bytes.from(out))).toBe(inp);
	}
});

test("stripControlCharacters() -> should remove C0 and C1 control characters", (t) => {
	t.expect(stripControlCharacters("a\x1b[31mb\nc\x9b")).toBe("a[31mbc");
});

test("stripControlCharacters() -> should remove bidi controls and line/paragraph separators", (t) => {
	t.expect(
		stripControlCharacters(
			"a\u202eb\u2066c\u2069d\u2028e\u2029f\u061cg\u200eh\u200f",
		),
	).toBe("abcdefgh");
});

test("stripControlCharacters() -> should cut off at the first NUL character", (t) => {
	t.expect(stripControlCharacters("name\0\0\0")).toBe("name");
	t.expect(stripControlCharacters("name\0garbage")).toBe("name");
	t.expect(stripControlCharacters("\0".repeat(100_000))).toBe("");
});

test("stripControlCharacters() -> should keep normalized newlines if requested", (t) => {
	t.expect(
		stripControlCharacters("a\r\nb\rc\nd\x1b", { keepNewlines: true }),
	).toBe("a\nb\nc\nd");
});

test("stripControlCharacters() -> should keep printable characters", (t) => {
	t.expect(stripControlCharacters("Küche 🔥")).toBe("Küche 🔥");
});

test("stripURLSecrets() -> should return non-URLs unchanged", (t) => {
	for (const str of [
		"/dev/ttyACM0",
		"/dev/serial/by-id/usb-Nabu_Casa_ZWA-2_80B54EE5E010-if00",
		"COM3",
	]) {
		t.expect(stripURLSecrets(str)).toBe(str);
	}
});

test("stripURLSecrets() -> should keep host and port", (t) => {
	t.expect(stripURLSecrets("tcp://192.168.1.2:3333")).toBe(
		"tcp://192.168.1.2:3333",
	);
});

test("stripURLSecrets() -> should remove the query string", (t) => {
	t.expect(
		stripURLSecrets(
			"esphome://zwa-2.local:6053?key=AbC+dEf/GhIjKlMnOpQrStUvWxYz0123456789abcd=",
		),
	).toBe("esphome://zwa-2.local:6053");
});

test("stripURLSecrets() -> should remove credentials", (t) => {
	t.expect(stripURLSecrets("tcp://user:secret@host:3333")).toBe(
		"tcp://host:3333",
	);
});

test("stripURLSecrets() -> should strip secrets from invalid URLs", (t) => {
	t.expect(stripURLSecrets("tcp://user:secret@host:port/path?key=abc")).toBe(
		"tcp://host:port/path",
	);
	t.expect(stripURLSecrets("tcp://host:port#fragment")).toBe(
		"tcp://host:port",
	);
	t.expect(stripURLSecrets("tcp://host:port/a@b")).toBe(
		"tcp://host:port/a@b",
	);
});
