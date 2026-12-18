// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const MultiChannelAssociationCCValues = V.defineCCValues(
	CommandClasses["Multi Channel Association"],
	{
		...V.staticProperty("groupCount", undefined, { internal: true }),
		...V.dynamicPropertyAndKeyWithName(
			"maxNodes",
			"maxNodes",
			(groupId: number) => groupId,
			({ property, propertyKey }) =>
				property === "maxNodes" && typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
		...V.dynamicPropertyAndKeyWithName(
			"nodeIds",
			"nodeIds",
			(groupId: number) => groupId,
			({ property, propertyKey }) =>
				property === "nodeIds" && typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
		...V.dynamicPropertyAndKeyWithName(
			"endpoints",
			"endpoints",
			(groupId: number) => groupId,
			({ property, propertyKey }) =>
				property === "endpoints" && typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
	},
);
