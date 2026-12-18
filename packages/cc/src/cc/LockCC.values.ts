// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const LockCCValues = V.defineCCValues(CommandClasses.Lock, {
	...V.staticProperty("locked", {
		...ValueMetadata.Boolean,
		label: "Locked",
		description: "Whether the lock is locked",
	}),
});
