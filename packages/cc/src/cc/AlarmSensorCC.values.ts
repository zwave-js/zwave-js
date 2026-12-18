// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";
import { getEnumMemberName } from "@zwave-js/shared";

import { V } from "../lib/Values.js";
import { AlarmSensorType } from "../lib/_Types.js";

export const AlarmSensorCCValues = V.defineCCValues(
	CommandClasses["Alarm Sensor"],
	{
		...V.dynamicPropertyAndKeyWithName(
			"state",
			"state",
			(sensorType: AlarmSensorType) => sensorType,
			({ property, propertyKey }) =>
				property === "state" && typeof propertyKey === "number",
			(sensorType: AlarmSensorType) => {
				const alarmName = getEnumMemberName(
					AlarmSensorType,
					sensorType,
				);
				return {
					...ValueMetadata.ReadOnlyBoolean,
					label: `${alarmName} state`,
					description: "Whether the alarm is active",
					ccSpecific: { sensorType },
				} as const;
			},
		),
		...V.dynamicPropertyAndKeyWithName(
			"severity",
			"severity",
			(sensorType: AlarmSensorType) => sensorType,
			({ property, propertyKey }) =>
				property === "severity" && typeof propertyKey === "number",
			(sensorType: AlarmSensorType) => {
				const alarmName = getEnumMemberName(
					AlarmSensorType,
					sensorType,
				);
				return {
					...ValueMetadata.ReadOnlyNumber,
					min: 1,
					max: 100,
					unit: "%",
					label: `${alarmName} severity`,
					ccSpecific: { sensorType },
				} as const;
			},
		),
		...V.dynamicPropertyAndKeyWithName(
			"duration",
			"duration",
			(sensorType: AlarmSensorType) => sensorType,
			({ property, propertyKey }) =>
				property === "duration" && typeof propertyKey === "number",
			(sensorType: AlarmSensorType) => {
				const alarmName = getEnumMemberName(
					AlarmSensorType,
					sensorType,
				);
				return {
					...ValueMetadata.ReadOnlyNumber,
					unit: "s",
					label: `${alarmName} duration`,
					description: "For how long the alarm should be active",
					ccSpecific: { sensorType },
				} as const;
			},
		),
		...V.staticProperty("supportedSensorTypes", undefined, {
			internal: true,
		}),
	},
);
