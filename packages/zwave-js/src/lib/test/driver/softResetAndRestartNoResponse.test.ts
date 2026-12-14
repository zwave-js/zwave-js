import { ZWaveErrorCodes } from "@zwave-js/core";
import { wait } from "alcalzone-shared/async";
import { vi } from "vitest";

import { integrationTest } from "../integrationTestSuite.js";

integrationTest(
	"When the Serial API does not respond after softResetAndRestart, the driver is destroyed and not restarted",
	{
		// debug: true,

		additionalDriverOptions: {
			testingHooks: {
				skipNodeInterview: true,
			},
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			// A silent controller takes over a minute to give up, because of fixed backoff delays
			vi.spyOn(driver as any, "ensureSerialAPI").mockResolvedValue(false);

			const onError = vi.fn();
			driver.on("error", onError);

			await driver.softResetAndRestart();

			// Give a wrongly started controller interview time to fail
			await wait(100);

			t.expect(onError).toHaveBeenCalledOnce();
			t.expect(onError.mock.calls[0][0].code).toBe(
				ZWaveErrorCodes.Driver_Failed,
			);
			t.expect((driver as any)._controller).toBeUndefined();
		},
	},
);
