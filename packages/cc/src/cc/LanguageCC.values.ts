// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const LanguageCCValues = V.defineCCValues(CommandClasses.Language, {
	...V.staticProperty("language", {
		...ValueMetadata.ReadOnlyString,
		label: "Language code",
	}),
	...V.staticProperty("country", {
		...ValueMetadata.ReadOnlyString,
		label: "Country code",
	}),
});
