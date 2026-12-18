// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const IndicatorCCValues = V.defineCCValues(CommandClasses.Indicator, {
	...V.staticProperty("supportedIndicatorIds", undefined, {
		internal: true,
	}),
	...V.staticPropertyWithName("valueV1", "value", {
		...ValueMetadata.UInt8,
		label: "Indicator value",
		ccSpecific: {
			indicatorId: 0,
		},
	}),
	...V.staticProperty(
		"identify",
		{
			...ValueMetadata.WriteOnlyBoolean,
			label: "Identify",
			states: {
				true: "Identify",
			},
		},
		{ minVersion: 3 },
	),
	...V.dynamicPropertyAndKeyWithName(
		"supportedPropertyIDs",
		"supportedPropertyIDs",
		(indicatorId: number) => indicatorId,
		({ property, propertyKey }) =>
			property === "supportedPropertyIDs"
			&& typeof propertyKey === "number",
		undefined,
		{ internal: true },
	),
	...V.dynamicPropertyAndKeyWithName(
		"valueV2",
		// oxlint-disable-next-line no-unused-vars
		(indicatorId: number, propertyId: number) => indicatorId,
		(indicatorId: number, propertyId: number) => propertyId,
		({ property, propertyKey }) =>
			typeof property === "number" && typeof propertyKey === "number",
		// The metadata is highly dependent on the indicator and property
		// so this is just a baseline
		(indicatorId: number, propertyId: number) => ({
			...ValueMetadata.Any,
			ccSpecific: {
				indicatorId,
				propertyId,
			},
		}),
		{ minVersion: 2 },
	),
	...V.dynamicPropertyAndKeyWithName(
		"timeout",
		(indicatorId: number) => indicatorId,
		// oxlint-disable-next-line no-unused-vars
		(indicatorId: number) => "timeout",
		({ property, propertyKey }) =>
			typeof property === "number" && propertyKey === "timeout",
		(indicatorId: number) => ({
			...ValueMetadata.String,
			label: "Timeout",
			ccSpecific: {
				indicatorId,
			},
		}),
		{ minVersion: 3 },
	),
	...V.dynamicPropertyWithName(
		"indicatorDescription",
		(indicatorId: number) => indicatorId,
		({ property }) => typeof property === "number",
		undefined,
		{ internal: true, minVersion: 4 },
	),
});
