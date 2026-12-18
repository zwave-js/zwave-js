// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import {
	CommandClasses,
	ValueMetadata,
	enumValuesToMetadataStates,
} from "@zwave-js/core";

import { V } from "../lib/Values.js";
import { ThermostatOperatingState } from "../lib/_Types.js";

export const ThermostatOperatingStateCCValues = V.defineCCValues(
	CommandClasses["Thermostat Operating State"],
	{
		...V.staticPropertyWithName("operatingState", "state", {
			...ValueMetadata.ReadOnlyUInt8,
			label: "Operating state",
			states: enumValuesToMetadataStates(ThermostatOperatingState),
		}),
	},
);
