import { log as createZWaveLogContainer } from "@zwave-js/core/bindings/log/node";
import { ZWaveSerialStreamFactory } from "@zwave-js/serial";
import { wait } from "alcalzone-shared/async";
import { test } from "vitest";

import { createWebSerialPortFactory } from "./browser.js";

// A fake Web Serial port that stays open until closed and cancels its
// readable side asynchronously, like a real port does
function createFakePort(): SerialPort {
	const readable = new ReadableStream<Uint8Array>({
		async cancel() {
			await wait(50);
		},
	});
	const writable = new WritableStream<Uint8Array>({
		async write() {},
	});
	return { readable, writable } as unknown as SerialPort;
}

async function createStream(port: SerialPort) {
	const factory = new ZWaveSerialStreamFactory(
		createWebSerialPortFactory(port),
		createZWaveLogContainer({ enabled: false }),
	);
	return factory.createStream();
}

test("closing the stream releases both port locks before it resolves", async ({
	expect,
}) => {
	const port = createFakePort();
	const serial = await createStream(port);
	await serial.writeAsync(Uint8Array.from([0x15]));

	expect(port.readable!.locked).toBe(true);
	expect(port.writable!.locked).toBe(true);

	await serial.close();

	expect(port.readable!.locked).toBe(false);
	expect(port.writable!.locked).toBe(false);
});

test("closing the stream without writing releases both port locks before it resolves", async ({
	expect,
}) => {
	const port = createFakePort();
	const serial = await createStream(port);

	await serial.close();

	expect(port.readable!.locked).toBe(false);
	expect(port.writable!.locked).toBe(false);
});

test("the same binding can be used for another stream after closing", async ({
	expect,
}) => {
	const port = createFakePort();
	const factory = new ZWaveSerialStreamFactory(
		createWebSerialPortFactory(port),
		createZWaveLogContainer({ enabled: false }),
	);

	const first = await factory.createStream();
	await first.writeAsync(Uint8Array.from([0x15]));
	await first.close();

	const second = await factory.createStream();
	await expect(
		second.writeAsync(Uint8Array.from([0x15])),
	).resolves.toBeUndefined();
	await second.close();

	expect(port.readable!.locked).toBe(false);
	expect(port.writable!.locked).toBe(false);
});
