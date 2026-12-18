// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import {
	CommandClasses,
	ValueMetadata,
	enumValuesToMetadataStates,
} from "@zwave-js/core";

import { irrigationValveIdToMetadataPrefix } from "../lib/CCValueUtils.js";
import { V } from "../lib/Values.js";
import { IrrigationSensorPolarity, type ValveId } from "../lib/_Types.js";

export const IrrigationCCValues = V.defineCCValues(CommandClasses.Irrigation, {
	...V.staticProperty("numValves", undefined, { internal: true }),
	...V.staticProperty("numValveTables", undefined, { internal: true }),
	...V.staticProperty("supportsMasterValve", undefined, {
		internal: true,
	}),
	...V.staticProperty("maxValveTableSize", undefined, { internal: true }),
	...V.staticProperty("systemVoltage", {
		...ValueMetadata.ReadOnlyUInt8,
		label: "System voltage",
		unit: "V",
	}),
	...V.staticProperty("masterValveDelay", {
		...ValueMetadata.UInt8,
		label: "Master valve delay",
		description:
			"The delay between turning on the master valve and turning on any zone valve",
		unit: "seconds",
	}),
	...V.staticProperty("flowSensorActive", {
		...ValueMetadata.ReadOnlyBoolean,
		label: "Flow sensor active",
	}),
	...V.staticProperty("pressureSensorActive", {
		...ValueMetadata.ReadOnlyBoolean,
		label: "Pressure sensor active",
	}),
	...V.staticProperty("rainSensorActive", {
		...ValueMetadata.ReadOnlyBoolean,
		label: "Rain sensor attached and active",
	}),
	...V.staticProperty("rainSensorPolarity", {
		...ValueMetadata.Number,
		label: "Rain sensor polarity",
		min: 0,
		max: 1,
		states: enumValuesToMetadataStates(IrrigationSensorPolarity),
	}),
	...V.staticProperty("moistureSensorActive", {
		...ValueMetadata.ReadOnlyBoolean,
		label: "Moisture sensor attached and active",
	}),
	...V.staticProperty("moistureSensorPolarity", {
		...ValueMetadata.Number,
		label: "Moisture sensor polarity",
		min: 0,
		max: 1,
		states: enumValuesToMetadataStates(IrrigationSensorPolarity),
	}),
	...V.staticProperty("flow", {
		...ValueMetadata.ReadOnlyNumber,
		label: "Flow",
		unit: "l/h",
	}),
	...V.staticProperty("pressure", {
		...ValueMetadata.ReadOnlyNumber,
		label: "Pressure",
		unit: "kPa",
	}),
	...V.staticProperty("shutoffDuration", {
		...ValueMetadata.ReadOnlyUInt8,
		label: "Remaining shutoff duration",
		unit: "hours",
	}),
	...V.staticProperty("errorNotProgrammed", {
		...ValueMetadata.ReadOnlyBoolean,
		label: "Error: device not programmed",
	}),
	...V.staticProperty("errorEmergencyShutdown", {
		...ValueMetadata.ReadOnlyBoolean,
		label: "Error: emergency shutdown",
	}),
	...V.staticProperty("errorHighPressure", {
		...ValueMetadata.ReadOnlyBoolean,
		label: "Error: high pressure",
	}),
	...V.staticProperty("highPressureThreshold", {
		...ValueMetadata.Number,
		label: "High pressure threshold",
		unit: "kPa",
	}),
	...V.staticProperty("errorLowPressure", {
		...ValueMetadata.ReadOnlyBoolean,
		label: "Error: low pressure",
	}),
	...V.staticProperty("lowPressureThreshold", {
		...ValueMetadata.Number,
		label: "Low pressure threshold",
		unit: "kPa",
	}),
	...V.staticProperty("errorValve", {
		...ValueMetadata.ReadOnlyBoolean,
		label: "Error: valve reporting error",
	}),
	...V.staticProperty("masterValveOpen", {
		...ValueMetadata.ReadOnlyBoolean,
		label: "Master valve is open",
	}),
	...V.staticProperty("firstOpenZoneId", {
		...ValueMetadata.ReadOnlyNumber,
		label: "First open zone valve ID",
	}),
	...V.staticPropertyWithName("shutoffSystem", "shutoff", {
		...ValueMetadata.WriteOnlyBoolean,
		label: `Shutoff system`,
		states: {
			true: "Shutoff",
		},
	}),
	...V.dynamicPropertyAndKeyWithName(
		"valveConnected",
		(valveId: ValveId) => valveId,
		"valveConnected",
		({ property, propertyKey }) =>
			(typeof property === "number" || property === "master")
			&& propertyKey === "valveConnected",
		(valveId: ValveId) => ({
			...ValueMetadata.ReadOnlyBoolean,
			label: `${irrigationValveIdToMetadataPrefix(valveId)}: Connected`,
		}),
	),
	...V.dynamicPropertyAndKeyWithName(
		"nominalCurrent",
		(valveId: ValveId) => valveId,
		"nominalCurrent",
		({ property, propertyKey }) =>
			(typeof property === "number" || property === "master")
			&& propertyKey === "nominalCurrent",
		(valveId: ValveId) => ({
			...ValueMetadata.ReadOnlyNumber,
			label: `${irrigationValveIdToMetadataPrefix(
				valveId,
			)}: Nominal current`,
			unit: "mA",
		}),
	),
	...V.dynamicPropertyAndKeyWithName(
		"nominalCurrentHighThreshold",
		(valveId: ValveId) => valveId,
		"nominalCurrentHighThreshold",
		({ property, propertyKey }) =>
			(typeof property === "number" || property === "master")
			&& propertyKey === "nominalCurrentHighThreshold",
		(valveId: ValveId) => ({
			...ValueMetadata.Number,
			label: `${irrigationValveIdToMetadataPrefix(
				valveId,
			)}: Nominal current - high threshold`,
			min: 0,
			max: 2550,
			unit: "mA",
		}),
	),
	...V.dynamicPropertyAndKeyWithName(
		"nominalCurrentLowThreshold",
		(valveId: ValveId) => valveId,
		"nominalCurrentLowThreshold",
		({ property, propertyKey }) =>
			(typeof property === "number" || property === "master")
			&& propertyKey === "nominalCurrentLowThreshold",
		(valveId: ValveId) => ({
			...ValueMetadata.Number,
			label: `${irrigationValveIdToMetadataPrefix(
				valveId,
			)}: Nominal current - low threshold`,
			min: 0,
			max: 2550,
			unit: "mA",
		}),
	),
	...V.dynamicPropertyAndKeyWithName(
		"errorShortCircuit",
		(valveId: ValveId) => valveId,
		"errorShortCircuit",
		({ property, propertyKey }) =>
			(typeof property === "number" || property === "master")
			&& propertyKey === "errorShortCircuit",
		(valveId: ValveId) => ({
			...ValueMetadata.ReadOnlyBoolean,
			label: `${irrigationValveIdToMetadataPrefix(
				valveId,
			)}: Error - Short circuit detected`,
		}),
	),
	...V.dynamicPropertyAndKeyWithName(
		"errorHighCurrent",
		(valveId: ValveId) => valveId,
		"errorHighCurrent",
		({ property, propertyKey }) =>
			(typeof property === "number" || property === "master")
			&& propertyKey === "errorHighCurrent",
		(valveId: ValveId) => ({
			...ValueMetadata.ReadOnlyBoolean,
			label: `${irrigationValveIdToMetadataPrefix(
				valveId,
			)}: Error - Current above high threshold`,
		}),
	),
	...V.dynamicPropertyAndKeyWithName(
		"errorLowCurrent",
		(valveId: ValveId) => valveId,
		"errorLowCurrent",
		({ property, propertyKey }) =>
			(typeof property === "number" || property === "master")
			&& propertyKey === "errorLowCurrent",
		(valveId: ValveId) => ({
			...ValueMetadata.ReadOnlyBoolean,
			label: `${irrigationValveIdToMetadataPrefix(
				valveId,
			)}: Error - Current below low threshold`,
		}),
	),
	...V.dynamicPropertyAndKeyWithName(
		"maximumFlow",
		(valveId: ValveId) => valveId,
		"maximumFlow",
		({ property, propertyKey }) =>
			(typeof property === "number" || property === "master")
			&& propertyKey === "maximumFlow",
		(valveId: ValveId) => ({
			...ValueMetadata.Number,
			label: `${irrigationValveIdToMetadataPrefix(
				valveId,
			)}: Maximum flow`,
			min: 0,
			unit: "l/h",
		}),
	),
	...V.dynamicPropertyAndKeyWithName(
		"errorMaximumFlow",
		(valveId: ValveId) => valveId,
		"errorMaximumFlow",
		({ property, propertyKey }) =>
			(typeof property === "number" || property === "master")
			&& propertyKey === "errorMaximumFlow",
		(valveId: ValveId) => ({
			...ValueMetadata.ReadOnlyBoolean,
			label: `${irrigationValveIdToMetadataPrefix(
				valveId,
			)}: Error - Maximum flow detected`,
		}),
	),
	...V.dynamicPropertyAndKeyWithName(
		"highFlowThreshold",
		(valveId: ValveId) => valveId,
		"highFlowThreshold",
		({ property, propertyKey }) =>
			(typeof property === "number" || property === "master")
			&& propertyKey === "highFlowThreshold",
		(valveId: ValveId) => ({
			...ValueMetadata.Number,
			label: `${irrigationValveIdToMetadataPrefix(
				valveId,
			)}: High flow threshold`,
			min: 0,
			unit: "l/h",
		}),
	),
	...V.dynamicPropertyAndKeyWithName(
		"errorHighFlow",
		(valveId: ValveId) => valveId,
		"errorHighFlow",
		({ property, propertyKey }) =>
			(typeof property === "number" || property === "master")
			&& propertyKey === "errorHighFlow",
		(valveId: ValveId) => ({
			...ValueMetadata.ReadOnlyBoolean,
			label: `${irrigationValveIdToMetadataPrefix(
				valveId,
			)}: Error - Flow above high threshold`,
		}),
	),
	...V.dynamicPropertyAndKeyWithName(
		"lowFlowThreshold",
		(valveId: ValveId) => valveId,
		"lowFlowThreshold",
		({ property, propertyKey }) =>
			(typeof property === "number" || property === "master")
			&& propertyKey === "lowFlowThreshold",
		(valveId: ValveId) => ({
			...ValueMetadata.Number,
			label: `${irrigationValveIdToMetadataPrefix(
				valveId,
			)}: Low flow threshold`,
			min: 0,
			unit: "l/h",
		}),
	),
	...V.dynamicPropertyAndKeyWithName(
		"errorLowFlow",
		(valveId: ValveId) => valveId,
		"errorLowFlow",
		({ property, propertyKey }) =>
			(typeof property === "number" || property === "master")
			&& propertyKey === "errorLowFlow",
		(valveId: ValveId) => ({
			...ValueMetadata.ReadOnlyBoolean,
			label: `${irrigationValveIdToMetadataPrefix(
				valveId,
			)}: Error - Flow below low threshold`,
		}),
	),
	...V.dynamicPropertyAndKeyWithName(
		"useRainSensor",
		(valveId: ValveId) => valveId,
		"useRainSensor",
		({ property, propertyKey }) =>
			(typeof property === "number" || property === "master")
			&& propertyKey === "useRainSensor",
		(valveId: ValveId) => ({
			...ValueMetadata.Boolean,
			label: `${irrigationValveIdToMetadataPrefix(
				valveId,
			)}: Use rain sensor`,
		}),
	),
	...V.dynamicPropertyAndKeyWithName(
		"useMoistureSensor",
		(valveId: ValveId) => valveId,
		"useMoistureSensor",
		({ property, propertyKey }) =>
			(typeof property === "number" || property === "master")
			&& propertyKey === "useMoistureSensor",
		(valveId: ValveId) => ({
			...ValueMetadata.Boolean,
			label: `${irrigationValveIdToMetadataPrefix(
				valveId,
			)}: Use moisture sensor`,
		}),
	),
	...V.dynamicPropertyAndKeyWithName(
		"valveRunDuration",
		(valveId: ValveId) => valveId,
		"duration",
		({ property, propertyKey }) =>
			(typeof property === "number" || property === "master")
			&& propertyKey === "duration",
		(valveId: ValveId) => ({
			...ValueMetadata.UInt16,
			label: `${irrigationValveIdToMetadataPrefix(
				valveId,
			)}: Run duration`,
			min: 1,
			unit: "s",
		}),
	),
	...V.dynamicPropertyAndKeyWithName(
		"valveRunStartStop",
		(valveId: ValveId) => valveId,
		"startStop",
		({ property, propertyKey }) =>
			(typeof property === "number" || property === "master")
			&& propertyKey === "startStop",
		(valveId: ValveId) => ({
			...ValueMetadata.Boolean,
			label: `${irrigationValveIdToMetadataPrefix(valveId)}: Start/Stop`,
			states: {
				true: "Start",
				false: "Stop",
			},
		}),
	),
});
