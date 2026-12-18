import path from "node:path";

import { ConfigManager, DeviceConfig } from "@zwave-js/config";
import { InterviewStage } from "@zwave-js/core";
import { Bytes, type BytesView } from "@zwave-js/shared";
import sinon from "sinon";
import { afterEach, beforeAll, test } from "vitest";

import type { Driver } from "../../driver/Driver.js";
import { ZWaveNode } from "../../node/Node.js";
import { createEmptyMockDriver } from "../mocks.js";

const fixtureDir = path.join(__dirname, "fixtures/brokenV2DeviceConfigHash");

// The fixture's cache stores this v2 hash, which includes "hidden": false
const brokenV2Hash = Bytes.concat([
	Bytes.from("$v2$", "utf8"),
	Bytes.from(
		"q0ZWUq1kACIwLY6GCiIHjaEOchAAeQifGwA58BAByiA8BQ4FHbSgBCrHDBeoyozMlJRUoAugXHiQAl0EjReDWh0427A2FghrawE=",
		"base64",
	),
]);

let config: DeviceConfig;
let changedConfig: DeviceConfig;

beforeAll(async () => {
	const configManager = new ConfigManager({
		deviceConfigPriorityDir: fixtureDir,
	});
	config = (await configManager.lookupDevice(0xffff, 0xffff, 0xffff))!;
	changedConfig = (await configManager.lookupDevice(0xffff, 0xffff, 0xffff))!;
	// @ts-expect-error
	changedConfig.proprietary = { foo: 1 };
});

afterEach(() => sinon.restore());

function makeNode(current: BytesView, cached: BytesView): ZWaveNode {
	const driver = createEmptyMockDriver();
	const node = new ZWaveNode(2, driver as unknown as Driver);
	driver.controller.nodes.set(node.id, node);
	node.interviewStage = InterviewStage.Complete;
	node["currentDeviceConfigHash"] = current;
	node["cachedDeviceConfigHash"] = cached;
	return node;
}

test("hasDeviceConfigChanged() returns false for identical hashes without normalizing the cached hash", async (t) => {
	// Watch the comparison that parses and normalizes both hashes
	const spy = sinon.spy(DeviceConfig, "areHashesEqual");

	// For each hash version, a cached copy of the current hash means no change
	for (const version of [0, 1, undefined] as const) {
		const hash = await config.getHash(version);
		const node = makeNode(hash, Bytes.from(hash));
		t.expect(node.hasDeviceConfigChanged()).toBe(false);
	}

	// The normalizing comparison never ran
	t.expect(spy.callCount).toBe(0);
});

test("hasDeviceConfigChanged() returns true for a same-version hash of a changed config", async (t) => {
	// For each hash version, a cached hash of the changed config means a change
	for (const version of [0, 1, undefined] as const) {
		const node = makeNode(
			await config.getHash(version),
			await changedConfig.getHash(version),
		);
		t.expect(node.hasDeviceConfigChanged()).toBe(true);
	}
});

test("hasDeviceConfigChanged() returns false for a cached v2 hash that only adds hidden: false", async (t) => {
	// The cached v2 hash differs from the v2 hash of the loaded config
	t.expect(Bytes.view(brokenV2Hash).equals(await config.getHash(2))).toBe(
		false,
	);

	// The node still reports an unchanged config
	const node = makeNode(await config.getHash(), brokenV2Hash);
	t.expect(node.hasDeviceConfigChanged()).toBe(false);
});

test("hasDeviceConfigChanged() returns false for an older hash version of the same config", async (t) => {
	// A cached v2 or v3 hash of the same config means no change
	for (const version of [2, 3] as const) {
		const node = makeNode(
			await config.getHash(),
			await config.getHash(version),
		);
		t.expect(node.hasDeviceConfigChanged()).toBe(false);
	}
});

test("hasDeviceConfigChanged() returns true for an older hash version of a changed config", async (t) => {
	// Cache a v3 hash of the changed config
	const node = makeNode(
		await config.getHash(),
		await changedConfig.getHash(3),
	);

	// The node reports a changed config
	t.expect(node.hasDeviceConfigChanged()).toBe(true);
});
