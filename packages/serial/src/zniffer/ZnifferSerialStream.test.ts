import { log as createZWaveLogContainer } from "@zwave-js/core/bindings/log/node";
import { wait } from "alcalzone-shared/async";
import { test } from "vitest";

import { ZnifferSerialStreamFactory } from "./ZnifferSerialStream.js";

test("close() waits for the binding's source to be cancelled", async ({
	expect,
}) => {
	let cancelled = false;
	const serial = await new ZnifferSerialStreamFactory(
		() =>
			Promise.resolve({
				source: {
					cancel: async () => {
						await wait(30);
						cancelled = true;
					},
				},
				sink: { write: () => {} },
			}),
		createZWaveLogContainer({ enabled: false }),
	).createStream();

	await serial.close();

	expect(cancelled).toBe(true);
});
