// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";
import { getEnumMemberName } from "@zwave-js/shared";

import {
	windowCoveringParameterToLevelChangeLabel,
	windowCoveringParameterToMetadataStates,
} from "../lib/CCValueUtils.js";
import { V } from "../lib/Values.js";
import { WindowCoveringParameter } from "../lib/_Types.js";

export const WindowCoveringCCValues = V.defineCCValues(
	CommandClasses["Window Covering"],
	{
		...V.staticProperty(
			"supportedParameters",
			undefined, // meta
			{ internal: true }, // value options
		),
		...V.dynamicPropertyAndKeyWithName(
			"currentValue",
			"currentValue",
			(parameter: WindowCoveringParameter) => parameter,
			({ property, propertyKey }) =>
				property === "currentValue" && typeof propertyKey === "number",
			(parameter: WindowCoveringParameter) => {
				return {
					...ValueMetadata.ReadOnlyLevel,
					label: `Current value - ${getEnumMemberName(
						WindowCoveringParameter,
						parameter,
					)}`,
					states: windowCoveringParameterToMetadataStates(parameter),
					ccSpecific: { parameter },
				} as const;
			},
		),
		...V.dynamicPropertyAndKeyWithName(
			"targetValue",
			"targetValue",
			(parameter: WindowCoveringParameter) => parameter,
			({ property, propertyKey }) =>
				property === "targetValue" && typeof propertyKey === "number",
			(parameter: WindowCoveringParameter) => {
				// Only odd-numbered parameters have position support and are writable
				const writeable = parameter % 2 === 1;
				return {
					...ValueMetadata.Level,
					label: `Target value - ${getEnumMemberName(
						WindowCoveringParameter,
						parameter,
					)}`,
					// Only odd-numbered parameters have position support and are writable
					writeable: parameter % 2 === 1,
					states: windowCoveringParameterToMetadataStates(parameter),
					allowManualEntry: writeable,
					ccSpecific: { parameter },
					valueChangeOptions: ["transitionDuration"],
				} as const;
			},
		),
		...V.dynamicPropertyAndKeyWithName(
			"duration",
			"duration",
			(parameter: WindowCoveringParameter) => parameter,
			({ property, propertyKey }) =>
				property === "duration" && typeof propertyKey === "number",
			(parameter: WindowCoveringParameter) => ({
				...ValueMetadata.ReadOnlyDuration,
				label: `Remaining duration - ${getEnumMemberName(
					WindowCoveringParameter,
					parameter,
				)}`,
				ccSpecific: {
					parameter,
				},
			}),
		),
		...V.dynamicPropertyAndKeyWithName(
			"levelChangeUp",
			// The direction refers to the change in level, not the physical location
			"levelChangeUp",
			(parameter: WindowCoveringParameter) => parameter,
			({ property, propertyKey }) =>
				property === "levelChangeUp" && typeof propertyKey === "number",
			(parameter: WindowCoveringParameter) => {
				return {
					...ValueMetadata.WriteOnlyBoolean,
					label: `${windowCoveringParameterToLevelChangeLabel(
						parameter,
						"up",
					)} - ${getEnumMemberName(
						WindowCoveringParameter,
						parameter,
					)}`,
					valueChangeOptions: ["transitionDuration"],
					states: {
						true: "Start",
						false: "Stop",
					},
					ccSpecific: { parameter },
				} as const;
			},
		),
		...V.dynamicPropertyAndKeyWithName(
			"levelChangeDown",
			// The direction refers to the change in level, not the physical location
			"levelChangeDown",
			(parameter: WindowCoveringParameter) => parameter,
			({ property, propertyKey }) =>
				property === "levelChangeDown"
				&& typeof propertyKey === "number",
			(parameter: WindowCoveringParameter) => {
				return {
					...ValueMetadata.WriteOnlyBoolean,
					label: `${windowCoveringParameterToLevelChangeLabel(
						parameter,
						"down",
					)} - ${getEnumMemberName(
						WindowCoveringParameter,
						parameter,
					)}`,
					valueChangeOptions: ["transitionDuration"],
					states: {
						true: "Start",
						false: "Stop",
					},
					ccSpecific: { parameter },
				} as const;
			},
		),
	},
);
