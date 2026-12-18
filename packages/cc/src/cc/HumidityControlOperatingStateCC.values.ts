// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import {
	CommandClasses,
	ValueMetadata,
	enumValuesToMetadataStates,
} from "@zwave-js/core";

import { V } from "../lib/Values.js";
import { HumidityControlOperatingState } from "../lib/_Types.js";

export const HumidityControlOperatingStateCCValues = V.defineCCValues(
	CommandClasses["Humidity Control Operating State"],
	{
		...V.staticProperty("state", {
			...ValueMetadata.ReadOnlyUInt8,
			states: enumValuesToMetadataStates(HumidityControlOperatingState),
			label: "Humidity control operating state",
		}),
	},
);
