// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import {
	CommandClasses,
	type EndpointId,
	type GetValueDB,
	ValueMetadata,
} from "@zwave-js/core";
import { num2hex } from "@zwave-js/shared";

import { V } from "../lib/Values.js";

export const NotificationCCValues = V.defineCCValues(
	CommandClasses.Notification,
	{
		...V.staticProperty("supportsV1Alarm", undefined, {
			internal: true,
			supportsEndpoints: false,
		}),
		...V.staticProperty("supportedNotificationTypes", undefined, {
			internal: true,
			supportsEndpoints: false,
		}),
		...V.staticProperty("notificationMode", undefined, {
			internal: true,
			supportsEndpoints: false,
		}),
		...V.staticProperty("lastRefresh", undefined, {
			internal: true,
		}),
		...V.staticProperty("alarmType", {
			...ValueMetadata.ReadOnlyUInt8,
			label: "Alarm Type",
		}),
		...V.staticProperty("alarmLevel", {
			...ValueMetadata.ReadOnlyUInt8,
			label: "Alarm Level",
		}),
		// Synthetic notification variable to simplify working with Open/Close/Tilted states
		...V.staticPropertyAndKeyWithName(
			"openingState",
			"Access Control",
			"Opening state",
			{
				// Must be a number for compatibility reasons
				...ValueMetadata.ReadOnlyUInt8,
				label: "Opening state",
				states: {
					[0x00]: "Closed",
					[0x01]: "Open",
				},
				ccSpecific: {
					notificationType: 0x06,
				},
			},
			{
				autoCreate: shouldAutoCreateSyntheticDoorSensorValue,
			},
		),
		// Previous attempts at fixing the door state mess, but only made things worse.
		...V.staticPropertyAndKeyWithName(
			"deprecated_doorStateSimple",
			"Access Control",
			"Door state (simple)",
			{
				// Must be a number for compatibility reasons
				...ValueMetadata.ReadOnlyUInt8,
				label: "Door state (simple)",
				states: {
					[0x16]: "Window/door is open",
					[0x17]: "Window/door is closed",
				},
				ccSpecific: {
					notificationType: 0x06,
				},
			},
			{
				autoCreate: shouldAutoCreateSyntheticDoorSensorValue,
			},
		),
		// Previous attempts at fixing the door state mess, but only made things worse.
		...V.staticPropertyAndKeyWithName(
			"deprecated_doorTiltState",
			"Access Control",
			"Door tilt state",
			{
				// Must be a number for compatibility reasons
				...ValueMetadata.ReadOnlyUInt8,
				label: "Door tilt state",
				states: {
					[0x00]: "Window/door is not tilted",
					[0x01]: "Window/door is tilted",
				},
				ccSpecific: {
					notificationType: 0x06,
				},
			},
			{
				// This is created when the tilt state is first received.
				autoCreate: false,
			},
		),
		...V.dynamicPropertyAndKeyWithName(
			"supportedNotificationEvents",
			"supportedNotificationEvents",
			(notificationType: number) => notificationType,
			({ property, propertyKey }) =>
				property === "supportedNotificationEvents"
				&& typeof propertyKey === "number",
			undefined,
			{ internal: true, supportsEndpoints: false },
		),
		...V.dynamicPropertyWithName(
			"unknownNotificationType",
			(notificationType: number) =>
				`UNKNOWN_${num2hex(notificationType)}`,
			({ property }) =>
				typeof property === "string"
				&& property.startsWith("UNKNOWN_0x"),
			(notificationType: number) => ({
				...ValueMetadata.ReadOnlyUInt8,
				label: `Unknown notification (${num2hex(notificationType)})`,
				ccSpecific: { notificationType },
			}),
		),
		...V.dynamicPropertyAndKeyWithName(
			"unknownNotificationVariable",
			(notificationType: number, notificationName: string) =>
				notificationName,
			"unknown",
			({ property, propertyKey }) =>
				typeof property === "string" && propertyKey === "unknown",
			(notificationType: number, notificationName: string) => ({
				...ValueMetadata.ReadOnlyUInt8,
				label: `${notificationName}: Unknown value`,
				ccSpecific: { notificationType },
			}),
		),
		...V.dynamicPropertyAndKeyWithName(
			"notificationVariable",
			// oxlint-disable-next-line no-unused-vars
			(notificationName: string, variableName: string) =>
				notificationName,
			(notificationName: string, variableName: string) => variableName,
			({ property, propertyKey }) =>
				typeof property === "string" && typeof propertyKey === "string",
			// Notification metadata is so dynamic, it does not make sense to define it here
			undefined,
		),
	},
);

function shouldAutoCreateSyntheticDoorSensorValue(
	ctx: GetValueDB,
	endpoint: EndpointId,
): boolean {
	const valueDB = ctx.tryGetValueDB(endpoint.nodeId);
	if (!valueDB) return false;
	const supportedACEvents = valueDB.getValue<readonly number[]>(
		NotificationCCValues.supportedNotificationEvents(
			// Access Control
			0x06,
		).endpoint(endpoint.index),
	);
	if (!supportedACEvents) return false;
	return (
		supportedACEvents.includes(
			// Window/door is open
			0x16,
		)
		&& supportedACEvents.includes(
			// Window/door is closed
			0x17,
		)
	);
}
