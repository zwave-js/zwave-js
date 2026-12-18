// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const MultiChannelCCValues = V.defineCCValues(
	CommandClasses["Multi Channel"],
	{
		...V.staticProperty("endpointIndizes", undefined, {
			internal: true,
			supportsEndpoints: false,
		}),
		...V.staticPropertyWithName(
			"individualEndpointCount",
			"individualCount",
			undefined,
			{
				internal: true,
				supportsEndpoints: false,
			},
		),
		...V.staticPropertyWithName(
			"aggregatedEndpointCount",
			"aggregatedCount",
			undefined,
			{
				internal: true,
				supportsEndpoints: false,
			},
		),
		...V.staticPropertyWithName(
			"endpointCountIsDynamic",
			"countIsDynamic",
			undefined,
			{
				internal: true,
				supportsEndpoints: false,
			},
		),
		...V.staticPropertyWithName(
			"endpointsHaveIdenticalCapabilities",
			"identicalCapabilities",
			undefined,
			{
				internal: true,
				supportsEndpoints: false,
			},
		),
		...V.staticPropertyWithName(
			"endpointCCs",
			"commandClasses",
			undefined,
			{ internal: true },
		),
		...V.staticPropertyWithName(
			"endpointDeviceClass",
			"deviceClass",
			undefined,
			{ internal: true },
		),
		...V.dynamicPropertyAndKeyWithName(
			"aggregatedEndpointMembers",
			"members",
			(endpointIndex: number) => endpointIndex,
			({ property, propertyKey }) =>
				property === "members" && typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
	},
);
