// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const SceneActuatorConfigurationCCValues = V.defineCCValues(
	CommandClasses["Scene Actuator Configuration"],
	{
		...V.dynamicPropertyAndKeyWithName(
			"level",
			"level",
			(sceneId: number) => sceneId,
			({ property, propertyKey }) =>
				property === "level" && typeof propertyKey === "number",
			(sceneId: number) => ({
				...ValueMetadata.UInt8,
				label: `Level (${sceneId})`,
				valueChangeOptions: ["transitionDuration"],
			}),
		),
		...V.dynamicPropertyAndKeyWithName(
			"dimmingDuration",
			"dimmingDuration",
			(sceneId: number) => sceneId,
			({ property, propertyKey }) =>
				property === "dimmingDuration"
				&& typeof propertyKey === "number",
			(sceneId: number) => ({
				...ValueMetadata.Duration,
				label: `Dimming duration (${sceneId})`,
			}),
		),
	},
);
