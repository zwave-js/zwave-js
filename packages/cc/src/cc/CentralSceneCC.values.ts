// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const CentralSceneCCValues = V.defineCCValues(
	CommandClasses["Central Scene"],
	{
		...V.staticProperty("sceneCount", undefined, {
			internal: true,
		}),
		...V.staticProperty("supportsSlowRefresh", undefined, {
			internal: true,
		}),
		...V.staticProperty("supportedKeyAttributes", undefined, {
			internal: true,
		}),
		...V.staticProperty("slowRefresh", {
			...ValueMetadata.Boolean,
			label: "Send held down notifications at a slow rate",
			description:
				"When this is true, KeyHeldDown notifications are sent every 55s. When this is false, the notifications are sent every 200ms.",
		}),
		...V.dynamicPropertyAndKeyWithName(
			"scene",
			"scene",
			(sceneNumber: number) => sceneNumber.toString().padStart(3, "0"),
			({ property, propertyKey }) =>
				property === "scene"
				&& typeof propertyKey === "string"
				&& /^\d{3}$/.test(propertyKey),
			(sceneNumber: number) => ({
				...ValueMetadata.ReadOnlyUInt8,
				label: `Scene ${sceneNumber.toString().padStart(3, "0")}`,
			}),
			{ stateful: false },
		),
	},
);
