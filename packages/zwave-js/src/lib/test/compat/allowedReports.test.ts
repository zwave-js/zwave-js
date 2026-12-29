import path from "node:path";

import {
	type CommandClass,
	MeterCCReport,
	MeterCCValues,
	MultiChannelCCCommandEncapsulation,
	MultilevelSensorCCReport,
	MultilevelSensorCCValues,
	RateType,
} from "@zwave-js/cc";
import { CommandClasses, type ValueID } from "@zwave-js/core";
import {
	type MockController,
	type MockNode,
	type MockNodeOptions,
	createMockZWaveRequestFrame,
} from "@zwave-js/testing";
import { wait } from "alcalzone-shared/async";

import type { ZWaveNode } from "../../node/Node.js";
import { integrationTest } from "../integrationTestSuite.js";

const multilevelSensorV2 = {
	ccId: CommandClasses["Multilevel Sensor"],
	version: 2,
	sensors: { 0x04: { supportedScales: [0] } },
};

const meterV2 = {
	ccId: CommandClasses.Meter,
	version: 2,
	meterType: 0x01,
	supportedScales: [0, 2],
	// V2 devices cannot report their supported rate types
	supportedRateTypes: [],
};

const nodeCapabilities: MockNodeOptions["capabilities"] = {
	manufacturerId: 0xdead,
	productType: 0xbeef,
	productId: 0xcafe,
	commandClasses: [
		CommandClasses["Manufacturer Specific"],
		CommandClasses.Version,
		CommandClasses["Multi Channel"],
		multilevelSensorV2,
		meterV2,
	],
	endpoints: [
		{ commandClasses: [multilevelSensorV2] },
		{ commandClasses: [multilevelSensorV2] },
	],
};

const additionalDriverOptions = {
	storage: {
		deviceConfigPriorityDir: path.join(
			__dirname,
			"fixtures/allowedReports",
		),
	},
};

async function sendReport(
	mockController: MockController,
	mockNode: MockNode,
	cc: CommandClass,
	endpointIndex: number = 0,
) {
	if (endpointIndex > 0) {
		cc = new MultiChannelCCCommandEncapsulation({
			nodeId: mockController.ownNodeId,
			endpointIndex,
			destination: 0,
			encapsulated: cc,
		});
	}
	await mockNode.sendToController(
		createMockZWaveRequestFrame(cc, { ackRequested: false }),
	);
	await wait(100);
}

function getStoredValueIDs(node: ZWaveNode): ValueID[] {
	return node.valueDB
		.findValues(
			(vid) =>
				MultilevelSensorCCValues.value.is(vid)
				|| MeterCCValues.value.is(vid),
		)
		.map(({ commandClass, endpoint, property, propertyKey }) => ({
			commandClass,
			endpoint,
			property,
			propertyKey,
		}));
}

integrationTest(
	"The allowedReports compat flag discards Multilevel Sensor and Meter CC reports that are not listed",
	{
		// debug: true,

		nodeCapabilities,
		additionalDriverOptions,

		testBody: async (t, driver, node, mockController, mockNode) => {
			const nodeId = mockController.ownNodeId;

			await sendReport(
				mockController,
				mockNode,
				new MultilevelSensorCCReport({
					nodeId,
					type: 0x04, // Power
					scale: 0x00, // W
					value: 0.5,
				}),
			);
			await sendReport(
				mockController,
				mockNode,
				new MultilevelSensorCCReport({
					nodeId,
					type: 0x04, // Power
					scale: 0x01, // Btu/h
					value: 0.7,
				}),
			);
			await sendReport(
				mockController,
				mockNode,
				new MultilevelSensorCCReport({
					nodeId,
					type: 0x05, // Humidity
					scale: 0x00, // %
					value: 0.5,
				}),
			);

			const power = MultilevelSensorCCValues.value("Power");
			t.expect(node.getValue(power.id)).toBe(0.5);
			t.expect(node.getValueMetadata(power.id)).toMatchObject({
				unit: "W",
			});
			t.expect(
				node.getValue(MultilevelSensorCCValues.value("Humidity").id),
			).toBeUndefined();

			for (const rateType of [
				RateType.Consumed,
				RateType.Unspecified,
				0x03,
			]) {
				await sendReport(
					mockController,
					mockNode,
					new MeterCCReport({
						nodeId,
						type: 0x01, // Electric
						scale: 0x00, // kWh
						rateType,
						value: 12,
					}),
				);
			}
			t.expect(
				node.getValue(
					MeterCCValues.value(0x01, RateType.Consumed, 0x00).id,
				),
			).toBe(12);
			t.expect(
				node.getValue(
					MeterCCValues.value(0x01, RateType.Unspecified, 0x00).id,
				),
			).toBeUndefined();
			t.expect(
				node.getValue(MeterCCValues.value(0x01, 0x03, 0x00).id),
			).toBeUndefined();
		},
	},
);

