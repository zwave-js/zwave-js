// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const SupervisionCCValues = V.defineCCValues(
	CommandClasses.Supervision,
	{
		...V.dynamicPropertyAndKeyWithName(
			"ccSupported",
			"ccSupported",
			(ccId: CommandClasses) => ccId,
			({ property, propertyKey }) =>
				property === "commandSupported"
				&& typeof propertyKey === "number",
			undefined,
			{ internal: true, supportsEndpoints: false },
		),
	},
);
