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
	 * @param pipeSource Pipes the data read from the binding into the stream's
	 * parser and returns the pipe's promise. `close()` stops reading through
	 * `signal`, so it must be passed to every `pipeTo()` and `pipeThrough()` call.
	 */
	public constructor(
		source: UnderlyingSource<BytesView>,
		sink: UnderlyingSink<BytesView>,
		pipeSource: (
			source: ReadableStream<BytesView>,
			signal: AbortSignal,
		) => Promise<void>,
	) {
		let released: Promise<void> | undefined;

		// The binding's close or abort hook must run at most once
		function releaseOnce(hook: () => unknown): Promise<void> {
			released ??= Promise.resolve().then(hook).then(noop, noop);
			return released;
		}

		function closeSink(): Promise<void> {
			return releaseOnce(() => {
				if (sink.close) {
					return sink.close();
				} else {
					// Some bindings release their resource only in abort()
					return sink.abort?.(undefined);
				}
			});
		}

		function abortSink(reason?: unknown): Promise<void> {
			return releaseOnce(() => {
				if (sink.abort) {
					return sink.abort(reason);
				} else {
					// Some bindings release their resource only in close()
					return sink.close?.();
				}
			});
		}

		this.#releaseSink = abortSink;
		// Call the hooks on the sink itself, because it may be a class instance
		const guardedSink: UnderlyingSink<BytesView> = {
			start: (controller) => sink.start?.(controller),
			write: (chunk, controller) => sink.write?.(chunk, controller),
			close: closeSink,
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
		// Every wait below ends early when this resolves
		const deadline = new Promise<void>((resolve) => {
			timer = setTimeout(resolve, CLOSE_TIMEOUT_MS);
		});
		try {
			// Close the writable side before aborting, so queued writes reach the binding
			await Promise.race([
				// Resolves once all queued writes have entered the pipe to the sink
				this.writable.close().catch(noop),
				deadline,
			]);

			// Stop both pipes. This cancels the source and aborts the sink
			// if the pipe has not closed it yet.
			this.#abort.abort();
			await Promise.race([
				Promise.all([
					// Settles after the sink's close or abort hook has finished
					this.#sinkPipe,
					// Settles after the source's cancel hook has finished
					this.#sourcePipe.catch(noop),
				]),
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
