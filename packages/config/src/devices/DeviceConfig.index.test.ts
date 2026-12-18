import fsp from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { fs } from "@zwave-js/core/bindings/fs/node";
import { afterEach, beforeEach, test } from "vitest";

import { loadDeviceIndexInternal, parseIndexFile } from "./DeviceConfig.js";

const deviceFile = {
	manufacturer: "Test Manufacturer",
	manufacturerId: "0xfff0",
	label: "TEST01",
	description: "Test Device",
	devices: [{ productType: "0x0001", productId: "0x0002" }],
	firmwareVersion: { min: "0.0", max: "255.255" },
};

let configDir: string;
let indexPath: string;
let indexWrites: number;
let expectedIndex: Record<string, unknown>[];

const countingFs: typeof fs = {
	...fs,
	writeFile(file, data) {
		if (file === indexPath) indexWrites++;
		return fs.writeFile(file, data);
	},
};

beforeEach(async () => {
	configDir = await fsp.mkdtemp(path.join(tmpdir(), "zwavejs_index_test_"));
	const manufacturerDir = path.join(configDir, "devices", "0xfff0");
	await fsp.mkdir(manufacturerDir, { recursive: true });
	await fsp.writeFile(
		path.join(manufacturerDir, "test01.json"),
		JSON.stringify(deviceFile),
	);
	indexPath = path.join(configDir, "devices", "index.json");
	indexWrites = 0;
	expectedIndex = [
		{
			manufacturerId: "0xfff0",
			manufacturer: "Test Manufacturer",
			label: "TEST01",
			productType: "0x0001",
			productId: "0x0002",
			firmwareVersion: { min: "0.0", max: "255.255" },
			filename: "0xfff0/test01.json",
			rootDir: path.join(configDir, "devices"),
		},
	];
});

afterEach(async () => {
	await fsp.rm(configDir, { recursive: true, force: true });
});

test("a generated index file is loaded again without regenerating it", async (t) => {
	const generated = await loadDeviceIndexInternal(
		countingFs,
		undefined,
		configDir,
	);
	t.expect(generated).toStrictEqual(expectedIndex);
	t.expect(indexWrites).toBe(1);

	const text = await fsp.readFile(indexPath, "utf8");
	t.expect(text.startsWith("//")).toBe(true);
	t.expect(parseIndexFile(text)).toStrictEqual(expectedIndex);

	const loaded = await loadDeviceIndexInternal(
		countingFs,
		undefined,
		configDir,
	);
	t.expect(loaded).toStrictEqual(expectedIndex);
	t.expect(indexWrites).toBe(1);
});

test("an index file that is not in the generated format is regenerated", async (t) => {
	await fsp.writeFile(
		indexPath,
		`// A comment
[
	{
		// Another comment
		manufacturerId: "0x0086",
		label: "From the index",
		filename: "0x0086/zw100.json",
	},
]
`,
	);

	const index = await loadDeviceIndexInternal(
		countingFs,
		undefined,
		configDir,
	);
	t.expect(index).toStrictEqual(expectedIndex);
	t.expect(indexWrites).toBe(1);
	t.expect(
		parseIndexFile(await fsp.readFile(indexPath, "utf8")),
	).toStrictEqual(expectedIndex);
});
