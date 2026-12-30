import path from "node:path";

import { ThermostatSetpointType } from "@zwave-js/cc";
import {
	ThermostatSetpointCCCapabilitiesReport,
	ThermostatSetpointCCGet,
	ThermostatSetpointCCReport,
	ThermostatSetpointCCSupportedGet,
	ThermostatSetpointCCSupportedReport,
	ThermostatSetpointCCValues,
} from "@zwave-js/cc/ThermostatSetpointCC";
import { type CommandClass, CommandClasses } from "@zwave-js/core";
import {
	type MockNode,
	type MockNodeBehavior,
	ccCaps,
	createMockZWaveRequestFrame,
} from "@zwave-js/testing";
import { wait } from "alcalzone-shared/async";

import type { ZWaveNode } from "../../node/Node.js";
import { integrationTest } from "../integrationTestSuite.js";

const supportedTypesId = ThermostatSetpointCCValues.supportedSetpointTypes.id;

const setpointId = (type: ThermostatSetpointType) =>
	ThermostatSetpointCCValues.setpoint(type).id;

const setpointCC = (version: number, ...types: ThermostatSetpointType[]) =>
	ccCaps({
		ccId: CommandClasses["Thermostat Setpoint"],
		isSupported: true,
		version,
		setpoints: Object.fromEntries(
			types.map((type) => [
				type,
				{
					minValue: 5,
					maxValue: 30,
					defaultValue: 20,
					scale: "°C" as const,
				},
			]),
		),
	});

async function sendReport(mockNode: MockNode, cc: CommandClass): Promise<void> {
	await mockNode.sendToController(
		createMockZWaveRequestFrame(cc, { ackRequested: false }),
	);
	// Give the driver time to handle the report
	await wait(100);
}

function createReport(
	node: ZWaveNode,
	type: ThermostatSetpointType,
	value: number,
): ThermostatSetpointCCReport {
	return new ThermostatSetpointCCReport({
		nodeId: node.driver.controller.ownNodeId!,
		type,
		value,
		scale: 0, // Celsius
	});
}

/** Responds to requests for the given type, even if it is not advertised as supported */
function respondToGet(
	type: ThermostatSetpointType,
	value: number,
): MockNodeBehavior {
	return {
		handleCC(controller, self, receivedCC) {
			if (
				receivedCC instanceof ThermostatSetpointCCGet
				&& receivedCC.setpointType === type
			) {
				const cc = new ThermostatSetpointCCReport({
					nodeId: controller.ownNodeId,
					type,
					value,
					scale: 0, // Celsius
				});
				return { action: "sendCC", cc };
			}
		},
	};
}

integrationTest(
	"Thermostat Setpoint CC V2: the supported types come from the scan and reports for others are ignored",
	{
		// debug: true,

		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				setpointCC(2, ThermostatSetpointType.Heating),
			],
		},

		additionalDriverOptions: {
			timeouts: {
				// Use the shortest allowed timeout, because the scan
				// can time out for each unsupported type
				report: 500,
			},
		},

		customSetup: async (driver, mockController, mockNode) => {
			// Advertise the wrong types in the V2 bitmask
			mockNode.defineBehavior({
				handleCC(controller, self, receivedCC) {
					if (
						receivedCC instanceof ThermostatSetpointCCSupportedGet
					) {
						const cc = new ThermostatSetpointCCSupportedReport({
							nodeId: controller.ownNodeId,
							supportedSetpointTypes: [
								ThermostatSetpointType["Moist Air"],
							],
						});
						return { action: "sendCC", cc };
					}
				},
			});
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			t.expect(node.getValue(supportedTypesId)).toStrictEqual([
				ThermostatSetpointType.Heating,
			]);
			t.expect(
				node.getValue(setpointId(ThermostatSetpointType.Heating)),
			).toBe(20); // defaultValue of the mock

			// Requesting the bitmask must not overwrite the result of the scan
			await node.commandClasses[
				"Thermostat Setpoint"
			].getSupportedSetpointTypes();
			t.expect(node.getValue(supportedTypesId)).toStrictEqual([
				ThermostatSetpointType.Heating,
			]);

			const moistAir = setpointId(ThermostatSetpointType["Moist Air"]);
			await sendReport(
				mockNode,
				createReport(node, ThermostatSetpointType["Moist Air"], 12),
			);
			t.expect(node.getValue(moistAir)).toBeUndefined();
			t.expect(node.valueDB.hasMetadata(moistAir)).toBe(false);

			await sendReport(
				mockNode,
				createReport(node, ThermostatSetpointType.Heating, 21),
			);
			t.expect(
				node.getValue(setpointId(ThermostatSetpointType.Heating)),
			).toBe(21);

			// A re-interview must find types that were unsupported in an earlier one
			mockNode.defineBehavior(
				respondToGet(ThermostatSetpointType.Furnace, 25),
			);
			await node.interviewCC(CommandClasses["Thermostat Setpoint"]);
			t.expect(node.getValue(supportedTypesId)).toStrictEqual([
				ThermostatSetpointType.Heating,
				ThermostatSetpointType.Furnace,
			]);
			t.expect(
				node.getValue(setpointId(ThermostatSetpointType.Furnace)),
			).toBe(25);
		},
	},
);

