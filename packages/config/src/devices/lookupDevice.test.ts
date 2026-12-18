import { fs } from "@zwave-js/core/bindings/fs/node";
import { Bytes } from "@zwave-js/shared";
import { test, vi } from "vitest";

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

test("A lookup cache reads each file once and returns a separate config and hash for each lookup", async (t) => {
	// Count the reads of the Aeotec DSD31 file, which has parameter 38 from firmware 3.25 on
	let dsd31Reads = 0;
	const configManager = new ConfigManager({
		bindings: {
			...fs,
			readFile(file) {
				if (file.endsWith("dsd31.json")) dsd31Reads++;
				return fs.readFile(file);
			},
		},
	});

	// Look up the DSD31 with firmware 3.24, 3.25 and 3.24 again through one cache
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

	// The DSD31 file was read once
	t.expect(lookupCache.files.size).toBe(1);
	t.expect(dsd31Reads).toBe(1);

	// Each config has the parameters of its firmware version
	t.expect(old?.paramInformation?.get({ parameter: 38 })).toBeUndefined();
	t.expect(current?.paramInformation?.get({ parameter: 38 })).toBeDefined();

	// Both 3.24 lookups return equal configs that share no objects
	t.expect(old2).not.toBe(old);
	t.expect(old2).toStrictEqual(old);
	t.expect(old2!.devices).not.toBe(old!.devices);
	t.expect(old2!.firmwareVersion).not.toBe(old!.firmwareVersion);

	// Look up the Fibaro FGR-223 twice at once. The config constructor keeps the parsed `proprietary` object as it is
	const [fgr223, fgr223Again] = await Promise.all(
		[1, 2].map(() =>
			configManager.lookupDevice(
				0x010f,
				0x0303,
				0x1000,
				"5.1",
				undefined,
				lookupCache,
			),
		),
	);

	// The FGR-223 file was cached once, and each config has its own `proprietary` object
	t.expect(lookupCache.files.size).toBe(2);
	t.expect(fgr223?.proprietary?.fibaroCCs).toBeDefined();
	t.expect(fgr223Again!.proprietary).not.toBe(fgr223!.proprietary);
	t.expect(fgr223Again!.proprietary!.fibaroCCs).not.toBe(
		fgr223!.proprietary!.fibaroCCs,
	);

	// The v3 hashes of firmware 3.24 and 3.25 differ because hash version 3 includes the param info
	t.expect(await current!.getHash(3)).not.toStrictEqual(
		await old!.getHash(3),
	);

	// The cache returns the hash of each lookup's own config, in version 3 and the newest version
	for (const version of [3, undefined] as const) {
		for (const [i, config] of configs.entries()) {
			t.expect(
				await lookupCache.getHash(config!, deviceIds[i], version),
			).toStrictEqual(await config!.getHash(version));
		}
	}

	// Overwriting a returned hash leaves the cached hash intact, in every hash version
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

test("A lookup cache reads a file again after reading it failed", async (t) => {
	// Fail one read of the DSD31 file once failRead is set
	let failRead = false;
	const configManager = new ConfigManager({
		bindings: {
			...fs,
			readFile(file) {
				if (failRead && file.endsWith("dsd31.json")) {
					failRead = false;
					return Promise.reject(new Error("read failed"));
				}
				return fs.readFile(file);
			},
		},
	});

	// Load the device index, then make the next read of the DSD31 file fail
	await configManager.loadDeviceIndex();
	failRead = true;

	// Prepare a DSD31 lookup through one cache
	const lookupCache = new DeviceConfigLookupCache();
	const lookup = () =>
		configManager.lookupDevice(
			0x0086,
			0x0004,
			0x0050,
			"3.24",
			undefined,
			lookupCache,
		);

	// The first lookup finds nothing, and the second one reads the file again
	t.expect(await lookup()).toBeUndefined();
	t.expect(await lookup()).toBeDefined();
}, 60000);

test("A lookup cache computes a hash again after computing it failed", async (t) => {
	// Look up the DSD31 through a cache
	const configManager = new ConfigManager();
	const lookupCache = new DeviceConfigLookupCache();
	const deviceId = {
		manufacturerId: 0x0086,
		productType: 0x0004,
		productId: 0x0050,
		firmwareVersion: "3.24",
	};
	const config = (await configManager.lookupDevice(
		deviceId.manufacturerId,
		deviceId.productType,
		deviceId.productId,
		deviceId.firmwareVersion,
		undefined,
		lookupCache,
	))!;

	// Compute the expected hash, then make the next hash computation fail
	const expected = await config.getHash();
	vi.spyOn(config, "getHash").mockRejectedValueOnce(new Error("hash failed"));

	// The first call fails, and the second one computes the hash again
	await t
		.expect(lookupCache.getHash(config, deviceId))
		.rejects.toThrow("hash failed");
	t.expect(await lookupCache.getHash(config, deviceId)).toStrictEqual(
		expected,
	);

	// A third call takes the hash from the cache
	await lookupCache.getHash(config, deviceId);
	t.expect(config.getHash).toHaveBeenCalledTimes(2);
}, 60000);
