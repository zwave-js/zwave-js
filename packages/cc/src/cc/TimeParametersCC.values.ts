// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const TimeParametersCCValues = V.defineCCValues(
	CommandClasses["Time Parameters"],
	{
		...V.staticProperty("dateAndTime", {
			...ValueMetadata.Any,
			label: "Date and Time",
		}),
	},
);
