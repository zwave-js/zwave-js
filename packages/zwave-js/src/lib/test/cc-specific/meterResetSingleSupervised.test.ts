import {
	MeterCCGet,
	MeterCCValues,
	RateType,
	SetValueStatus,
} from "@zwave-js/cc";
import { CommandClasses } from "@zwave-js/core";
import { MockZWaveFrameType } from "@zwave-js/testing";
import { wait } from "alcalzone-shared/async";

import { integrationTest } from "../integrationTestSuite.js";

const meterType = 0x01; // Electric
const scale = 0x00; // kWh
const rateType = RateType.Consumed;
const verificationDelayMs = 100;

let reading = 123;

integrationTest(
	"After a supervised reset of a single meter, the meter reading is set to 0 without querying it",
	{
		// debug: true,

		additionalDriverOptions: {
			timeouts: {
				refreshValueAfterTransition: verificationDelayMs,
			},
		},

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

		testBody: async (t, _driver, node, _mockController, mockNode) => {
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
			mockNode.clearReceivedControllerFrames();

			const result = await node.setValue(resetValueId, true);
			t.expect(result.status).toBe(SetValueStatus.Success);
			t.expect(node.getValue(readingValueId)).toBe(0);

			// Expect no Get because its report would also set the reading to 0
			await wait(verificationDelayMs * 3);
			mockNode.assertReceivedControllerFrame(
				(frame) =>
					frame.type === MockZWaveFrameType.Request
					&& frame.payload instanceof MeterCCGet,
				{
					noMatch: true,
					errorMessage:
						"The meter reading should NOT be queried after a supervised reset",
				},
			);
		},
	},
);
