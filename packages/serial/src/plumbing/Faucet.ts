/**
 * Connects a readable stream and a writable stream
 * while allowing the writable stream to be temporarily disconnected
 * or un-writable.
 *
 * Data that is emitted while no writable stream is connected is discarded.
 */
export class Faucet<T> {
	/** Creates a new Faucet. The data starts flowing immediately */
	public constructor(
		readable: ReadableStream<T>,
		writable?: WritableStream<T>,
	) {
		this.#readable = readable;
		this.#writable = writable;

		void this.#flow();
	}

	#readable: ReadableStream<T>;
	#writable: WritableStream<T> | undefined;

	#abort: AbortController | undefined;

	/**
	 * Connects a new writable to the faucet.
	 * If a writable is already connected, it is replaced.
	 */
	public connect(writable: WritableStream<T>): void {
		this.#writable = writable;
	}

	/**
	 * Disconnects the current writable from the faucet.
	 */
	public disconnect(): void {
		this.#writable = undefined;
	}

	async #flow() {
		const reader = this.#readable.getReader();
		const abort = new AbortController();
		this.#abort = abort;
		// Release the lock on close() so the pending read rejects and the loop ends.
		// The read must not be raced against a promise that stays pending until close(),
		// because every race adds a reaction to that promise and retains the chunk.
		abort.signal.addEventListener("abort", () => reader.releaseLock(), {
			once: true,
		});

		try {
			while (!abort.signal.aborted) {
				const result = await reader.read();
				if (result.done || result.value == undefined) break;

				let writer;
				try {
					writer = this.#writable?.getWriter();
					await writer?.write(result.value);
				} catch {
					// ignore
				} finally {
					writer?.releaseLock();
				}
			}
		} catch (e) {
			if (!abort.signal.aborted) throw e;
		} finally {
			reader.releaseLock();
		}
	}

	/** Closes the faucet and stops reading data */
	public close(): void {
		this.#abort?.abort();
	}
}
