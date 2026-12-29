import {
	BatteryCC,
	BatteryCCGet,
	BatteryCCHealthReport,
	BatteryCCReport,
	BatteryCCValues,
	BatteryChargingStatus,
	BatteryCommand,
	BatteryReplacementStatus,
	CommandClass,
	InvalidCC,
} from "@zwave-js/cc";
import { CommandClasses } from "@zwave-js/core";
import { Bytes } from "@zwave-js/shared";
import {
	type MockNodeBehavior,
	createMockZWaveRequestFrame,
} from "@zwave-js/testing";
import { wait } from "alcalzone-shared/async";
import sinon from "sinon";
import { expect, test } from "vitest";

import { integrationTest } from "../integrationTestSuite.js";

test("the Get command should serialize correctly", async (t) => {
	const batteryCC = new BatteryCCGet({ nodeId: 1 });
	const expected = Bytes.from([
		CommandClasses.Battery, // CC
		BatteryCommand.Get, // CC Command
	]);
	await t
		.expect(batteryCC.serialize({} as any))
		.resolves.toStrictEqual(expected);
});

test("the Report command (v1) should be deserialized correctly: when the battery is not low", async (t) => {
	const ccData = Uint8Array.from([
		CommandClasses.Battery, // CC
		BatteryCommand.Report, // CC Command
		55, // current value
	]);
	const batteryCC = (await CommandClass.parse(ccData, {
		sourceNodeId: 7,
	} as any)) as BatteryCCReport;
	t.expect(batteryCC.constructor).toBe(BatteryCCReport);

	t.expect(batteryCC.level).toBe(55);
});

test("the Report command (v1) should be deserialized correctly: when the battery is low", async (t) => {
	const ccData = Uint8Array.from([
		CommandClasses.Battery, // CC
		BatteryCommand.Report, // CC Command
		0xff, // current value
	]);
	const batteryCC = (await CommandClass.parse(ccData, {
		sourceNodeId: 7,
	} as any)) as BatteryCCReport;
	t.expect(batteryCC.constructor).toBe(BatteryCCReport);

	t.expect(batteryCC.level).toBe(0xff);
});

test("the Report command (v2) should be deserialized correctly: all flags set", async (t) => {
	const ccData = Uint8Array.from([
		CommandClasses.Battery, // CC
		BatteryCommand.Report, // CC Command
		55, // current value
		0b00_1111_00,
		1, // disconnected
	]);
	const batteryCC = (await CommandClass.parse(ccData, {
		sourceNodeId: 7,
	} as any)) as BatteryCCReport;
	t.expect(batteryCC.constructor).toBe(BatteryCCReport);

	t.expect(batteryCC.rechargeable).toBe(true);
	t.expect(batteryCC.backup).toBe(true);
	t.expect(batteryCC.overheating).toBe(true);
	t.expect(batteryCC.lowFluid).toBe(true);
	t.expect(batteryCC.disconnected).toBe(true);
});

test("the Report command (v2) should be deserialized correctly: charging status", async (t) => {
	const ccData = Uint8Array.from([
		CommandClasses.Battery, // CC
		BatteryCommand.Report, // CC Command
		55,
		0b10_000000, // Maintaining
		0,
	]);
	const batteryCC = (await CommandClass.parse(ccData, {
		sourceNodeId: 7,
	} as any)) as BatteryCCReport;
	t.expect(batteryCC.constructor).toBe(BatteryCCReport);

	t.expect(batteryCC.chargingStatus).toBe(BatteryChargingStatus.Maintaining);
});

test("the Report command (v2) should be deserialized correctly: recharge or replace", async (t) => {
	const ccData = Uint8Array.from([
		CommandClasses.Battery, // CC
		BatteryCommand.Report, // CC Command
		55,
		0b11, // Maintaining
		0,
	]);
	const batteryCC = (await CommandClass.parse(ccData, {
		sourceNodeId: 7,
	} as any)) as BatteryCCReport;
	t.expect(batteryCC.constructor).toBe(BatteryCCReport);

	t.expect(batteryCC.rechargeOrReplace).toBe(BatteryReplacementStatus.Now);
});

