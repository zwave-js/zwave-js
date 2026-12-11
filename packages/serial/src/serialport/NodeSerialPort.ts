import type { UnderlyingSink, UnderlyingSource } from "node:stream/web";

import { ZWaveError, ZWaveErrorCodes } from "@zwave-js/core";
import type { BytesView } from "@zwave-js/shared";
import { SerialPort } from "serialport";

import type { SerialBindingFactoryOptions } from "./Bindings.js";
import type { DisconnectError } from "./DisconnectError.js";
import type { ZWaveSerialBindingFactory } from "./ZWaveSerialStream.js";

/** The default version of the Z-Wave serial binding factory that works using node-serialport */
export function createNodeSerialPortFactory(
	port: string,
	Binding: typeof SerialPort = SerialPort,
	options?: SerialBindingFactoryOptions,
): ZWaveSerialBindingFactory {
	return async function () {
		const { baudrate = 115200 } = options ?? {};

		const serial = new Binding({
			path: port,
			autoOpen: false,
			baudRate: baudrate,
			dataBits: 8,
			stopBits: 1,
			parity: "none",
			// Do not assert DTR (Windows) or drop it on close (Linux/macOS).
			// Some controllers wire DTR/RTS to reset/bootloader logic and would
			// otherwise unintentionally enter the bootloader.
			hupcl: false,
		});

		let isOpen = serial.isOpen;

		function removeListeners() {
			serial.removeAllListeners("close");
			serial.removeAllListeners("error");
			serial.removeAllListeners("open");
		}

		async function close(): Promise<void> {
			if (!isOpen) return;
			isOpen = false;

			return new Promise((resolve) => {
				removeListeners();
				serial.once("close", resolve);
				serial.close();
			});
		}

		function open(): Promise<void> {
			return new Promise<void>((resolve, reject) => {
				const onClose = () => {
					removeListeners();
					reject(
						new ZWaveError(
							`The serial port closed unexpectedly!`,
							ZWaveErrorCodes.Driver_SerialPortClosed,
						),
					);
				};
				const onError = (err: Error) => {
					removeListeners();
					reject(err);
				};
				const onOpen = () => {
					removeListeners();
					isOpen = true;
					resolve();
				};

				serial.once("close", onClose);
				serial.once("error", onError);
				serial.once("open", onOpen);

				serial.open();
			});
		}

		await close();
		await open();

		// Once the serialport is opened, wrap it as web streams.
		// This could be done in the start method of the sink, but handling async errors is a pain there.

		const sink: UnderlyingSink<BytesView> = {
			start(controller) {
				serial.on("error", (err) => controller.error(err));
			},
			write(data, controller) {
				if (!isOpen) {
					controller.error(new Error("The serial port is not open!"));
				}

				return new Promise((resolve, reject) => {
					serial.write(data, (err) => {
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
				serial.on("data", onData);
				// Abort source controller too if the serial port closes
				serial.on("close", (err?: DisconnectError) => {
					if (err?.disconnected === true) {
						isOpen = false;
						controller.error(
							new ZWaveError(
								`The serial port closed unexpectedly!`,
								ZWaveErrorCodes.Driver_SerialPortClosed,
							),
						);
					}
				});
			},
			cancel() {
				// Keep the other listeners. The sink's close() waits for "close",
				// and an "error" without a listener would crash the process.
				if (onData) serial.off("data", onData);
			},
		};

		return { source, sink };
	};
}
