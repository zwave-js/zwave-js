import { MeterCCValues } from "@zwave-js/cc/MeterCC";
import { CommandClasses } from "@zwave-js/core";
import { ccCaps } from "@zwave-js/testing";

import { integrationTest } from "../integrationTestSuite.js";

const ELECTRIC = 0x01;
const meterCaps = ccCaps({
	ccId: CommandClasses.Meter,
	version: 6,
	meterType: ELECTRIC,
	supportedScales: [0x00, 0x02], // kWh, W
	supportedRateTypes: [0x01], // Consumed
	supportsReset: true,
});

integrationTest(
	"A supervised reset of all meters sets only the accumulated values of its endpoint to 0",
	{
		// debug: true,

		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				CommandClasses.Supervision,
				{
					ccId: CommandClasses["Multi Channel"],
					version: 2,
				},
				meterCaps,
			],
			endpoints: [{ commandClasses: [meterCaps] }],
		},

		async testBody(t, driver, node, mockController, mockNode) {
			const kWh = MeterCCValues.value(ELECTRIC, 0x01, 0x00);
			const watt = MeterCCValues.value(ELECTRIC, 0x01, 0x02);
			// Store a kWh and a W reading on endpoints 0 and 1
			for (const endpoint of [0, 1]) {
				node.valueDB.setValue(kWh.endpoint(endpoint), 12.5);
				node.valueDB.setValue(watt.endpoint(endpoint), 100);
			}

			// Reset all meters of the root endpoint
			await node.setValue(MeterCCValues.resetAll.endpoint(0), true);

			// Only the kWh reading of endpoint 0 is 0
			t.expect(node.getValue(kWh.endpoint(0))).toBe(0);
			t.expect(node.getValue(watt.endpoint(0))).toBe(100);
			t.expect(node.getValue(kWh.endpoint(1))).toBe(12.5);
			t.expect(node.getValue(watt.endpoint(1))).toBe(100);
		},
	},
);
