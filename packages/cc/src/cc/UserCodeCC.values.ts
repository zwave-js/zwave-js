// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const UserCodeCCValues = V.defineCCValues(CommandClasses["User Code"], {
	...V.staticProperty("supportedUsers", undefined, { internal: true }),
	...V.staticProperty("supportsAdminCode", undefined, {
		internal: true,
	}),
	...V.staticProperty("supportsAdminCodeDeactivation", undefined, {
		internal: true,
	}),
	...V.staticPropertyWithName(
		"_deprecated_supportsMasterCode",
		"supportsMasterCode",
		undefined,
		{
			internal: true,
		},
	),
	...V.staticPropertyWithName(
		"_deprecated_supportsMasterCodeDeactivation",
		"supportsMasterCodeDeactivation",
		undefined,
		{
			internal: true,
		},
	),
	...V.staticProperty("supportsUserCodeChecksum", undefined, {
		internal: true,
	}),
	...V.staticProperty("supportsMultipleUserCodeReport", undefined, {
		internal: true,
	}),
	...V.staticProperty("supportsMultipleUserCodeSet", undefined, {
		internal: true,
	}),
	...V.staticProperty("supportedUserIDStatuses", undefined, {
		internal: true,
	}),
	...V.staticProperty("supportedKeypadModes", undefined, {
		internal: true,
	}),
	...V.staticProperty("supportedASCIIChars", undefined, {
		internal: true,
	}),
	...V.staticProperty("userCodeChecksum", undefined, { internal: true }),
	...V.staticProperty(
		"keypadMode",
		{
			...ValueMetadata.ReadOnlyNumber,
			label: "Keypad Mode",
		},
		{ minVersion: 2 },
	),
	...V.staticProperty(
		"adminCode",
		{
			...ValueMetadata.String,
			label: "Admin Code",
			minLength: 4,
			maxLength: 10,
		},
		{
			minVersion: 2,
			secret: true,
		},
	),
	...V.staticPropertyWithName(
		"_deprecated_masterCode",
		"masterCode",
		undefined,
		{
			internal: true,
			autoCreate: false,
		},
	),
	...V.dynamicPropertyAndKeyWithName(
		"userIdStatus",
		"userIdStatus",
		(userId: number) => userId,
		({ property, propertyKey }) =>
			property === "userIdStatus" && typeof propertyKey === "number",
		(userId: number) => ({
			...ValueMetadata.Number,
			label: `User ID status (${userId})`,
		}),
	),
	...V.dynamicPropertyAndKeyWithName(
		"userCode",
		"userCode",
		(userId: number) => userId,
		({ property, propertyKey }) =>
			property === "userCode" && typeof propertyKey === "number",
		// The user code metadata is dynamically created
		undefined,
		{ secret: true },
	),
});
