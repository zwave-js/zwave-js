// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";
import { getEnumMemberName } from "@zwave-js/shared";

import { V } from "../lib/Values.js";
import { EnergyProductionParameter } from "../lib/_Types.js";

export const EnergyProductionCCValues = V.defineCCValues(
	CommandClasses["Energy Production"],
	{
		...V.dynamicPropertyAndKeyWithName(
			"value",
			"value",
			(parameter: EnergyProductionParameter) => parameter,
			({ property, propertyKey }) =>
				property === "value" && typeof propertyKey === "number",
			(parameter: EnergyProductionParameter) => ({
				...ValueMetadata.ReadOnlyNumber,
				label: getEnumMemberName(EnergyProductionParameter, parameter),
				// unit and ccSpecific are set dynamically
			}),
		),
	},
);
