import type { UnderlyingSink, UnderlyingSource } from "node:stream/web";

import { log as createZWaveLogContainer } from "@zwave-js/core/bindings/log/node";
import type { BytesView } from "@zwave-js/shared";
import { wait } from "alcalzone-shared/async";
import { afterEach, test, vi } from "vitest";

import { CLOSE_TIMEOUT_MS } from "./SerialBindingPipes.js";
import {
	type ZWaveSerialStream,
	ZWaveSerialStreamFactory,
} from "./ZWaveSerialStream.js";

afterEach(() => {
	vi.useRealTimers();
});

function createStream(
	source: UnderlyingSource<BytesView>,
	sink: UnderlyingSink<BytesView>,
): Promise<ZWaveSerialStream> {
	const factory = new ZWaveSerialStreamFactory(
		() => Promise.resolve({ source, sink }),
		createZWaveLogContainer({ enabled: false }),
	);
	return factory.createStream();
}

// A source that stays open until it gets cancelled
function idleSource(
	onCancel?: () => Promise<void>,
): UnderlyingSource<BytesView> {
	return { cancel: onCancel };
}

test("close() resolves only after slow sink and source hooks have finished", async ({
	expect,
}) => {
	const done: string[] = [];
	const serial = await createStream(
		idleSource(async () => {
			await wait(30);
			done.push("source.cancel");
		}),
		{
			write: () => {},
			close: async () => {
				await wait(30);
				done.push("sink.close");
			},
			abort: async () => {
				await wait(30);
				done.push("sink.abort");
			},
		},
	);
	await serial.writeAsync(Uint8Array.from([0x15]));

	await serial.close();

	expect(done).toContain("source.cancel");
	expect(done.filter((d) => d.startsWith("sink."))).toHaveLength(1);
});

test("close() releases the sink when a write has failed before", async ({
	expect,
}) => {
	const abort = vi.fn();
	const serial = await createStream(idleSource(), {
		write: () => Promise.reject(new Error("write failed")),
		abort,
	});
	// The write goes through an identity stream first, so the error
	// only shows up on the next write
	await serial.writeAsync(Uint8Array.from([0x15]));
	await wait(1);
	await expect(serial.writeAsync(Uint8Array.from([0x15]))).rejects.toThrow();

	await serial.close();

	expect(abort).toHaveBeenCalledOnce();
});

test("close() releases the sink when reading has failed before", async ({
	expect,
}) => {
	const abort = vi.fn();
	const serial = await createStream(
		{
			start: (controller) => controller.error(new Error("read failed")),
		},
		{ write: () => {}, abort },
	);
	await wait(1);
	expect(serial.isOpen).toBe(false);

	await serial.close();

	expect(abort).toHaveBeenCalledOnce();
});

test("close() calls sink.close() when the sink has no abort hook", async ({
	expect,
}) => {
	const close = vi.fn();
	const serial = await createStream(idleSource(), {
		write: () => Promise.reject(new Error("write failed")),
		close,
	});
	// The write goes through an identity stream first, so the error
	// only shows up on the next write
	await serial.writeAsync(Uint8Array.from([0x15]));
	await wait(1);
	await expect(serial.writeAsync(Uint8Array.from([0x15]))).rejects.toThrow();

	await serial.close();

	expect(close).toHaveBeenCalledOnce();
});

test("Calling close() twice releases the sink only once", async ({
	expect,
}) => {
	const close = vi.fn();
	const abort = vi.fn();
	const serial = await createStream(idleSource(), {
		write: () => {},
		close,
		abort,
	});
	await serial.writeAsync(Uint8Array.from([0x15]));

	await Promise.all([serial.close(), serial.close()]);
	await serial.close();

	expect(close.mock.calls.length + abort.mock.calls.length).toBe(1);
});

test("close() gives up on a stuck write after the timeout and still releases the sink", async ({
	expect,
}) => {
	vi.useFakeTimers();
	const abort = vi.fn();
	const serial = await createStream(idleSource(), {
		// This write never finishes
		write: () => new Promise(() => {}),
		abort,
	});
	void serial.writeAsync(Uint8Array.from([0x15])).catch(() => {});
	await vi.advanceTimersByTimeAsync(1);

	let closed = false;
	const closePromise = serial.close().then(() => {
		closed = true;
	});
	await vi.advanceTimersByTimeAsync(CLOSE_TIMEOUT_MS - 10);
	expect(closed).toBe(false);

	await vi.advanceTimersByTimeAsync(20);
	await closePromise;
	expect(closed).toBe(true);
	expect(abort).toHaveBeenCalledOnce();
});

test("A sink that is a class instance still receives writes", async ({
	expect,
}) => {
	const written: number[] = [];
	class ClassSink {
		public write(chunk: BytesView): void {
			written.push(...chunk);
		}
	}
	const serial = await createStream(idleSource(), new ClassSink());

	await serial.writeAsync(Uint8Array.from([0x15]));
	await wait(1);
	await serial.close();

	expect(written).toEqual([0x15]);
});
