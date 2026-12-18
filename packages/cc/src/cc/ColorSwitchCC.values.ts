// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";
import { getEnumMemberName } from "@zwave-js/shared";

import { V } from "../lib/Values.js";
import { ColorComponent } from "../lib/_Types.js";

export const ColorSwitchCCValues = V.defineCCValues(
	CommandClasses["Color Switch"],
	{
		...V.staticProperty("supportedColorComponents", undefined, {
			internal: true,
		}),
		...V.staticProperty("supportsHexColor", undefined, {
			internal: true,
		}),
		...V.staticPropertyWithName("currentColor", "currentColor", {
			...ValueMetadata.ReadOnly,
			label: `Current color`,
		}),
		...V.staticPropertyWithName("targetColor", "targetColor", {
			...ValueMetadata.Any,
			label: `Target color`,
			valueChangeOptions: ["transitionDuration"],
		}),
		...V.staticProperty("duration", {
			...ValueMetadata.ReadOnlyDuration,
			label: "Remaining duration",
		}),
		...V.staticProperty("hexColor", {
			...ValueMetadata.Color,
			minLength: 6,
			maxLength: 7, // to allow #rrggbb
			label: `RGB Color`,
			valueChangeOptions: ["transitionDuration"],
		}),
		...V.dynamicPropertyAndKeyWithName(
			"currentColorChannel",
			"currentColor",
			(component: ColorComponent) => component,
			({ property, propertyKey }) =>
				property === "currentColor" && typeof propertyKey === "number",
			(component: ColorComponent) => {
				const colorName = getEnumMemberName(ColorComponent, component);
				return {
					...ValueMetadata.ReadOnlyUInt8,
					label: `Current value (${colorName})`,
					description: `The current value of the ${colorName} channel.`,
				} as const;
			},
		),
		...V.dynamicPropertyAndKeyWithName(
			"targetColorChannel",
			"targetColor",
			(component: ColorComponent) => component,
			({ property, propertyKey }) =>
				property === "targetColor" && typeof propertyKey === "number",
			(component: ColorComponent) => {
				const colorName = getEnumMemberName(ColorComponent, component);
				return {
					...ValueMetadata.UInt8,
					label: `Target value (${colorName})`,
					description: `The target value of the ${colorName} channel.`,
					valueChangeOptions: ["transitionDuration"],
				} as const;
			},
		),
	},
);
