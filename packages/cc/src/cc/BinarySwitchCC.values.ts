// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const BinarySwitchCCValues = V.defineCCValues(
	CommandClasses["Binary Switch"],
	{
		...V.staticProperty("currentValue", {
			...ValueMetadata.ReadOnlyBoolean,
			label: "Current value",
		}),
		...V.staticProperty("targetValue", {
			...ValueMetadata.Boolean,
			label: "Target value",
			valueChangeOptions: ["transitionDuration"],
		}),
		...V.staticProperty(
			"duration",
			{
				...ValueMetadata.ReadOnlyDuration,
				label: "Remaining duration",
			},
			{ minVersion: 2 },
		),
	},
);
