// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const DoorLockLoggingCCValues = V.defineCCValues(
	CommandClasses["Door Lock Logging"],
	{
		...V.staticProperty("recordsCount", undefined, { internal: true }),
	},
);
