import { Bytes } from "@zwave-js/shared";
import { test } from "vitest";

import { ConfigManager, DeviceConfigLookupCache } from "../ConfigManager.js";

test("Z-TRM3 with commandClasses.add compat should work", async (t) => {
	const configManager = new ConfigManager();
	const config = await configManager.lookupDevice(
		0x019b,
		0x0003,
		0x0203,
		"4.0",
	);
	t.expect(config).toBeDefined();
	t.expect(config?.compat?.addCCs?.get(49)?.endpoints.size).toBe(3);
}, 60000); // This test might take a while

test("Associations on endpoints should work - including imports", async (t) => {
	// Logic Group ZDB5100

	const configManager = new ConfigManager();
	const config = await configManager.lookupDevice(
		0x0234,
		0x0003,
		0x0121,
		"0.0",
	);
	t.expect(config).toBeDefined();
	t.expect(config?.endpoints?.get(0)?.associations?.get(2)).toMatchObject({
		label: "Button 1 (Basic Report)",
		maxNodes: 5,
	});
	t.expect(config?.endpoints?.get(1)?.associations?.get(1)).toMatchObject({
		label: "Lifeline",
		maxNodes: 5,
		isLifeline: false,
	});
	t.expect(config?.endpoints?.get(4)?.associations?.get(3)).toMatchObject({
		label: "Button 4 (Binary Switch Set)",
		maxNodes: 5,
	});
}, 60000); // This test might take a while

test("A lookup cache reads each file once and builds a separate config for each device", async (t) => {
	// Aeotec DSD31 has parameter 38 from firmware 3.25 on
	const configManager = new ConfigManager();
	const lookupCache = new DeviceConfigLookupCache();
	const deviceIds = ["3.24", "3.25", "3.24"].map((firmwareVersion) => ({
		manufacturerId: 0x0086,
		productType: 0x0004,
		productId: 0x0050,
		firmwareVersion,
	}));
	const configs = [];
	for (const id of deviceIds) {
		configs.push(
			await configManager.lookupDevice(
				id.manufacturerId,
				id.productType,
				id.productId,
				id.firmwareVersion,
				undefined,
				lookupCache,
			),
		);
	}
	const [old, current, old2] = configs;
	t.expect(lookupCache.files.size).toBe(1);
	t.expect(old?.paramInformation?.get({ parameter: 38 })).toBeUndefined();
	t.expect(current?.paramInformation?.get({ parameter: 38 })).toBeDefined();
	t.expect(old2).not.toBe(old);
	t.expect(old2).toStrictEqual(old);
	t.expect(old2!.devices).not.toBe(old!.devices);
	t.expect(old2!.firmwareVersion).not.toBe(old!.firmwareVersion);

	for (const [i, config] of configs.entries()) {
		t.expect(
			await lookupCache.getHash(config!, deviceIds[i]),
		).toStrictEqual(await config!.getHash());
	}

	for (const version of [0, 1, 2, 3, 4] as const) {
		const expected = Bytes.from(await old!.getHash(version));
		const hash = await lookupCache.getHash(old!, deviceIds[0], version);
		t.expect(Bytes.from(hash)).toStrictEqual(expected);
		hash.fill(0);
		t.expect(
			Bytes.from(await lookupCache.getHash(old!, deviceIds[0], version)),
		).toStrictEqual(expected);
	}
}, 60000);
