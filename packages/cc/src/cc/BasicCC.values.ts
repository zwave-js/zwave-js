// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const BasicCCValues = V.defineCCValues(CommandClasses.Basic, {
	...V.staticProperty("currentValue", {
		...ValueMetadata.ReadOnlyLevel,
		label: "Current value",
	}),
	...V.staticProperty("targetValue", {
		...ValueMetadata.UInt8,
		label: "Target value",
	}),
	...V.staticProperty(
		"duration",
		{
			...ValueMetadata.ReadOnlyDuration,
			label: "Remaining duration",
		},
		{
			minVersion: 2,
		},
	),

	...V.staticProperty("restorePrevious", {
		...ValueMetadata.WriteOnlyBoolean,
		label: "Restore previous value",
		states: {
			true: "Restore",
		},
	}),

	...V.staticPropertyWithName(
		"compatEvent",
		"event",
		{
			...ValueMetadata.ReadOnlyUInt8,
			label: "Event value",
		},
		{
			stateful: false,
			autoCreate: false,
		},
	),
});
