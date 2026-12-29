import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { ZWaveError, ZWaveErrorCodes } from "@zwave-js/core";
import { SerialPort } from "serialport";

import type { EnumeratedPort, Serial } from "../serialport/Bindings.js";
import { createESPHomeFactory } from "../serialport/ESPHomeSocket.js";
import { createNodeSerialPortFactory } from "../serialport/NodeSerialPort.js";
import { createNodeSocketFactory } from "../serialport/NodeSocket.js";

function parseSerialPortURL(url: string): URL {
	try {
		return new URL(url);
	} catch {
		// The TypeError thrown by the URL constructor carries the full input,
		// including the encryption key of esphome:// URLs, so it must not escape.
		// A malformed URL like esphome://host:6053&key=... cannot be redacted
		// reliably, so the message only names the scheme.
		const scheme = url.slice(0, url.indexOf("://") + 3);
		throw new ZWaveError(
			`Invalid ${scheme} serial port URL`,
			ZWaveErrorCodes.Driver_InvalidOptions,
		);
	}
}

/** Returns the host of a URL in the format that Node.js sockets accept */
function getSocketHost(url: URL): string {
	// Strip the square brackets that URLs require around IPv6 addresses,
	// because sockets try to resolve a bracketed address as a hostname
	return url.hostname.replace(/^\[(.*)\]$/, "$1");
}

/** An implementation of the Serial bindings for Node.js */
export const serial: Serial = {
	async createFactoryByPath(path, options) {
		if (path.startsWith("tcp://")) {
			const url = parseSerialPortURL(path);
			return createNodeSocketFactory({
				host: getSocketHost(url),
				port: parseInt(url.port),
			});
		} else if (path.startsWith("esphome://")) {
			// ESPHome connection: esphome://host:port or esphome://host:port?key=base64key
			// If key parameter is present, use encrypted (Noise) connection
			const url = parseSerialPortURL(path);
			// URLSearchParams decodes "+" as a space. Base64 keys never contain spaces,
			// so restore them to accept keys pasted from ESPHome without URL-encoding.
			const encryptionKey = url.searchParams
				.get("key")
				?.replaceAll(" ", "+");

			return createESPHomeFactory({
				host: getSocketHost(url),
				port: url.port ? parseInt(url.port) : undefined,
				encryptionKey,
			});
		} else {
			return createNodeSerialPortFactory(path, undefined, options);
		}
	},

	async list() {
		// Put symlinks to the serial ports first if possible
		const ret: EnumeratedPort[] = [];
		if (os.platform() === "linux") {
			const dir = "/dev/serial/by-id";
			const symlinks = await fs.readdir(dir).catch(() => []);

			for (const l of symlinks) {
				try {
					const fullPath = path.join(dir, l);
					const target = path.join(dir, await fs.readlink(fullPath));
					if (!target.startsWith("/dev/tty")) continue;

					ret.push({
						type: "link",
						path: fullPath,
					});
				} catch {
					// Ignore. The target might not exist or we might not have access.
				}
			}
		}

		// Then the actual serial ports
		const ports = await SerialPort.list();
		ret.push(
			...ports.map((port) => ({
				type: "tty" as const,
				path: port.path,
			})),
		);

		return ret;
	},
};
