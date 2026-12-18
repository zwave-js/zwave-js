// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import {
	CommandClasses,
	ValueMetadata,
	enumValuesToMetadataStates,
} from "@zwave-js/core";

import { V } from "../lib/Values.js";
import { HumidityControlMode } from "../lib/_Types.js";

export const HumidityControlModeCCValues = V.defineCCValues(
	CommandClasses["Humidity Control Mode"],
	{
		...V.staticProperty("mode", {
			...ValueMetadata.UInt8,
			states: enumValuesToMetadataStates(HumidityControlMode),
			label: "Humidity control mode",
		}),
		...V.staticProperty("supportedModes", undefined, { internal: true }),
	},
);
