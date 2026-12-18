// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import {
	CommandClasses,
	ValueMetadata,
	enumValuesToMetadataStates,
} from "@zwave-js/core";
import { getEnumMemberName } from "@zwave-js/shared";

import { V } from "../lib/Values.js";
import { ScheduleOverrideType, Weekday } from "../lib/_Types.js";

export const ClimateControlScheduleCCValues = V.defineCCValues(
	CommandClasses["Climate Control Schedule"],
	{
		...V.staticProperty("overrideType", {
			...ValueMetadata.Number,
			label: "Override type",
			states: enumValuesToMetadataStates(ScheduleOverrideType),
		}),
		...V.staticProperty("overrideState", {
			...ValueMetadata.Number,
			label: "Override state",
			min: -12.8,
		}),
		...V.dynamicPropertyAndKeyWithName(
			"schedule",
			"schedule",
			(weekday: Weekday) => weekday,
			({ property, propertyKey }) =>
				property === "switchPoints"
				&& typeof propertyKey === "number"
				&& propertyKey >= Weekday.Monday
				&& propertyKey <= Weekday.Sunday,
			(weekday: Weekday) => ({
				...ValueMetadata.Any,
				label: `Schedule (${getEnumMemberName(Weekday, weekday)})`,
			}),
		),
	},
);
