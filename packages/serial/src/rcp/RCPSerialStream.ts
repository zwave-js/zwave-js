// This is basically a duplex transform stream wrapper around a
// readable and a writable stream, both compatible with the Web Streams API.
// This allows supporting different low-level connections to a Z-Wave controller,
// whether it's a serial port, a network connection, or something else.
//
// 0 ┌─────────────────┐ ┌─────────────────┐ ┌──
// 1 <--               <--   PassThrough   <-- write
// 1 │    any stream   │ │ ZWaveSerialPort │ │
// 0 -->               -->     Parsers     --> read
// 1 └─────────────────┘ └─────────────────┘ └──

import type {
	ReadableWritablePair,
	UnderlyingSink,
	UnderlyingSource,
} from "node:stream/web";

import type { LogContainer } from "@zwave-js/core";
import type { BytesView } from "@zwave-js/shared";

import { SerialLogger } from "../log/Logger.js";
import { MessageHeaders } from "../message/MessageHeaders.js";
import { RCPParser } from "../parsers/RCPParser.js";
import type { RCPSerialFrame } from "../parsers/RCPSerialFrame.js";
import { SerialBindingPipes } from "../serialport/SerialBindingPipes.js";
import type { ZWaveSerialBindingFactory } from "../serialport/ZWaveSerialStream.js";

/** Re-usable stream factory to create new serial streams */
export class RCPSerialStreamFactory {
	constructor(binding: ZWaveSerialBindingFactory, loggers: LogContainer) {
		this.binding = binding;
		this.logger = new SerialLogger(loggers);
	}

	private binding: ZWaveSerialBindingFactory;
	protected logger: SerialLogger;

	public async createStream(): Promise<RCPSerialStream> {
		// Set up streams for the underlying resource
		const { source, sink } = await this.binding();
		return new RCPSerialStream(source, sink, this.logger);
	}
}

/** Single-use serial stream. Has to be re-created after being closed. */
export class RCPSerialStream implements ReadableWritablePair<
	// The serial binding emits RCPSerialFrames
	RCPSerialFrame,
	// and accepts binary data
	BytesView
> {
	constructor(
		source: UnderlyingSource<BytesView>,
		sink: UnderlyingSink<BytesView>,
		logger: SerialLogger,
	) {
		this.logger = logger;

		// Pipe the underlying source through the parser to the readable side
		const parser = new RCPParser(logger);
		this.readable = parser.readable;
		this.#pipes = new SerialBindingPipes(source, sink, (source, signal) =>
			source.pipeTo(parser.writable, { signal }).catch((_e) => {
				this._isOpen = false;
			}),
		);
		this.writable = this.#pipes.writable;
	}

	protected logger: SerialLogger;

	// Public interface to let consumers read from and write to this stream
	public readonly readable: ReadableStream<RCPSerialFrame>;
	public readonly writable: WritableStream<BytesView>;

	#pipes: SerialBindingPipes;

	/**
	 * Closes the stream. Resolves once the binding has released the
	 * underlying resource, or after a timeout. Never rejects.
	 */
	public close(): Promise<void> {
		this._isOpen = false;
		// The pipes can only close the writable side after this lock is released
		this._writer?.releaseLock();
		this._writer = undefined;
		return this.#pipes.close();
	}

	private _isOpen: boolean = true;
	public get isOpen(): boolean {
		return this._isOpen;
	}

	private _writer: WritableStreamDefaultWriter<BytesView> | undefined;

	public async writeAsync(data: BytesView): Promise<void> {
		if (!this.isOpen) {
			throw new Error("The serial port is not open!");
		}

		if (data.length === 1) {
			switch (data[0]) {
				case MessageHeaders.ACK:
					this.logger.ACK("outbound");
					break;
				case MessageHeaders.NAK:
					this.logger.NAK("outbound");
					break;
			}
		} else {
			this.logger.data("outbound", data);
		}
		// Keep a writer instance to avoid locking and unlocking the
		// writable stream for every write, as this can cause errors
		// when writing in quick succession.
		this._writer ??= this.writable.getWriter();
		await this._writer.write(data);
	}
}
