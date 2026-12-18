// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";
import { getEnumMemberName } from "@zwave-js/shared";

import { V } from "../lib/Values.js";
import { BinarySensorType } from "../lib/_Types.js";

export const BinarySensorCCValues = V.defineCCValues(
	CommandClasses["Binary Sensor"],
	{
		...V.staticProperty("supportedSensorTypes", undefined, {
			internal: true,
		}),

		...V.dynamicPropertyWithName(
			"state",
			/* property */ (sensorType: BinarySensorType) =>
				getEnumMemberName(BinarySensorType, sensorType),
			({ property }) =>
				typeof property === "string" && property in BinarySensorType,
			/* meta */ (sensorType: BinarySensorType) => ({
				...ValueMetadata.ReadOnlyBoolean,
				label: `Sensor state (${getEnumMemberName(
					BinarySensorType,
					sensorType,
				)})`,
				ccSpecific: { sensorType },
			}),
		),
	},
);
