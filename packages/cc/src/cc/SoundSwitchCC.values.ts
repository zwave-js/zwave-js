// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const SoundSwitchCCValues = V.defineCCValues(
	CommandClasses["Sound Switch"],
	{
		...V.staticProperty("volume", {
			...ValueMetadata.UInt8,
			min: 0,
			max: 100,
			unit: "%",
			label: "Volume",
			allowManualEntry: true,
			states: {
				0: "default",
			},
		}),
		...V.staticProperty("toneId", {
			...ValueMetadata.UInt8,
			label: "Play Tone",
			valueChangeOptions: ["volume"],
		}),
		...V.staticProperty("defaultVolume", {
			...ValueMetadata.Number,
			min: 0,
			max: 100,
			unit: "%",
			label: "Default volume",
		}),
		...V.staticProperty("defaultToneId", {
			...ValueMetadata.Number,
			min: 1,
			max: 254,
			label: "Default tone ID",
		}),
	},
);