integrationTest(
	"The allowedReports compat flag is applied per endpoint and does not affect endpoints that are not listed",
	{
		// debug: true,

		nodeCapabilities,
		additionalDriverOptions,

		testBody: async (t, driver, node, mockController, mockNode) => {
			for (const endpoint of [1, 2]) {
				for (const [type, scale] of [
					[0x01, 0x01], // Air temperature, °F
					[0x05, 0x00], // Humidity, %
				]) {
					await sendReport(
						mockController,
						mockNode,
						new MultilevelSensorCCReport({
							nodeId: mockController.ownNodeId,
							type,
							scale,
							value: 42,
						}),
						endpoint,
					);
				}
			}

			const temperature =
				MultilevelSensorCCValues.value("Air temperature");
			const humidity = MultilevelSensorCCValues.value("Humidity");
			t.expect(node.getValue(temperature.endpoint(1))).toBe(42);
			t.expect(node.getValue(humidity.endpoint(1))).toBeUndefined();
			t.expect(node.getValue(temperature.endpoint(2))).toBe(42);
			t.expect(node.getValue(humidity.endpoint(2))).toBe(42);
		},
	},
);

integrationTest(
	"Stored values that are not allowed by the allowedReports compat flag are removed when loading the device config",
	{
		// debug: true,

		nodeCapabilities,
		additionalDriverOptions,

		testBody: async (t, driver, node, mockController, mockNode) => {
			const seedSensor = (
				name: string,
				endpoint: number,
				sensorType: number,
				scale: number,
			) => {
				const value = MultilevelSensorCCValues.value(name);
				const valueId = value.endpoint(endpoint);
				node.valueDB.setMetadata(valueId, {
					...value.meta,
					ccSpecific: { sensorType, scale },
				});
				node.valueDB.setValue(valueId, 1);
				return valueId;
			};
			const seedMeter = (scale: number, rateType: number) => {
				const value = MeterCCValues.value(0x01, rateType, scale);
				node.valueDB.setMetadata(value.id, value.meta);
				node.valueDB.setValue(value.id, 1);
				return value.id;
			};

			for (const valueId of getStoredValueIDs(node)) {
				node.valueDB.setMetadata(valueId, undefined);
				node.valueDB.removeValue(valueId);
			}

			const allowed = [
				// Only the scale is wrong, which gets fixed by the next report
				seedSensor("Power", 0, 0x04, 0x01),
				seedSensor("Air temperature", 1, 0x01, 0x00),
				// Not covered by the flag
				seedSensor("Humidity", 2, 0x05, 0x00),
				seedMeter(0x00, RateType.Consumed),
			];
			const disallowed = [
				seedSensor("Humidity", 0, 0x05, 0x00),
				seedSensor("Power", 1, 0x04, 0x00),
				seedMeter(0x01, RateType.Consumed),
				seedMeter(0x00, RateType.Unspecified),
				seedMeter(0x00, 0x03),
			];

			// This is what happens after a config update
			await node["loadDeviceConfig"]();

			const stored = getStoredValueIDs(node);
			t.expect(stored).toHaveLength(allowed.length);
			for (const valueId of allowed) {
				t.expect(node.valueDB.getValue(valueId)).toBe(1);
			}
			for (const valueId of disallowed) {
				t.expect(node.valueDB.getValue(valueId)).toBeUndefined();
				t.expect(node.valueDB.hasMetadata(valueId)).toBe(false);
			}
			t.expect(node.hasDeviceConfigChanged()).toBe(false);
		},
	},
);
