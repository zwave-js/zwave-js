import { Bytes, type BytesView, getenv, noop } from "@zwave-js/shared";

import { MessageHeaders } from "../message/MessageHeaders.js";
import { bootloaderMenuPreamble } from "../parsers/BootloaderParsers.js";
import { ZWaveSerialMode } from "../serialport/definitions.js";

const IS_TEST = getenv("NODE_ENV") === "test" || !!getenv("CI");

// A transform stream with two outputs, where only one of both is
// active at the same time

export class SerialModeSwitch extends WritableStream<BytesView> {
	private possiblyCLI = false;
	private pending: BytesView | undefined;

	#mode: ZWaveSerialMode | undefined;
	public get mode(): ZWaveSerialMode | undefined {
		return this.#mode;
	}
	public set mode(mode: ZWaveSerialMode | undefined) {
		this.#mode = mode;
		this.possiblyCLI = false;
		this.pending = undefined;
	}

	// The output sides of the stream
	#serialAPIWriter: WritableStreamDefaultWriter<BytesView>;
	public readonly toSerialAPI: ReadableStream<BytesView>;

	#bootloaderWriter: WritableStreamDefaultWriter<BytesView>;
	public readonly toBootloader: ReadableStream<BytesView>;

	#cliWriter: WritableStreamDefaultWriter<BytesView>;
	public readonly toCLI: ReadableStream<BytesView>;

	public constructor() {
		// Set up a writable stream for the input side of the public interface
		// which also handles dispatching the data to the correct output
		super({
			write: async (chunk) => {
				if (this.mode == undefined) {
					if (chunk.length === 1 && chunk[0] === 0x15) {
						// The CLI answers a NAK with a NAK, but this could also be the Serial API being unable to read a frame
						this.possiblyCLI = true;
					} else {
						if (this.pending) {
							chunk = Bytes.concat([this.pending, chunk]);
							this.pending = undefined;
						}
						// Some hosts receive the line break in front of the bootloader menu
						// or the CLI prompt as a chunk of its own. Line breaks and null bytes
						// don't tell the modes apart, so hold them back and inspect them
						// together with the next chunk.
						if (
							chunk.every(
								(b) => b === 0x00 || b === 0x0a || b === 0x0d,
							)
						) {
							this.pending = chunk;
							return;
						}
						const buffer = Bytes.view(chunk);
						// If we haven't figured out the startup mode yet,
						// inspect the chunk to see if it contains the bootloader preamble
						const str = buffer
							.toString("ascii")
							// like .trim(), but including null bytes
							.replaceAll(/^[\s\0]+|[\s\0]+$/g, "");

						if (str.startsWith(bootloaderMenuPreamble)) {
							// We're sure we're in bootloader mode
							this.mode = ZWaveSerialMode.Bootloader;
						} else if (
							str
								.split("\n")
								.some(
									(line) =>
										line === ">" || line.startsWith("> "),
								)
						) {
							// We're sure we're in CLI mode
							this.mode = ZWaveSerialMode.CLI;
						} else if (
							buffer.every(
								(b) =>
									b === 0x00
									|| b === 0x0a
									|| b === 0x0d
									|| (b >= 0x20 && b <= 0x7e),
							)
							&& buffer.some((b) => b >= 0x20 && b <= 0x7e)
						) {
							// Only printable line breaks, null bytes and at least one printable ASCII character

							// If we've previously seen CLI behavior, we're pretty sure we're in CLI mode
							if (this.possiblyCLI) {
								this.mode = ZWaveSerialMode.CLI;
							} else {
								// We're pretty sure we're in bootloader mode
								this.mode = ZWaveSerialMode.Bootloader;
							}
						} else {
							// We're in Serial API mode
							this.mode = ZWaveSerialMode.SerialAPI;
						}
					}
				} else if (
					this.mode === ZWaveSerialMode.Bootloader
					&& chunk[0] === MessageHeaders.SOF
				) {
					// The Gecko bootloader never sends SOF. Switch back when the application
					// starts instead, e.g. because the bootloader installed a staged update.
					this.mode = ZWaveSerialMode.SerialAPI;
				}

				// On Windows, writing to the parsers immediately seems to lag the event loop
				// long enough that the state machine sometimes has not transitioned to the next state yet.
				// By using setImmediate, we "break" the work into manageable chunks.
				// We have some tests that don't like this though, so we don't do it in tests
				const write = async () => {
					if (this.mode === ZWaveSerialMode.Bootloader) {
						await this.#bootloaderWriter.write(chunk);
						await this.#bootloaderWriter.ready;
					} else if (this.mode === ZWaveSerialMode.CLI) {
						await this.#cliWriter.write(chunk);
						await this.#cliWriter.ready;
					} else {
						await this.#serialAPIWriter.write(chunk);
						await this.#serialAPIWriter.ready;
					}
				};

				if (IS_TEST) {
					await write();
				} else {
					// The write rejects when the stream gets closed in the meantime
					setImmediate(() => void write().catch(noop));
				}
			},
			abort: async (reason) => {
				// We need to abort our sinks so the error is propagated
				try {
					await this.#bootloaderWriter.abort(reason);
				} catch {
					// Don't care
				}
				try {
					await this.#serialAPIWriter.abort(reason);
				} catch {
					// Don't care
				}
				try {
					await this.#cliWriter.abort(reason);
				} catch {
					// Don't care
				}
			},
		});

		// Set put identity streams for the output side of the public interface
		const { readable: toSerialAPI, writable: outputSerialAPI } =
			new TransformStream();
		const { readable: toBootloader, writable: outputBootloader } =
			new TransformStream();
		const { readable: toCLI, writable: outputCLI } = new TransformStream();
		this.toSerialAPI = toSerialAPI;
		this.#serialAPIWriter = outputSerialAPI.getWriter();
		this.toBootloader = toBootloader;
		this.#bootloaderWriter = outputBootloader.getWriter();
		this.toCLI = toCLI;
		this.#cliWriter = outputCLI.getWriter();
	}
}
