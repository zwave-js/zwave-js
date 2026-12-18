import { MeterCCValues, RateType, SetValueStatus } from "@zwave-js/cc";
import { CommandClasses } from "@zwave-js/core";

import { integrationTest } from "../integrationTestSuite.js";

const meterType = 0x01; // Electric
const scale = 0x00; // kWh
const rateType = RateType.Consumed;

let reading = 123;

integrationTest(
	"After a supervised reset of a single meter, the meter reading is set to 0",
	{
		// debug: true,

		nodeCapabilities: {
			commandClasses: [
				{
					ccId: CommandClasses.Supervision,
					version: 2,
					isSupported: true,
				},
				{
					ccId: CommandClasses.Meter,
					version: 6,
					isSupported: true,
					meterType,
					supportedScales: [scale],
					supportedRateTypes: [rateType],
					supportsReset: true,
					getValue: () => reading,
					onReset: () => {
						reading = 0;
					},
				},
			],
		},

		testBody: async (t, _driver, node, _mockController, _mockNode) => {
			const readingValueId = MeterCCValues.value(
				meterType,
				rateType,
				scale,
			).endpoint(0);
			const resetValueId = MeterCCValues.resetSingle(
				meterType,
				rateType,
				scale,
			).endpoint(0);

			t.expect(node.getValue(readingValueId)).toBe(123);

			const result = await node.setValue(resetValueId, true);
			t.expect(result.status).toBe(SetValueStatus.Success);

			t.expect(node.getValue(readingValueId)).toBe(0);
		},
	},
);
