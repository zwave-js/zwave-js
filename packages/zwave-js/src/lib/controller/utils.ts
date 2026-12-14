import {
	Protocols,
	SecurityClass,
	ZWaveError,
	ZWaveErrorCodes,
	isValidDSK,
	securityClassOrder,
} from "@zwave-js/core";
import { isArray, isObject } from "alcalzone-shared/typeguards";

import type { Task } from "../driver/Task.js";

import {
	type PlannedProvisioningEntry,
	ProvisioningEntryStatus,
} from "./Inclusion.js";

export function assertProvisioningEntry(
	arg: any,
): asserts arg is PlannedProvisioningEntry {
	function fail(why: string): never {
		throw new ZWaveError(
			`Invalid provisioning entry: ${why}`,
			ZWaveErrorCodes.Argument_Invalid,
		);
	}

	if (!isObject(arg)) fail("not an object");

	if (typeof arg.dsk !== "string") fail("dsk must be a string");
	else if (!isValidDSK(arg.dsk)) {
		fail("dsk does not have the correct format");
	}

	if (
		arg.status != undefined
		&& (typeof arg.status !== "number"
			|| !(arg.status in ProvisioningEntryStatus))
	) {
		fail("status is not a ProvisioningEntryStatus");
	}

	if (!isArray(arg.securityClasses)) {
		fail("securityClasses must be an array");
	} else if (
		// Convert holes in sparse arrays to undefined, because every() skips them
		!Array.from(arg.securityClasses).every((sc: any) =>
			securityClassOrder.includes(sc),
		)
	) {
		fail("securityClasses contains invalid entries");
	}

	if (arg.requestedSecurityClasses != undefined) {
		if (!isArray(arg.requestedSecurityClasses)) {
			fail("requestedSecurityClasses must be an array");
		} else if (
			!Array.from(arg.requestedSecurityClasses).every(
				(sc: any) => typeof sc === "number" && sc in SecurityClass,
			)
		) {
			{
				fail("requestedSecurityClasses contains invalid entries");
			}
		}
	}

	if (
		arg.protocol != undefined
		&& (typeof arg.protocol !== "number" || !(arg.protocol in Protocols))
	) {
		fail("protocol is not a valid");
	}

	if (arg.supportedProtocols != undefined) {
		if (!isArray(arg.supportedProtocols)) {
			fail("supportedProtocols must be an array");
		} else if (
			!Array.from(arg.supportedProtocols).every(
				(p: any) => typeof p === "number" && p in Protocols,
			)
		) {
			fail("supportedProtocols contains invalid entries");
		}
	}
}

/**
 * Copies a provisioning entry and the arrays the driver relies on.
 * Additional properties are copied by reference, because they may hold arbitrary user data.
 */
export function copyProvisioningEntry<T extends PlannedProvisioningEntry>(
	entry: T,
): T {
	const ret: T = {
		...entry,
		securityClasses: [...entry.securityClasses],
	};
	if (entry.requestedSecurityClasses) {
		ret.requestedSecurityClasses = [...entry.requestedSecurityClasses];
	}
	if (entry.supportedProtocols) {
		ret.supportedProtocols = [...entry.supportedProtocols];
	}
	return ret;
}

/** Checks if a task belongs to a route rebuilding process */
export function isRebuildRoutesTask(t: Task<unknown>): boolean {
	return (
		t.tag?.id === "rebuild-routes" || t.tag?.id === "rebuild-node-routes"
	);
}

export function getInitial500SeriesNVMBackupChunkSize(
	manufacturerId: number | undefined,
	productType: number | undefined,
	productId: number | undefined,
): number {
	// Some 500 series controllers choke when trying to read from the NVM
	// with a chunk size that is too big.
	if (manufacturerId === 0x86 && productType === 0x01 && productId === 0x5a) {
		// Aeotec Z-Stick Gen5 (some revisions at least)
		return 48;
	}

	if (
		manufacturerId === 0x0115
		&& productType === 0x0400
		&& productId === 0x0001
	) {
		// Z-Wave.me UZB
		return 48;
	}

	// Use the maximum chunk size the Z-Wave stack supports.
	// All other known controllers are fine with that.
	return 168;
}
