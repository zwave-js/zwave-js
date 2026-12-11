import { log as createZWaveLogContainer } from "@zwave-js/core/bindings/log/node";
import { ZWaveSerialStreamFactory } from "@zwave-js/serial";
import { wait } from "alcalzone-shared/async";
import { test, vi } from "vitest";

import { createWebSerialPortFactory } from "./browser.js";

interface FakePortOptions {
	write?: (chunk: Uint8Array) => Promise<void>;
}

// A fake Web Serial port. Like a real one, it replaces streams that were
// cancelled or errored, cancels its readable side asynchronously and
// refuses to close while one of its streams is locked.
class FakeSerialPort {
	public constructor(private options: FakePortOptions = {}) {}

	#readable: ReadableStream<Uint8Array> | undefined;
	#writable: WritableStream<Uint8Array> | undefined;
	public readController:
		| ReadableStreamDefaultController<Uint8Array>
		| undefined;

	public get readable(): ReadableStream<Uint8Array> {
		this.#readable ??= new ReadableStream<Uint8Array>({
			start: (controller) => {
				this.readController = controller;
			},
			cancel: async () => {
				await wait(50);
				this.#readable = undefined;
			},
		});
		return this.#readable;
	}

	public get writable(): WritableStream<Uint8Array> {
		this.#writable ??= new WritableStream<Uint8Array>({
			write: (chunk) => this.options.write?.(chunk),
			abort: () => {
				this.#writable = undefined;
			},
		});
		return this.#writable;
	}

	public failReading(): void {
		this.readController?.error(new Error("The device has been lost"));
		this.#readable = undefined;
	}

	public async close(): Promise<void> {
		if (this.#readable?.locked || this.#writable?.locked) {
			throw new TypeError("Cannot cancel a locked stream");
		}
		await this.#readable?.cancel();
		await this.#writable?.abort();
	}
}

function createFactory(port: FakeSerialPort) {
	return new ZWaveSerialStreamFactory(
		createWebSerialPortFactory(port as unknown as SerialPort),
		createZWaveLogContainer({ enabled: false }),
	);
}

test("The port can be closed right after closing the stream", async ({
	expect,
}) => {
	const port = new FakeSerialPort();
	const serial = await createFactory(port).createStream();
	await serial.writeAsync(Uint8Array.from([0x15]));

	await serial.close();

	await expect(port.close()).resolves.toBeUndefined();
});

test("The port can be closed right after closing a stream that never wrote", async ({
	expect,
}) => {
	const port = new FakeSerialPort();
	const serial = await createFactory(port).createStream();

	await serial.close();

	await expect(port.close()).resolves.toBeUndefined();
});

test("The port can be closed after reading has failed", async ({ expect }) => {
	const port = new FakeSerialPort();
	const serial = await createFactory(port).createStream();
	await serial.writeAsync(Uint8Array.from([0x15]));

	port.failReading();
	await wait(1);
	expect(serial.isOpen).toBe(false);
	await serial.close();

	await expect(port.close()).resolves.toBeUndefined();
});

test("The port can be closed after writing has failed", async ({ expect }) => {
	const port = new FakeSerialPort({
		write: () => Promise.reject(new Error("write failed")),
	});
	const serial = await createFactory(port).createStream();
	await serial.writeAsync(Uint8Array.from([0x15]));
	await wait(1);

	await serial.close();

	await expect(port.close()).resolves.toBeUndefined();
});

test("Closing the stream releases the port when a write is stuck", async ({
	expect,
}) => {
	vi.useFakeTimers({ toFake: ["setTimeout"] });
	try {
		const port = new FakeSerialPort({ write: () => new Promise(() => {}) });
		const serial = await createFactory(port).createStream();
		await serial.writeAsync(Uint8Array.from([0x15]));

		const closePromise = serial.close();
		await vi.runAllTimersAsync();
		await closePromise;

		expect(port.readable.locked).toBe(false);
		expect(port.writable.locked).toBe(false);
	} finally {
		vi.useRealTimers();
	}
});

test("A binding can be reused for a new stream after the previous one was closed", async ({
	expect,
}) => {
	const written: number[] = [];
	const port = new FakeSerialPort({
		write: async (chunk) => {
			written.push(...chunk);
		},
	});
	const factory = createFactory(port);

	const first = await factory.createStream();
	await first.writeAsync(Uint8Array.from([0x15]));
	await first.close();

	const second = await factory.createStream();
	await second.writeAsync(Uint8Array.from([0x06]));
	await wait(1);
	expect(written).toEqual([0x15, 0x06]);

	const reader = second.readable.getReader();
	port.readController!.enqueue(Uint8Array.from([0x06]));
	const { value } = await reader.read();
	reader.releaseLock();
	expect(value?.data).toEqual(0x06);

	await second.close();
	await expect(port.close()).resolves.toBeUndefined();
});
