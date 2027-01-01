import {
	BasicCCGet,
	BasicCCSet,
	BasicCCReport,
	BasicCCValues,
	MultilevelSwitchCCSet,
	MultilevelSwitchCCGet,
	MultilevelSwitchCCReport,
	MultilevelSwitchCCValues,
} from "@zwave-js/cc";
import { CommandClasses } from "@zwave-js/core";
import { Bytes } from "@zwave-js/shared";
import { createMockZWaveRequestFrame } from "@zwave-js/testing";
import { vi } from "vitest";

import { DeviceClass } from "../../node/DeviceClass.js";
import { integrationTest } from "../integrationTestSuite.js";

function basic(nodeId: number, value: number) {
	const report = new BasicCCReport({ nodeId, currentValue: value });
	report.serialize = async () => Bytes.from([0x20, 3, value]);
	return report;
}

for (const { name, action, expectedReads } of [
	{
		name: "Keep Basic verification by default",
		action: "default",
		expectedReads: 1,
	},
	{
		name: "Skip a confirmed Basic verification only at its original deadline",
		action: "match",
		expectedReads: 0,
	},
	{
		name: "Keep explicit reads when a Basic verification is confirmed",
		action: "manual",
		expectedReads: 1,
	},
	{
		name: "Keep Basic verification after an intervening Multilevel Set",
		action: "set",
		expectedReads: 1,
	},
	{
		name: "Keep Basic verification after a direct Set without an optimistic update",
		action: "direct",
		expectedReads: 1,
	},
] as const) {
	let reads = 0;
	integrationTest(name, {
		nodeCapabilities: {
			genericDeviceClass: 0x11,
			specificDeviceClass: 1,
			commandClasses: [
				CommandClasses.Basic,
				CommandClasses["Multilevel Switch"],
			],
		},
		additionalDriverOptions: {
			...(action === "default"
				? {}
				: { features: { skipConfirmedBasicPolls: true } }),
			testingHooks: { skipNodeInterview: true },
			timeouts: { refreshValue: 1500, refreshValueAfterTransition: 900 },
		},
		customSetup: async (_driver, _controller, mockNode) => {
			reads = 0;
			let level = 0;
			mockNode.defineBehavior({
				handleCC(controller, _self, cc) {
					if (
						cc instanceof BasicCCSet
						|| cc instanceof MultilevelSwitchCCSet
					) {
						level = cc.targetValue;
						return { action: "ok" };
					}
					if (cc instanceof BasicCCGet) {
						reads++;
						return {
							action: "sendCC",
							cc: basic(controller.ownNodeId, level),
						};
					}
					if (cc instanceof MultilevelSwitchCCGet) {
						const report = new MultilevelSwitchCCReport({
							nodeId: controller.ownNodeId,
							currentValue: level,
						});
						report.serialize = async () =>
							Bytes.from([0x26, 3, level]);
						return { action: "sendCC", cc: report };
					}
				},
			});
		},
		testBody: async (t, driver, node, controller, mockNode) => {
			node["isListening"] = true;
			node["deviceClass"] = new DeviceClass(4, 0x11, 1);
			node.addCC(CommandClasses.Basic, {
				isSupported: false,
				isControlled: false,
				version: 1,
			});
			node.addCC(CommandClasses["Multilevel Switch"], {
				isSupported: true,
				version: 3,
			});
			const b = BasicCCValues.currentValue.id;
			const m = MultilevelSwitchCCValues.currentValue.id;
			for (const key of [b, m, BasicCCValues.targetValue.id]) {
				node.valueDB.setValue(key, 0, { source: "driver" });
			}
			await node.setValue(BasicCCValues.targetValue.id, 87);
			t.expect(node.getValue(b)).toBe(87);
			await mockNode.sendToController(
				createMockZWaveRequestFrame(basic(controller.ownNodeId, 87), {
					ackRequested: false,
				}),
			);
			await vi.waitFor(() => t.expect(node.getValue(m)).toBe(87));
			t.expect(node.hasScheduledPolls()).toBe(true);
			if (action === "manual") {
				t.expect(await node.pollValue(b)).toBe(87);
			} else if (action === "direct") {
				await node.commandClasses["Multilevel Switch"].set(69);
				t.expect(node.getValue(m)).toBe(87);
			} else if (action === "set") {
				await node.setValue(
					MultilevelSwitchCCValues.targetValue.id,
					69,
					{
						transitionDuration: "1s",
					},
				);
			}
			await vi.waitFor(
				() => {
					t.expect(node.hasScheduledPolls()).toBe(false);
					t.expect(driver["queue"].length).toBe(0);
					t.expect(
						driver["queue"].currentTransaction,
					).toBeUndefined();
				},
				{ timeout: 4000 },
			);
			t.expect(reads).toBe(expectedReads);
			t.expect(node.getValue(b)).toBe(
				action === "set" || action === "direct" ? 69 : 87,
			);
			if (action !== "direct") {
				t.expect(node.getValue(m)).toBe(action === "set" ? 69 : 87);
			}
		},
	});
}
