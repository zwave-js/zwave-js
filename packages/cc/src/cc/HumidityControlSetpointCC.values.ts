// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";
import { getEnumMemberName } from "@zwave-js/shared";

import { V } from "../lib/Values.js";
import { HumidityControlSetpointType } from "../lib/_Types.js";

export const HumidityControlSetpointCCValues = V.defineCCValues(
	CommandClasses["Humidity Control Setpoint"],
	{
		...V.staticProperty("supportedSetpointTypes", undefined, {
			internal: true,
		}),
		...V.dynamicPropertyAndKeyWithName(
			"setpoint",
			"setpoint",
			(setpointType: number) => setpointType,
			({ property, propertyKey }) =>
				property === "setpoint" && typeof propertyKey === "number",
			(setpointType: number) => ({
				// This is the base metadata that will be extended on the fly
				...ValueMetadata.Number,
				label: `Setpoint (${getEnumMemberName(
					HumidityControlSetpointType,
					setpointType,
				)})`,
				ccSpecific: { setpointType },
			}),
		),
		...V.dynamicPropertyAndKeyWithName(
			"setpointScale",
			"setpointScale",
			(setpointType: number) => setpointType,
			({ property, propertyKey }) =>
				property === "setpointScale" && typeof propertyKey === "number",
			(setpointType: number) => ({
				...ValueMetadata.ReadOnlyUInt8,
				label: `Setpoint scale (${getEnumMemberName(
					HumidityControlSetpointType,
					setpointType,
				)})`,
			}),
		),
	},
);
