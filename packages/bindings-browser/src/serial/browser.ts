import { type ZWaveSerialBindingFactory } from "@zwave-js/serial";
import { type BytesView, noop } from "@zwave-js/shared";

export function createWebSerialPortFactory(
	port: SerialPort,
): ZWaveSerialBindingFactory {
	let writer: WritableStreamDefaultWriter<BytesView> | undefined;
	let reader: ReadableStreamDefaultReader<BytesView> | undefined;
	let readerReleased: Promise<void> | undefined;

	/**
	 * Releases the locks on the port's streams and leaves the port open, because
	 * its owner may reuse it for another driver. Resolves only after both locks
	 * are released, so the owner can call `port.close()` right away.
	 */
	async function releaseLocks(): Promise<void> {
		const w = writer;
		writer = undefined;
		w?.releaseLock();

		const r = reader;
		if (r) {
			reader = undefined;
			readerReleased = r
				.cancel()
				// cancel() rejects when source.start() has already released the reader
				.catch(noop)
				.then(() => r.releaseLock());
		}
		// A second caller must wait for a cancel that is still running
		await readerReleased;
	}

	const sink: UnderlyingSink<BytesView> = {
		async write(chunk) {
			writer ??= port.writable!.getWriter();
			await writer.write(chunk);
		},
		close: releaseLocks,
		abort: releaseLocks,
	};

	const source: UnderlyingDefaultSource<BytesView> = {
		async start(controller) {
			// Keep a local reference, because releaseLocks() clears `reader`
			// while this loop still runs
			const r =
				port.readable!.getReader() as ReadableStreamDefaultReader<BytesView>;
			reader = r;
			try {
				while (true) {
					const { value, done } = await r.read();
					if (done) {
						break;
					}
					controller.enqueue(value);
				}
			} finally {
				r.releaseLock();
			}
		},
		cancel: releaseLocks,
	};

	// Apparently the types flip-flop between being compatible and not being compatible
	// between the node and browser versions of the Web Streams API
	return () => Promise.resolve({ source, sink }) as any;
}
