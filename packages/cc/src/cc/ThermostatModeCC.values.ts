// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import {
	CommandClasses,
	ValueMetadata,
	enumValuesToMetadataStates,
} from "@zwave-js/core";

import { V } from "../lib/Values.js";
import { ThermostatMode } from "../lib/_Types.js";

export const ThermostatModeCCValues = V.defineCCValues(
	CommandClasses["Thermostat Mode"],
	{
		...V.staticPropertyWithName("thermostatMode", "mode", {
			...ValueMetadata.UInt8,
			states: enumValuesToMetadataStates(ThermostatMode),
			label: "Thermostat mode",
		}),
		...V.staticProperty(
			"manufacturerData",
			{
				...ValueMetadata.ReadOnlyBuffer,
				label: "Manufacturer data",
			},
			{ minVersion: 3 },
		),
		...V.staticProperty("supportedModes", undefined, { internal: true }),
	},
);
