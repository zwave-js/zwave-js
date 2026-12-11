import type { UnderlyingSink, UnderlyingSource } from "node:stream/web";

import { ZWaveError, ZWaveErrorCodes } from "@zwave-js/core";
import type { BytesView } from "@zwave-js/shared";

import type { ZWaveSerialPortImplementation } from "./ZWaveSerialPortImplementation.js";
import type { ZWaveSerialBindingFactory } from "./ZWaveSerialStream.js";

export function wrapLegacySerialBinding(
	legacy: ZWaveSerialPortImplementation,
): ZWaveSerialBindingFactory {
	return async function () {
		const instance = legacy.create();

		await legacy.open(instance);
		let isOpen = true;

		async function close(): Promise<void> {
			if (!isOpen) return;
			isOpen = false;
			try {
				await legacy.close(instance);
			} finally {
				instance.removeAllListeners();
			}
		}

		const sink: UnderlyingSink<BytesView> = {
			start(controller) {
				instance.on("error", (err) => controller.error(err));
			},
			write(data, controller) {
				if (!isOpen) {
					controller.error(new Error("The serial port is not open!"));
				}

				return new Promise((resolve, reject) => {
					instance.write(data, (err) => {
						if (err) reject(err);
						else resolve();
					});
				});
			},
			close() {
				return close();
			},
			abort(_reason) {
				return close();
			},
		};

		let onData: ((data: BytesView) => void) | undefined;

		const source: UnderlyingSource<BytesView> = {
			start(controller) {
				onData = (data) => controller.enqueue(data);
				instance.on("data", onData);
				// Abort source controller too if the serial port closes
				instance.on("close", () => {
					isOpen = false;
					controller.error(
						new ZWaveError(
							`The serial port closed unexpectedly!`,
							ZWaveErrorCodes.Driver_SerialPortClosed,
						),
					);
				});
			},
			cancel() {
				// Keep the other listeners. The sink's close() waits for "close",
				// and an "error" without a listener would crash the process.
				if (onData) instance.off("data", onData);
			},
		};

		return { source, sink };
	};
}
