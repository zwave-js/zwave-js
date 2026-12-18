// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const SceneActivationCCValues = V.defineCCValues(
	CommandClasses["Scene Activation"],
	{
		...V.staticProperty(
			"sceneId",
			{
				...ValueMetadata.UInt8,
				min: 1,
				label: "Scene ID",
				valueChangeOptions: ["transitionDuration"],
			},
			{ stateful: false },
		),
		...V.staticProperty("dimmingDuration", {
			...ValueMetadata.Duration,
			label: "Dimming duration",
		}),
	},
);