integrationTest(
	"Thermostat Setpoint CC V3: reports for unsupported types are ignored until the node answers a request for them",
	{
		// debug: true,

		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				setpointCC(3, ThermostatSetpointType.Heating),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const furnace = setpointId(ThermostatSetpointType.Furnace);

			await sendReport(
				mockNode,
				createReport(node, ThermostatSetpointType.Furnace, 24),
			);
			await sendReport(
				mockNode,
				new ThermostatSetpointCCCapabilitiesReport({
					nodeId: mockController.ownNodeId,
					type: ThermostatSetpointType.Furnace,
					minValue: 5,
					minValueScale: 0, // Celsius
					maxValue: 30,
					maxValueScale: 0, // Celsius
				}),
			);
			t.expect(node.getValue(furnace)).toBeUndefined();
			t.expect(node.valueDB.hasMetadata(furnace)).toBe(false);

			mockNode.defineBehavior(
				respondToGet(ThermostatSetpointType.Furnace, 25),
			);
			const response = await node.commandClasses[
				"Thermostat Setpoint"
			].get(ThermostatSetpointType.Furnace);
			t.expect(response?.value).toBe(25);
			t.expect(node.getValue(furnace)).toBe(25);

			await sendReport(
				mockNode,
				createReport(node, ThermostatSetpointType.Furnace, 26),
			);
			t.expect(node.getValue(furnace)).toBe(26);
		},
	},
);

integrationTest(
	"Thermostat Setpoint CC: reports are accepted while the supported types are unknown",
	{
		// debug: true,

		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				setpointCC(3, ThermostatSetpointType.Heating),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			node.valueDB.removeValue(supportedTypesId);

			await sendReport(
				mockNode,
				createReport(node, ThermostatSetpointType.Furnace, 24),
			);
			t.expect(
				node.getValue(setpointId(ThermostatSetpointType.Furnace)),
			).toBe(24);
		},
	},
);

integrationTest(
	"Thermostat Setpoint CC V3: supported types overridden by a config file are used",
	{
		// debug: true,

		nodeCapabilities: {
			// These IDs match the device config fixture
			manufacturerId: 0x1234,
			productType: 0x5678,
			productId: 0x9abc,
			commandClasses: [
				CommandClasses["Manufacturer Specific"],
				CommandClasses.Version,
				// The config file adds Furnace
				setpointCC(3, ThermostatSetpointType.Heating),
			],
		},

		additionalDriverOptions: {
			storage: {
				deviceConfigPriorityDir: path.join(
					__dirname,
					"fixtures/thermostatSetpointOverrideSupported",
				),
			},
		},

		customSetup: async (driver, mockController, mockNode) => {
			mockNode.defineBehavior(
				respondToGet(ThermostatSetpointType.Furnace, 25),
			);
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			t.expect(node.getValue(supportedTypesId)).toStrictEqual([
				ThermostatSetpointType.Heating,
				ThermostatSetpointType.Furnace,
			]);
			t.expect(
				node.getValue(setpointId(ThermostatSetpointType.Furnace)),
			).toBe(25);
		},
	},
);
