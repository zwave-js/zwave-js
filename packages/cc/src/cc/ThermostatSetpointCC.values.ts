// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";
import { getEnumMemberName } from "@zwave-js/shared";

import { V } from "../lib/Values.js";
import { ThermostatSetpointType } from "../lib/_Types.js";

export const ThermostatSetpointCCValues = V.defineCCValues(
	CommandClasses["Thermostat Setpoint"],
	{
		...V.staticProperty("supportedSetpointTypes", undefined, {
			internal: true,
		}),
		...V.dynamicPropertyAndKeyWithName(
			"setpoint",
			"setpoint",
			(setpointType: ThermostatSetpointType) => setpointType,
			({ property, propertyKey }) =>
				property === "setpoint" && typeof propertyKey === "number",
			(setpointType: ThermostatSetpointType) => ({
				...ValueMetadata.Number,
				label: `Setpoint (${getEnumMemberName(
					ThermostatSetpointType,
					setpointType,
				)})`,
				ccSpecific: { setpointType },
			}),
		),
		...V.dynamicPropertyAndKeyWithName(
			"setpointScale",
			"setpointScale",
			(setpointType: ThermostatSetpointType) => setpointType,
			({ property, propertyKey }) =>
				property === "setpointScale" && typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
	},
);
