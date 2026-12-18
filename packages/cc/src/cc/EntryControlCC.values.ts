// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const EntryControlCCValues = V.defineCCValues(
	CommandClasses["Entry Control"],
	{
		...V.staticProperty("keyCacheSize", {
			...ValueMetadata.UInt8,
			label: "Key cache size",
			description:
				"Number of character that must be stored before sending",
			min: 1,
			max: 32,
		}),
		...V.staticProperty("keyCacheTimeout", {
			...ValueMetadata.UInt8,
			label: "Key cache timeout",
			unit: "seconds",
			description:
				"How long the key cache must wait for additional characters",
			min: 1,
			max: 10,
		}),
		...V.staticProperty("supportedDataTypes", undefined, {
			internal: true,
		}),
		...V.staticProperty("supportedEventTypes", undefined, {
			internal: true,
		}),
		...V.staticProperty("supportedKeys", undefined, {
			internal: true,
		}),
	},
);