test("deserializing an unsupported command should return an unspecified version of BatteryCC", async (t) => {
	const serializedCC = Uint8Array.from([
		CommandClasses.Battery, // CC
		255, // not a valid command
	]);
	const batteryCC = (await CommandClass.parse(serializedCC, {
		sourceNodeId: 7,
	} as any)) as BatteryCCReport;
	t.expect(batteryCC.constructor).toBe(BatteryCC);
});

integrationTest(
	"If the temperature field is omitted from a HealthReport, the unit does not get deleted",
	{
		// debug: true,
		nodeCapabilities: {
			commandClasses: [CommandClasses.Battery],
		},

		async testBody(t, driver, node, mockController, mockNode) {
			const healthReport = new BatteryCCHealthReport({
				nodeId: node.id,
				maximumCapacity: 100,
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(healthReport, {
					ackRequested: false,
				}),
			);

			await wait(100);
			t.expect(node.getValue(BatteryCCValues.maximumCapacity.id)).toBe(
				100,
			);
			t.expect(
				node.getValue(BatteryCCValues.temperature.id),
			).toBeUndefined();
			t.expect(
				node.getValueMetadata(BatteryCCValues.temperature.id),
			).toMatchObject({
				unit: "°C",
			});
		},
	},
);

integrationTest(
	"When the battery is disconnected, level and chargingStatus values are removed but metadata is preserved",
	{
		// debug: true,

		nodeCapabilities: {
			commandClasses: [CommandClasses.Battery],
		},

		async testBody(t, driver, node, mockController, mockNode) {
			// Send a normal report first to populate values
			let report = new BatteryCCReport({
				nodeId: node.id,
				level: 55,
				chargingStatus: BatteryChargingStatus.Charging,
				rechargeable: true,
				backup: false,
				overheating: false,
				lowFluid: false,
				rechargeOrReplace: BatteryReplacementStatus.No,
				disconnected: false,
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(report, {
					ackRequested: false,
				}),
			);
			await wait(100);

			t.expect(node.getValue(BatteryCCValues.level.id)).toBe(55);
			t.expect(node.getValue(BatteryCCValues.chargingStatus.id)).toBe(
				BatteryChargingStatus.Charging,
			);

			// Now send a report indicating the battery is disconnected
			report = new BatteryCCReport({
				nodeId: node.id,
				level: 0,
				chargingStatus: BatteryChargingStatus.Discharging,
				rechargeable: true,
				backup: false,
				overheating: false,
				lowFluid: false,
				rechargeOrReplace: BatteryReplacementStatus.No,
				disconnected: true,
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(report, {
					ackRequested: false,
				}),
			);
			await wait(100);

			// Level and chargingStatus values should be removed
			t.expect(node.getValue(BatteryCCValues.level.id)).toBeUndefined();
			t.expect(
				node.getValue(BatteryCCValues.chargingStatus.id),
			).toBeUndefined();

			// But metadata should still be present
			t.expect(
				node.getValueMetadata(BatteryCCValues.level.id),
			).toMatchObject({ label: "Battery level" });
			t.expect(
				node.getValueMetadata(BatteryCCValues.chargingStatus.id),
			).toMatchObject({ label: "Charging status" });

			// Other values should still be persisted normally
			t.expect(node.getValue(BatteryCCValues.rechargeable.id)).toBe(true);

			// Now send a normal report again to re-add values
			report = new BatteryCCReport({
				nodeId: node.id,
				level: 80,
				chargingStatus: BatteryChargingStatus.Maintaining,
				rechargeable: true,
				backup: false,
				overheating: false,
				lowFluid: false,
				rechargeOrReplace: BatteryReplacementStatus.No,
				disconnected: false,
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(report, {
					ackRequested: false,
				}),
			);
			await wait(100);

			// Values should be restored
			t.expect(node.getValue(BatteryCCValues.level.id)).toBe(80);
			t.expect(node.getValue(BatteryCCValues.chargingStatus.id)).toBe(
				BatteryChargingStatus.Maintaining,
			);
		},
	},
);

integrationTest(
	"Receiving a BatteryReport with the level marked low should cause a notification to be emitted",
	{
		// debug: true,

		nodeCapabilities: {
			commandClasses: [CommandClasses.Battery],
		},

		async customSetup(driver, mockController, mockNode) {
			const respondToBattteryGet: MockNodeBehavior = {
				handleCC(controller, self, receivedCC) {
					if (receivedCC instanceof BatteryCCGet) {
						const cc = new BatteryCCReport({
							nodeId: controller.ownNodeId,
							level: 20,
						});
						return { action: "sendCC", cc };
					}
				},
			};
			mockNode.defineBehavior(respondToBattteryGet);
		},

		async testBody(t, driver, node, mockController, mockNode) {
			const onNodeNotifcation = sinon.spy();
			node.on("notification", onNodeNotifcation);

			let report = new BatteryCCReport({
				nodeId: node.id,
				level: "low",
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(report, {
					ackRequested: false,
				}),
			);

			await wait(100);
			t.expect(onNodeNotifcation.callCount).toBe(1);
			let args = onNodeNotifcation.getCall(0).args;
			expect(args[1]).toBe(CommandClasses.Battery);
			t.expect(args[2].eventType).toBe("battery low");
			t.expect(args[2].urgency).toBe(BatteryReplacementStatus.Soon);

			onNodeNotifcation.resetHistory();

			// Now pass the urgency
			report = new BatteryCCReport({
				nodeId: node.id,
				level: "low",
				rechargeOrReplace: BatteryReplacementStatus.Now,

				chargingStatus: BatteryChargingStatus.Discharging,
				rechargeable: true,
				backup: false,
				overheating: false,
				lowFluid: false,
				disconnected: false,
			});

			await mockNode.sendToController(
				createMockZWaveRequestFrame(report, {
					ackRequested: false,
				}),
			);

			await wait(100);
			t.expect(onNodeNotifcation.callCount).toBe(1);
			args = onNodeNotifcation.getCall(0).args;
			expect(args[1]).toBe(CommandClasses.Battery);
			t.expect(args[2].eventType).toBe("battery low");
			t.expect(args[2].urgency).toBe(BatteryReplacementStatus.Now);

			// None of the reports should have changed the battery level
			t.expect(node.getValue(BatteryCCValues.level.id)).toBe(20);
		},
	},
);

test("the HealthReport command should be rejected when one of its fields is invalid", async (t) => {
	for (const payload of [
		[90, 0x09, 25], // Reserved temperature scale
		[101, 0x01, 25], // Maximum capacity out of range
	]) {
		const ccData = Uint8Array.from([
			CommandClasses.Battery,
			BatteryCommand.HealthReport,
			...payload,
		]);
		const cc = await CommandClass.parse(ccData, {
			sourceNodeId: 2,
		} as any);
		t.expect(cc).toBeInstanceOf(InvalidCC);
	}
});

test("the HealthReport command should accept unknown values", async (t) => {
	const ccData = Uint8Array.from([
		CommandClasses.Battery,
		BatteryCommand.HealthReport,
		0xff, // unknown maximum capacity
		0x00, // no temperature
	]);
	const cc = (await CommandClass.parse(ccData, {
		sourceNodeId: 2,
	} as any)) as BatteryCCHealthReport;
	t.expect(cc.constructor).toBe(BatteryCCHealthReport);
	t.expect(cc.maximumCapacity).toBeUndefined();
	t.expect(cc.temperature).toBeUndefined();
});
