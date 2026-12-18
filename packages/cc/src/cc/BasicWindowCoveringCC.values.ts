// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const BasicWindowCoveringCCValues = V.defineCCValues(
	CommandClasses["Basic Window Covering"],
	{
		...V.staticProperty("levelChangeUp", {
			...ValueMetadata.WriteOnlyBoolean,
			label: "Open",
			states: {
				true: "Start",
				false: "Stop",
			},
		}),
		...V.staticProperty("levelChangeDown", {
			...ValueMetadata.WriteOnlyBoolean,
			label: "Close",
			states: {
				true: "Start",
				false: "Stop",
			},
		}),
	},
);
