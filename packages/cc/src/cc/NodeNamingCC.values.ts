// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const NodeNamingAndLocationCCValues = V.defineCCValues(
	CommandClasses["Node Naming and Location"],
	{
		...V.staticProperty(
			"name",
			{
				...ValueMetadata.String,
				label: "Node name",
			},
			{ supportsEndpoints: false },
		),
		...V.staticProperty(
			"location",
			{
				...ValueMetadata.String,
				label: "Node location",
			},
			{ supportsEndpoints: false },
		),
	},
);
