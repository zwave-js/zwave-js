import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";

import { createDeferredPromise } from "alcalzone-shared/deferred-promise";
import { test } from "vitest";

import { Faucet } from "./Faucet.js";

setFlagsFromString("--expose-gc");
const gc = runInNewContext("gc") as () => void;

async function settle(): Promise<void> {
	for (let i = 0; i < 5; i++) {
		await new Promise((r) => setImmediate(r));
		gc();
	}
}

test("Faucet does not retain chunks it has passed on while open", async (t) => {
	// Connect a faucet that resolves allReceived after 11 writes
	let controller!: ReadableStreamDefaultController<object>;
	const readable = new ReadableStream<object>({
		start(c) {
			controller = c;
		},
	});
	let received = 0;
	const allReceived = createDeferredPromise<void>();
	const writable = new WritableStream<object>({
		write() {
			if (++received === 11) allReceived.resolve();
		},
	});
	const faucet = new Faucet(readable, writable);

	// Send one tracked chunk, followed by 10 more so the faucet moves past it.
	// Create the chunk in a separate function, so no variable of this test keeps it alive
	const enqueueTracked = () => {
		const chunk = { data: new Uint8Array(1024) };
		controller.enqueue(chunk);
		return new WeakRef(chunk);
	};
	const chunkRef = enqueueTracked();
	for (let i = 0; i < 10; i++) controller.enqueue({ i });
	// Wait until all chunks are written, then force GC
	await allReceived;
	await settle();

	// The tracked chunk must be collected while the faucet is still open
	t.expect(chunkRef.deref()).toBeUndefined();
	faucet.close();
});

test("close() stops the flow of data", async (t) => {
	// Connect a faucet that records every written chunk
	let controller!: ReadableStreamDefaultController<number>;
	const readable = new ReadableStream<number>({
		start(c) {
			controller = c;
		},
	});
	const received: number[] = [];
	const writable = new WritableStream<number>({
		write(chunk) {
			received.push(chunk);
		},
	});
	const faucet = new Faucet(readable, writable);

	// Send one chunk while open, close, then send another one
	controller.enqueue(1);
	await settle();
	faucet.close();
	await settle();
	controller.enqueue(2);
	await settle();

	// Only the first chunk arrives and the readable is unlocked again
	t.expect(received).toStrictEqual([1]);
	t.expect(readable.locked).toBe(false);
});
