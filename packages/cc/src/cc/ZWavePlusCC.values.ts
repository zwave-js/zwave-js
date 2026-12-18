// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const ZWavePlusCCValues = V.defineCCValues(
	CommandClasses["Z-Wave Plus Info"],
	{
		...V.staticProperty("zwavePlusVersion", undefined, {
			supportsEndpoints: false,
			internal: true,
		}),
		...V.staticProperty("nodeType", undefined, {
			supportsEndpoints: false,
			internal: true,
		}),
		...V.staticProperty("roleType", undefined, {
			supportsEndpoints: false,
			internal: true,
		}),
		...V.staticProperty("userIcon", undefined, {
			internal: true,
		}),
		...V.staticProperty("installerIcon", undefined, {
			internal: true,
		}),
	},
);
