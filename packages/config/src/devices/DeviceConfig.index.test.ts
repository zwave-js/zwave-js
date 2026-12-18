import fsp from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { fs } from "@zwave-js/core/bindings/fs/node";
import JSON5 from "json5";
import { afterEach, beforeEach, test, vi } from "vitest";

import { loadDeviceIndexInternal } from "./DeviceConfig.js";

const entries = [
	{
		manufacturerId: "0x0086",
		manufacturer: "AEON Labs",
		label: "From the index",
		productType: "0x0002",
		productId: "0x0064",
		firmwareVersion: { min: "0.0", max: "255.255" },
		filename: "0x0086/zw100.json",
	},
	{
		manufacturerId: "0x0086",
		manufacturer: "AEON Labs",
		label: "Second entry",
		productType: "0x0102",
		productId: "0x0064",
		firmwareVersion: { min: "0.0", max: "255.255" },
		preferred: true,
		filename: "0x0086/zw100.json",
	},
];

let configDir: string;

beforeEach(async () => {
	configDir = await fsp.mkdtemp(path.join(tmpdir(), "zwavejs_index_test_"));
	await fsp.mkdir(path.join(configDir, "devices"));
});

afterEach(async () => {
	vi.restoreAllMocks();
	await fsp.rm(configDir, { recursive: true, force: true });
});

async function writeIndex(text: string): Promise<void> {
	await fsp.writeFile(path.join(configDir, "devices", "index.json"), text);
}

test("an index in the generated format is read without JSON5", async (t) => {
	const text = `// This file is auto-generated. DO NOT edit it by hand if you don't know what you're doing!"
${JSON.stringify(entries, null, "\t")}
`;
	await writeIndex(text);
	const expected = JSON5.parse(text);

	const json5Parse = vi.spyOn(JSON5, "parse");
	const index = await loadDeviceIndexInternal(fs, undefined, configDir);

	t.expect(json5Parse).not.toHaveBeenCalled();
	t.expect(index).toStrictEqual(expected);
	t.expect(index).toStrictEqual(entries);
});

test("an index that is only valid JSON5 is still read", async (t) => {
	await writeIndex(`// A comment
[
	{
		// Another comment
		manufacturerId: "0x0086",
		manufacturer: "AEON Labs",
		label: "From the index",
		productType: "0x0002",
		productId: "0x0064",
		firmwareVersion: { min: "0.0", max: "255.255", },
		filename: "0x0086/zw100.json",
	},
]
`);

	const index = await loadDeviceIndexInternal(fs, undefined, configDir);

	t.expect(index).toStrictEqual([entries[0]]);
});
