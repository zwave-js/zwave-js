// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import {
	CommandClasses,
	ValueMetadata,
	enumValuesToMetadataStates,
} from "@zwave-js/core";

import { V } from "../lib/Values.js";
import { ThermostatFanState } from "../lib/_Types.js";

export const ThermostatFanStateCCValues = V.defineCCValues(
	CommandClasses["Thermostat Fan State"],
	{
		...V.staticPropertyWithName("fanState", "state", {
			...ValueMetadata.ReadOnlyUInt8,
			states: enumValuesToMetadataStates(ThermostatFanState),
			label: "Thermostat fan state",
		}),
	},
);
