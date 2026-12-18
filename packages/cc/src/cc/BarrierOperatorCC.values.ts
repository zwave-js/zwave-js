// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import {
	CommandClasses,
	ValueMetadata,
	enumValuesToMetadataStates,
} from "@zwave-js/core";
import { getEnumMemberName } from "@zwave-js/shared";

import { V } from "../lib/Values.js";
import { BarrierState, SubsystemState, SubsystemType } from "../lib/_Types.js";

export const BarrierOperatorCCValues = V.defineCCValues(
	CommandClasses["Barrier Operator"],
	{
		...V.staticProperty("supportedSubsystemTypes", undefined, {
			internal: true,
		}),

		...V.staticProperty("position", {
			...ValueMetadata.ReadOnlyUInt8,
			label: "Barrier Position",
			unit: "%",
			max: 100,
		}),

		...V.staticProperty("targetState", {
			...ValueMetadata.UInt8,
			label: "Target Barrier State",
			states: enumValuesToMetadataStates(BarrierState, [
				BarrierState.Open,
				BarrierState.Closed,
			]),
		}),

		...V.staticProperty("currentState", {
			...ValueMetadata.ReadOnlyUInt8,
			label: "Current Barrier State",
			states: enumValuesToMetadataStates(BarrierState),
		}),

		...V.dynamicPropertyAndKeyWithName(
			"signalingState",
			"signalingState",
			(subsystemType: SubsystemType) => subsystemType,
			({ property, propertyKey }) =>
				property === "signalingState"
				&& typeof propertyKey === "number",
			(subsystemType: SubsystemType) => ({
				...ValueMetadata.UInt8,
				label: `Signaling State (${getEnumMemberName(
					SubsystemType,
					subsystemType,
				)})`,
				states: enumValuesToMetadataStates(SubsystemState),
			}),
		),
	},
);
