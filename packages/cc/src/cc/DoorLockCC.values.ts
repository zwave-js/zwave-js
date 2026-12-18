// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import {
	CommandClasses,
	type EndpointId,
	type GetValueDB,
	ValueMetadata,
	enumValuesToMetadataStates,
} from "@zwave-js/core";

import { V } from "../lib/Values.js";
import { DoorLockMode, DoorLockOperationType } from "../lib/_Types.js";

export const DoorLockCCValues = V.defineCCValues(CommandClasses["Door Lock"], {
	...V.staticProperty("targetMode", {
		...ValueMetadata.UInt8,
		label: "Target lock mode",
		states: enumValuesToMetadataStates(DoorLockMode),
	}),
	...V.staticProperty("currentMode", {
		...ValueMetadata.ReadOnlyUInt8,
		label: "Current lock mode",
		states: enumValuesToMetadataStates(DoorLockMode),
	}),
	...V.staticProperty(
		"duration",
		{
			...ValueMetadata.ReadOnlyDuration,
			label: "Remaining duration until target lock mode",
		},
		{ minVersion: 3 },
	),
	...V.staticProperty("supportedOutsideHandles", undefined, {
		internal: true,
		minVersion: 4,
	}),
	...V.staticProperty("outsideHandlesCanOpenDoorConfiguration", {
		...ValueMetadata.Any,
		label: "Which outside handles can open the door (configuration)",
	}),
	...V.staticProperty("outsideHandlesCanOpenDoor", {
		...ValueMetadata.ReadOnly,
		label: "Which outside handles can open the door (actual status)",
	}),
	...V.staticProperty("supportedInsideHandles", undefined, {
		internal: true,
		minVersion: 4,
	}),
	...V.staticProperty("insideHandlesCanOpenDoorConfiguration", {
		...ValueMetadata.Any,
		label: "Which inside handles can open the door (configuration)",
	}),
	...V.staticProperty("insideHandlesCanOpenDoor", {
		...ValueMetadata.ReadOnly,
		label: "Which inside handles can open the door (actual status)",
	}),
	...V.staticProperty("operationType", {
		...ValueMetadata.UInt8,
		label: "Lock operation type",
		states: enumValuesToMetadataStates(DoorLockOperationType),
	}),
	...V.staticProperty("lockTimeoutConfiguration", {
		...ValueMetadata.UInt16,
		label: "Duration of timed mode in seconds",
	}),
	...V.staticProperty("lockTimeout", {
		...ValueMetadata.ReadOnlyUInt16,
		label: "Seconds until lock mode times out",
	}),
	...V.staticProperty("autoRelockSupported", undefined, {
		internal: true,
		minVersion: 4,
	}),
	...V.staticProperty(
		"autoRelockTime",
		{
			...ValueMetadata.UInt16,
			label: "Duration in seconds until lock returns to secure state",
		},
		{
			minVersion: 4,
			autoCreate: shouldAutoCreateAutoRelockConfigValue,
		},
	),
	...V.staticProperty("holdAndReleaseSupported", undefined, {
		internal: true,
		minVersion: 4,
	}),
	...V.staticProperty(
		"holdAndReleaseTime",
		{
			...ValueMetadata.UInt16,
			label: "Duration in seconds the latch stays retracted",
		},
		{
			minVersion: 4,
			autoCreate: shouldAutoCreateHoldAndReleaseConfigValue,
		},
	),
	...V.staticProperty("twistAssistSupported", undefined, {
		internal: true,
		minVersion: 4,
	}),
	...V.staticProperty(
		"twistAssist",
		{
			...ValueMetadata.Boolean,
			label: "Twist Assist enabled",
		},
		{
			minVersion: 4,
			autoCreate: shouldAutoCreateTwistAssistConfigValue,
		},
	),
	...V.staticProperty("blockToBlockSupported", undefined, {
		internal: true,
		minVersion: 4,
	}),
	...V.staticProperty(
		"blockToBlock",
		{
			...ValueMetadata.Boolean,
			label: "Block-to-block functionality enabled",
		},
		{
			minVersion: 4,
			autoCreate: shouldAutoCreateBlockToBlockConfigValue,
		},
	),
	...V.staticProperty("latchSupported", undefined, { internal: true }),
	...V.staticProperty(
		"latchStatus",
		{
			...ValueMetadata.ReadOnly,
			label: "Current status of the latch",
		},
		{
			autoCreate: shouldAutoCreateLatchStatusValue,
		},
	),
	...V.staticProperty("boltSupported", undefined, { internal: true }),
	...V.staticProperty(
		"boltStatus",
		{
			...ValueMetadata.ReadOnly,
			label: "Current status of the bolt",
		},
		{
			autoCreate: shouldAutoCreateBoltStatusValue,
		},
	),
	...V.staticProperty("doorSupported", undefined, { internal: true }),
	...V.staticProperty(
		"doorStatus",
		{
			...ValueMetadata.ReadOnly,
			label: "Current status of the door",
		},
		{
			autoCreate: shouldAutoCreateDoorStatusValue,
		},
	),
});

function shouldAutoCreateAutoRelockConfigValue(
	ctx: GetValueDB,
	endpoint: EndpointId,
): boolean {
	const valueDB = ctx.tryGetValueDB(endpoint.nodeId);
	if (!valueDB) return false;
	return !!valueDB.getValue(
		DoorLockCCValues.autoRelockSupported.endpoint(endpoint.index),
	);
}

function shouldAutoCreateHoldAndReleaseConfigValue(
	ctx: GetValueDB,
	endpoint: EndpointId,
): boolean {
	const valueDB = ctx.tryGetValueDB(endpoint.nodeId);
	if (!valueDB) return false;
	return !!valueDB.getValue(
		DoorLockCCValues.holdAndReleaseSupported.endpoint(endpoint.index),
	);
}

function shouldAutoCreateTwistAssistConfigValue(
	ctx: GetValueDB,
	endpoint: EndpointId,
): boolean {
	const valueDB = ctx.tryGetValueDB(endpoint.nodeId);
	if (!valueDB) return false;
	return !!valueDB.getValue(
		DoorLockCCValues.twistAssistSupported.endpoint(endpoint.index),
	);
}

function shouldAutoCreateBlockToBlockConfigValue(
	ctx: GetValueDB,
	endpoint: EndpointId,
): boolean {
	const valueDB = ctx.tryGetValueDB(endpoint.nodeId);
	if (!valueDB) return false;
	return !!valueDB.getValue(
		DoorLockCCValues.blockToBlockSupported.endpoint(endpoint.index),
	);
}

function shouldAutoCreateLatchStatusValue(
	ctx: GetValueDB,
	endpoint: EndpointId,
): boolean {
	const valueDB = ctx.tryGetValueDB(endpoint.nodeId);
	if (!valueDB) return false;
	return !!valueDB.getValue(
		DoorLockCCValues.latchSupported.endpoint(endpoint.index),
	);
}

function shouldAutoCreateBoltStatusValue(
	ctx: GetValueDB,
	endpoint: EndpointId,
): boolean {
	const valueDB = ctx.tryGetValueDB(endpoint.nodeId);
	if (!valueDB) return false;
	return !!valueDB.getValue(
		DoorLockCCValues.boltSupported.endpoint(endpoint.index),
	);
}

function shouldAutoCreateDoorStatusValue(
	ctx: GetValueDB,
	endpoint: EndpointId,
): boolean {
	const valueDB = ctx.tryGetValueDB(endpoint.nodeId);
	if (!valueDB) return false;
	return !!valueDB.getValue(
		DoorLockCCValues.doorSupported.endpoint(endpoint.index),
	);
}
