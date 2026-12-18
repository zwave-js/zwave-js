// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import {
	CommandClasses,
	ValueMetadata,
	enumValuesToMetadataStates,
} from "@zwave-js/core";

import { V } from "../lib/Values.js";
import { ThermostatFanMode } from "../lib/_Types.js";

export const ThermostatFanModeCCValues = V.defineCCValues(
	CommandClasses["Thermostat Fan Mode"],
	{
		...V.staticPropertyWithName(
			"turnedOff",
			"off",
			{
				...ValueMetadata.Boolean,
				label: "Thermostat fan turned off",
			},
			{ minVersion: 3 },
		),
		...V.staticPropertyWithName("fanMode", "mode", {
			...ValueMetadata.UInt8,
			states: enumValuesToMetadataStates(ThermostatFanMode),
			label: "Thermostat fan mode",
		}),
		...V.staticPropertyWithName(
			"supportedFanModes",
			"supportedModes",
			undefined,
			{ internal: true },
		),
	},
);
