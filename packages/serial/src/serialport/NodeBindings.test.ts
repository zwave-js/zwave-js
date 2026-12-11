import net from "node:net";

import { log as createZWaveLogContainer } from "@zwave-js/core/bindings/log/node";
import { wait } from "alcalzone-shared/async";
import { type SerialPort, SerialPortMock } from "serialport";
import { beforeEach, test } from "vitest";

import { wrapLegacySerialBinding } from "./LegacyBindingWrapper.js";
import { createNodeSerialPortFactory } from "./NodeSerialPort.js";
import { createNodeSocketFactory } from "./NodeSocket.js";
import { CLOSE_TIMEOUT_MS } from "./SerialBindingPipes.js";
import {
	type ZWaveSerialBindingFactory,
	type ZWaveSerialStream,
	ZWaveSerialStreamFactory,
} from "./ZWaveSerialStream.js";

const PATH = "/dev/zwave-test";

// Closing a real serial port takes a few milliseconds
const instances: SlowClosingPort[] = [];
class SlowClosingPort extends SerialPortMock {
	public constructor(...args: ConstructorParameters<typeof SerialPortMock>) {
		super(...args);
		instances.push(this);
	}

	public override close(callback?: (err: Error | null) => void): void {
		setTimeout(() => super.close(callback), 20);
	}
}

beforeEach(() => {
	instances.length = 0;
	SerialPortMock.binding.reset();
	SerialPortMock.binding.createPort(PATH, { echo: false, record: true });
});

function createStream(
	binding: ZWaveSerialBindingFactory,
): Promise<ZWaveSerialStream> {
	return new ZWaveSerialStreamFactory(
		binding,
		createZWaveLogContainer({ enabled: false }),
	).createStream();
}

async function timedClose(serial: ZWaveSerialStream): Promise<number> {
	const start = Date.now();
	await serial.close();
	return Date.now() - start;
}

for (const write of [false, true]) {
	const suffix = write ? "after a write" : "without a write";

	test(`NodeSerialPort: close() waits for the port to close ${suffix}`, async ({
		expect,
	}) => {
		const serial = await createStream(
			createNodeSerialPortFactory(
				PATH,
				SlowClosingPort as unknown as typeof SerialPort,
			),
		);
		if (write) await serial.writeAsync(Uint8Array.from([0x15]));

		const duration = await timedClose(serial);

		expect(duration).toBeLessThan(CLOSE_TIMEOUT_MS / 2);
		expect(instances[0].isOpen).toBe(false);
	});

	test(`LegacyBindingWrapper: close() waits for an event-based close ${suffix}`, async ({
		expect,
	}) => {
		const serial = await createStream(
			wrapLegacySerialBinding({
				create: () =>
					new SlowClosingPort({
						path: PATH,
						baudRate: 115200,
						autoOpen: false,
					}),
				open: (port) =>
					new Promise<void>((resolve, reject) =>
						(port as SerialPortMock).open((err) =>
							err ? reject(err) : resolve(),
						),
					),
				// Resolve only on the port's "close" event
				close: (port) =>
					new Promise<void>((resolve) => {
						port.once("close", () => resolve());
						(port as SerialPortMock).close();
					}),
			}),
		);
		if (write) await serial.writeAsync(Uint8Array.from([0x15]));

		const duration = await timedClose(serial);

		expect(duration).toBeLessThan(CLOSE_TIMEOUT_MS / 2);
		expect(instances[0].isOpen).toBe(false);
	});

	test(`NodeSocket: close() waits for the socket to close ${suffix}`, async ({
		expect,
	}) => {
		const peers: net.Socket[] = [];
		const server = net.createServer((socket) => {
			// The peer only sees the close after it has read pending data
			socket.resume();
			peers.push(socket);
		});
		await new Promise<void>((resolve) => server.listen(0, resolve));
		const { port } = server.address() as net.AddressInfo;

		try {
			const serial = await createStream(
				createNodeSocketFactory({ host: "127.0.0.1", port }),
			);
			if (write) await serial.writeAsync(Uint8Array.from([0x15]));
			await wait(10);

			const peerClosed = new Promise<void>((resolve) =>
				peers[0].once("close", () => resolve()),
			);
			const duration = await timedClose(serial);

			expect(duration).toBeLessThan(CLOSE_TIMEOUT_MS / 2);
			await peerClosed;
		} finally {
			for (const peer of peers) peer.destroy();
			await new Promise((resolve) => server.close(resolve));
		}
	});
}

test("NodeSocket: close() resolves without an unhandled error when the peer resets the connection", async ({
	expect,
}) => {
	const peers: net.Socket[] = [];
	const server = net.createServer((socket) => {
		// The peer only sees the close after it has read pending data
		socket.resume();
		peers.push(socket);
	});
	await new Promise<void>((resolve) => server.listen(0, resolve));
	const { port } = server.address() as net.AddressInfo;

	try {
		const serial = await createStream(
			createNodeSocketFactory({ host: "127.0.0.1", port }),
		);
		await serial.writeAsync(Uint8Array.from([0x15]));
		await wait(10);

		const closePromise = serial.close();
		peers[0].resetAndDestroy();
		await expect(closePromise).resolves.toBeUndefined();
		// Give a late ECONNRESET time to surface as an unhandled error
		await wait(50);
	} finally {
		await new Promise((resolve) => server.close(resolve));
	}
});
