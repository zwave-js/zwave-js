import { ThermostatSetpointType } from "@zwave-js/cc";
import {
	ThermostatSetpointCCCapabilitiesReport,
	ThermostatSetpointCCGet,
	ThermostatSetpointCCValues,
} from "@zwave-js/cc/ThermostatSetpointCC";
import { CommandClasses } from "@zwave-js/core";
import {
	MockZWaveFrameType,
	ccCaps,
	createMockZWaveRequestFrame,
} from "@zwave-js/testing";
import { wait } from "alcalzone-shared/async";

import { integrationTest } from "../integrationTestSuite.js";

integrationTest(
	"Thermostat Setpoint CC V2: N/A reports are accepted as the response for unsupported setpoint types",
	{
		// debug: true,

		clearMessageStatsBeforeTest: false,

		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["Thermostat Setpoint"],
					isSupported: true,
					version: 2,
					setpoints: {
						[ThermostatSetpointType.Heating]: {
							minValue: 5,
							maxValue: 30,
							defaultValue: 20,
							scale: "°C",
						},
					},
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			t.expect(node.statistics.timeoutResponse).toBe(0);

			t.expect(
				node.getValue(
					ThermostatSetpointCCValues.supportedSetpointTypes.id,
				),
			).toStrictEqual([ThermostatSetpointType.Heating]);
			t.expect(
				node.getValue(
					ThermostatSetpointCCValues.setpoint(
						ThermostatSetpointType.Heating,
					).id,
				),
			).toBe(20);

			const setpointKeys = node
				.getDefinedValueIDs()
				.filter(
					(id) =>
						id.commandClass
							=== CommandClasses["Thermostat Setpoint"]
						&& id.property === "setpoint",
				)
				.map((id) => id.propertyKey);
			t.expect(setpointKeys).toStrictEqual([
				ThermostatSetpointType.Heating,
			]);

			mockNode.assertReceivedControllerFrame(
				(frame) =>
					frame.type === MockZWaveFrameType.Request
					&& frame.payload instanceof ThermostatSetpointCCGet
					&& !(frame.payload.setpointType in ThermostatSetpointType),
				{
					noMatch: true,
					errorMessage:
						"Should not have requested reserved setpoint types",
				},
			);
		},
	},
);

integrationTest(
	"Thermostat Setpoint CC V3: N/A capabilities reports do not create a setpoint",
	{
		// debug: true,

		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["Thermostat Setpoint"],
					isSupported: true,
					version: 3,
					setpoints: {
						[ThermostatSetpointType.Heating]: {
							minValue: 5,
							maxValue: 30,
							scale: "°C",
						},
					},
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			await mockNode.sendToController(
				createMockZWaveRequestFrame(
					new ThermostatSetpointCCCapabilitiesReport({
						nodeId: mockController.ownNodeId,
						type: ThermostatSetpointType["N/A"],
						minValue: 0,
						minValueScale: 0,
						maxValue: 0,
						maxValueScale: 0,
					}),
					{ ackRequested: false },
				),
			);
			await wait(100);

			const setpointNA = ThermostatSetpointCCValues.setpoint(
				ThermostatSetpointType["N/A"],
			);
			t.expect(node.valueDB.hasMetadata(setpointNA.id)).toBe(false);
		},
	},
);
