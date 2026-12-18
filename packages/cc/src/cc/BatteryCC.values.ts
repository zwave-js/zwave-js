// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import {
	CommandClasses,
	ValueMetadata,
	enumValuesToMetadataStates,
} from "@zwave-js/core";

import { V } from "../lib/Values.js";
import {
	BatteryChargingStatus,
	BatteryReplacementStatus,
} from "../lib/_Types.js";

export const BatteryCCValues = V.defineCCValues(CommandClasses.Battery, {
	...V.staticProperty("level", {
		...ValueMetadata.ReadOnlyUInt8,
		max: 100,
		unit: "%",
		label: "Battery level",
	}),

	...V.staticProperty(
		"maximumCapacity",
		{
			...ValueMetadata.ReadOnlyUInt8,
			max: 100,
			unit: "%",
			label: "Maximum capacity",
		},
		{
			minVersion: 2,
		},
	),

	...V.staticProperty(
		"temperature",
		{
			...ValueMetadata.ReadOnlyInt8,
			label: "Temperature",
			// For now, only °C is specified as a valid unit
			// If this ever changes, update the unit in persistValues on the fly
			unit: "°C",
		},
		{
			minVersion: 2,
		},
	),

	...V.staticProperty(
		"chargingStatus",
		{
			...ValueMetadata.ReadOnlyUInt8,
			label: "Charging status",
			states: enumValuesToMetadataStates(BatteryChargingStatus),
		},
		{
			minVersion: 2,
		},
	),

	...V.staticProperty(
		"rechargeable",
		{
			...ValueMetadata.ReadOnlyBoolean,
			label: "Rechargeable",
		},
		{
			minVersion: 2,
		},
	),

	...V.staticProperty(
		"backup",
		{
			...ValueMetadata.ReadOnlyBoolean,
			label: "Used as backup",
		},
		{
			minVersion: 2,
		},
	),

	...V.staticProperty(
		"overheating",
		{
			...ValueMetadata.ReadOnlyBoolean,
			label: "Overheating",
		},
		{
			minVersion: 2,
		},
	),

	...V.staticProperty(
		"lowFluid",
		{
			...ValueMetadata.ReadOnlyBoolean,
			label: "Fluid is low",
		},
		{
			minVersion: 2,
		},
	),

	...V.staticProperty(
		"rechargeOrReplace",
		{
			...ValueMetadata.ReadOnlyUInt8,
			label: "Recharge or replace",
			states: enumValuesToMetadataStates(BatteryReplacementStatus),
		},
		{
			minVersion: 2,
		},
	),

	...V.staticProperty(
		"disconnected",
		{
			...ValueMetadata.ReadOnlyBoolean,
			label: "Battery is disconnected",
		},
		{
			minVersion: 2,
		},
	),

	...V.staticProperty(
		"lowTemperatureStatus",
		{
			...ValueMetadata.ReadOnlyBoolean,
			label: "Battery temperature is low",
		},
		{
			minVersion: 3,
		},
	),
});
