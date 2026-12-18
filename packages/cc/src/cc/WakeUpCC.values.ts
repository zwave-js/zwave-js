// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const WakeUpCCValues = V.defineCCValues(CommandClasses["Wake Up"], {
	...V.staticProperty(
		"controllerNodeId",
		{
			...ValueMetadata.ReadOnly,
			label: "Node ID of the controller",
		},
		{
			supportsEndpoints: false,
		},
	),
	...V.staticProperty(
		"wakeUpInterval",
		{
			...ValueMetadata.UInt24,
			label: "Wake Up interval",
		},
		{
			supportsEndpoints: false,
		},
	),
	...V.staticProperty("wakeUpOnDemandSupported", undefined, {
		internal: true,
		supportsEndpoints: false,
		minVersion: 3,
	}),
});
