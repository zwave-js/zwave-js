import type { UnderlyingSink, UnderlyingSource } from "node:stream/web";

import { type BytesView, noop } from "@zwave-js/shared";

/** `CLOSE_TIMEOUT_MS` sets how long closing a serial stream may take */
export const CLOSE_TIMEOUT_MS = 2000;

/**
 * Connects a serial binding's sink and source to web streams. Closing them
 * releases the binding's resource before `close()` resolves.
 */
export class SerialBindingPipes {
	/**
	 * @param pipeSource Pipes the binding's source to the consumer. It must pass
	 * `signal` to every `pipeTo` and `pipeThrough` call.
	 */
	public constructor(
		source: UnderlyingSource<BytesView>,
		sink: UnderlyingSink<BytesView>,
		pipeSource: (
			source: ReadableStream<BytesView>,
			signal: AbortSignal,
		) => Promise<void>,
	) {
		// Call the binding's close or abort hook at most once.
		// Bindings may implement only one of them to release their resource.
		const release = (hook: () => unknown): Promise<void> => {
			this.#released ??= Promise.resolve().then(hook).then(noop, noop);
			return this.#released;
		};
		const abortSink = (reason?: unknown) =>
			release(() => (sink.abort ? sink.abort(reason) : sink.close?.()));
		this.#releaseSink = abortSink;
		const guardedSink: UnderlyingSink<BytesView> = {
			...sink,
			close: () =>
				release(() =>
					sink.close ? sink.close() : sink.abort?.(undefined),
				),
			abort: abortSink,
		};

		// Write through an identity stream, so the pipe to the sink can be aborted
		const { readable: input, writable } = new TransformStream<
			BytesView,
			BytesView
		>();
		this.writable = writable;
		this.#sinkPipe = input
			.pipeTo(new WritableStream(guardedSink), {
				signal: this.#abort.signal,
			})
			.catch(noop);

		this.#sourcePipe = pipeSource(
			new ReadableStream(source),
			this.#abort.signal,
		);
	}

	public readonly writable: WritableStream<BytesView>;

	#abort = new AbortController();
	#sinkPipe: Promise<void>;
	#sourcePipe: Promise<void>;
	#released: Promise<void> | undefined;
	#releaseSink: () => Promise<void>;
	#closePromise: Promise<void> | undefined;

	/**
	 * Flushes queued writes, stops both pipes and waits until the binding has
	 * released its resource, for at most {@link CLOSE_TIMEOUT_MS}.
	 * The writable side must not be locked. Never rejects.
	 */
	public close(): Promise<void> {
		this.#closePromise ??= this.#close();
		return this.#closePromise;
	}

	async #close(): Promise<void> {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const deadline = new Promise<void>((resolve) => {
			timer = setTimeout(resolve, CLOSE_TIMEOUT_MS);
		});
		try {
			// Close the writable side before aborting, so queued writes reach the binding
			await Promise.race([this.writable.close().catch(noop), deadline]);
			this.#abort.abort();
			await Promise.race([
				Promise.all([this.#sinkPipe, this.#sourcePipe.catch(noop)]),
				deadline,
			]);
			// Release the binding directly if the streams did not call its
			// hooks. That happens when the sink has errored or a write is stuck.
			await Promise.race([this.#releaseSink(), deadline]);
		} finally {
			clearTimeout(timer);
		}
	}
}
