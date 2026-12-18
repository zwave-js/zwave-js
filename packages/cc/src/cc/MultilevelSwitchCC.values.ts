// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";
import { getEnumMemberName } from "@zwave-js/shared";

import {
	multilevelSwitchTypeProperties,
	multilevelSwitchTypeToActions,
} from "../lib/CCValueUtils.js";
import { V } from "../lib/Values.js";
import { SwitchType } from "../lib/_Types.js";

export const MultilevelSwitchCCValues = V.defineCCValues(
	CommandClasses["Multilevel Switch"],
	{
		...V.staticProperty("currentValue", {
			...ValueMetadata.ReadOnlyLevel,
			label: "Current value",
		}),
		...V.staticProperty("targetValue", {
			...ValueMetadata.Level,
			label: "Target value",
			valueChangeOptions: ["transitionDuration"],
		}),
		...V.staticProperty("duration", {
			...ValueMetadata.ReadOnlyDuration,
			label: "Remaining duration",
		}),
		...V.staticProperty("restorePrevious", {
			...ValueMetadata.WriteOnlyBoolean,
			label: "Restore previous value",
			states: {
				true: "Restore",
			},
		}),
		...V.staticPropertyWithName(
			"compatEvent",
			"event",
			{
				...ValueMetadata.ReadOnlyUInt8,
				label: "Event value",
			},
			{
				stateful: false,
				autoCreate: (applHost, endpoint) =>
					!!applHost.getDeviceConfig?.(endpoint.nodeId)?.compat
						?.treatMultilevelSwitchSetAsEvent,
			},
		),
		...V.staticProperty("switchType", undefined, { internal: true }),
		...V.staticProperty("superviseStartStopLevelChange", undefined, {
			internal: true,
			supportsEndpoints: false,
		}),
		...V.dynamicPropertyWithName(
			"levelChangeUp",
			// This is called "up" here, but the actual property name will depend on
			// the given switch type
			(switchType: SwitchType) => {
				const switchTypeName = getEnumMemberName(
					SwitchType,
					switchType,
				);
				const [, up] = multilevelSwitchTypeToActions(switchTypeName);
				return up;
			},
			({ property }) =>
				typeof property === "string"
				&& multilevelSwitchTypeProperties.indexOf(property) % 2 === 1,
			(switchType: SwitchType) => {
				const switchTypeName = getEnumMemberName(
					SwitchType,
					switchType,
				);
				const [, up] = multilevelSwitchTypeToActions(switchTypeName);
				return {
					...ValueMetadata.WriteOnlyBoolean,
					label: `Perform a level change (${up})`,
					valueChangeOptions: ["transitionDuration"],
					states: {
						true: "Start",
						false: "Stop",
					},
					ccSpecific: { switchType },
				} as const;
			},
		),
		...V.dynamicPropertyWithName(
			"levelChangeDown",
			// This is called "down" here, but the actual property name will depend on
			// the given switch type
			(switchType: SwitchType) => {
				const switchTypeName = getEnumMemberName(
					SwitchType,
					switchType,
				);
				const [down] = multilevelSwitchTypeToActions(switchTypeName);
				return down;
			},
			({ property }) =>
				typeof property === "string"
				&& multilevelSwitchTypeProperties.indexOf(property) % 2 === 0,
			(switchType: SwitchType) => {
				const switchTypeName = getEnumMemberName(
					SwitchType,
					switchType,
				);
				const [down] = multilevelSwitchTypeToActions(switchTypeName);
				return {
					...ValueMetadata.WriteOnlyBoolean,
					label: `Perform a level change (${down})`,
					valueChangeOptions: ["transitionDuration"],
					states: {
						true: "Start",
						false: "Stop",
					},
					ccSpecific: { switchType },
				} as const;
			},
		),
	},
);
