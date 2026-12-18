// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const SceneControllerConfigurationCCValues = V.defineCCValues(
	CommandClasses["Scene Controller Configuration"],
	{
		...V.dynamicPropertyAndKeyWithName(
			"sceneId",
			"sceneId",
			(groupId: number) => groupId,
			({ property, propertyKey }) =>
				property === "sceneId" && typeof propertyKey === "number",
			(groupId: number) => ({
				...ValueMetadata.UInt8,
				label: `Associated Scene ID (${groupId})`,
				valueChangeOptions: ["transitionDuration"],
			}),
		),
		...V.dynamicPropertyAndKeyWithName(
			"dimmingDuration",
			"dimmingDuration",
			(groupId: number) => groupId,
			({ property, propertyKey }) =>
				property === "dimmingDuration"
				&& typeof propertyKey === "number",
			(groupId: number) => ({
				...ValueMetadata.Duration,
				label: `Dimming duration (${groupId})`,
			}),
		),
	},
);
