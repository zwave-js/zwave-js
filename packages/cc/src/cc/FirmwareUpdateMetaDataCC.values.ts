// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const FirmwareUpdateMetaDataCCValues = V.defineCCValues(
	CommandClasses["Firmware Update Meta Data"],
	{
		...V.staticProperty("supportsActivation", undefined, {
			internal: true,
		}),
		...V.staticProperty("firmwareUpgradable", undefined, {
			internal: true,
		}),
		...V.staticProperty("additionalFirmwareIDs", undefined, {
			internal: true,
		}),
		...V.staticProperty("continuesToFunction", undefined, {
			internal: true,
		}),
		...V.staticProperty("supportsResuming", undefined, {
			internal: true,
		}),
		...V.staticProperty("supportsNonSecureTransfer", undefined, {
			internal: true,
		}),
	},
);
