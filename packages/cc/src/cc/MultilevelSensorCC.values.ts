// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const MultilevelSensorCCValues = V.defineCCValues(
	CommandClasses["Multilevel Sensor"],
	{
		...V.staticProperty("supportedSensorTypes", undefined, {
			internal: true,
		}),
		...V.dynamicPropertyAndKeyWithName(
			"supportedScales",
			"supportedScales",
			(sensorType: number) => sensorType,
			({ property, propertyKey }) =>
				property === "supportedScales"
				&& typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
		...V.dynamicPropertyWithName(
			"value",
			// This should have been the sensor type, but it is too late to change now
			// Maybe we can migrate this without breaking in the future
			(sensorTypeName: string) => sensorTypeName,
			({ property, propertyKey }) =>
				typeof property === "string"
				&& property !== "supportedSensorTypes"
				&& property !== "supportedScales"
				&& propertyKey == undefined,
			(sensorTypeName: string) => ({
				// Just the base metadata, to be extended using a config manager
				...ValueMetadata.ReadOnlyNumber,
				label: sensorTypeName,
			}),
		),
	},
);
