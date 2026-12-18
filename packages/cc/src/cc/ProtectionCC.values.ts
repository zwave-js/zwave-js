// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import {
	CommandClasses,
	MAX_NODES,
	ValueMetadata,
	enumValuesToMetadataStates,
} from "@zwave-js/core";

import { V } from "../lib/Values.js";
import { LocalProtectionState, RFProtectionState } from "../lib/_Types.js";

export const ProtectionCCValues = V.defineCCValues(CommandClasses.Protection, {
	...V.staticProperty(
		"exclusiveControlNodeId",
		{
			...ValueMetadata.UInt8,
			min: 1,
			max: MAX_NODES,
			label: "Node ID with exclusive control",
		},
		{ minVersion: 2 },
	),
	...V.staticPropertyWithName("localProtectionState", "local", {
		...ValueMetadata.Number,
		label: "Local protection state",
		states: enumValuesToMetadataStates(LocalProtectionState),
	}),
	...V.staticPropertyWithName(
		"rfProtectionState",
		"rf",
		{
			...ValueMetadata.Number,
			label: "RF protection state",
			states: enumValuesToMetadataStates(RFProtectionState),
		},
		{ minVersion: 2 },
	),
	...V.staticProperty(
		"timeout",
		{
			...ValueMetadata.Timeout,
			label: "RF protection timeout",
		},
		{ minVersion: 2 },
	),
	...V.staticProperty("supportsExclusiveControl", undefined, {
		internal: true,
	}),
	...V.staticProperty("supportsTimeout", undefined, {
		internal: true,
	}),
	...V.staticProperty("supportedLocalStates", undefined, {
		internal: true,
	}),
	...V.staticProperty("supportedRFStates", undefined, {
		internal: true,
	}),
});
