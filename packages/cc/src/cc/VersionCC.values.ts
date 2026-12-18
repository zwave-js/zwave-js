// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import {
	CommandClasses,
	ValueMetadata,
	ZWaveLibraryTypes,
	enumValuesToMetadataStates,
} from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const VersionCCValues = V.defineCCValues(CommandClasses.Version, {
	...V.staticProperty(
		"firmwareVersions",
		{
			...ValueMetadata.ReadOnly,
			type: "string[]",
			label: "Z-Wave chip firmware versions",
		},
		{ supportsEndpoints: false },
	),
	...V.staticProperty(
		"libraryType",
		{
			...ValueMetadata.ReadOnlyNumber,
			label: "Library type",
			states: enumValuesToMetadataStates(ZWaveLibraryTypes),
		},
		{ supportsEndpoints: false },
	),
	...V.staticProperty(
		"protocolVersion",
		{
			...ValueMetadata.ReadOnlyString,
			label: "Z-Wave protocol version",
		},
		{ supportsEndpoints: false },
	),
	...V.staticProperty(
		"hardwareVersion",
		{
			...ValueMetadata.ReadOnlyNumber,
			label: "Z-Wave chip hardware version",
		},
		{
			minVersion: 2,
			supportsEndpoints: false,
		},
	),
	...V.staticProperty("supportsZWaveSoftwareGet", undefined, {
		minVersion: 3,
		internal: true,
	}),
	...V.staticProperty(
		"sdkVersion",
		{
			...ValueMetadata.ReadOnlyString,
			label: "SDK version",
		},
		{
			minVersion: 3,
			supportsEndpoints: false,
		},
	),
	...V.staticProperty(
		"applicationFrameworkAPIVersion",
		{
			...ValueMetadata.ReadOnlyString,
			label: "Z-Wave application framework API version",
		},
		{
			minVersion: 3,
			supportsEndpoints: false,
		},
	),
	...V.staticProperty(
		"applicationFrameworkBuildNumber",
		{
			...ValueMetadata.ReadOnlyString,
			label: "Z-Wave application framework API build number",
		},
		{
			minVersion: 3,
			supportsEndpoints: false,
		},
	),
	...V.staticPropertyWithName(
		"serialAPIVersion",
		"hostInterfaceVersion",
		{
			...ValueMetadata.ReadOnlyString,
			label: "Serial API version",
		},
		{
			minVersion: 3,
			supportsEndpoints: false,
		},
	),
	...V.staticPropertyWithName(
		"serialAPIBuildNumber",
		"hostInterfaceBuildNumber",
		{
			...ValueMetadata.ReadOnlyString,
			label: "Serial API build number",
		},
		{
			minVersion: 3,
			supportsEndpoints: false,
		},
	),
	...V.staticProperty(
		"zWaveProtocolVersion",
		{
			...ValueMetadata.ReadOnlyString,
			label: "Z-Wave protocol version",
		},
		{
			minVersion: 3,
			supportsEndpoints: false,
		},
	),
	...V.staticProperty(
		"zWaveProtocolBuildNumber",
		{
			...ValueMetadata.ReadOnlyString,
			label: "Z-Wave protocol build number",
		},
		{
			minVersion: 3,
			supportsEndpoints: false,
		},
	),
	...V.staticProperty(
		"applicationVersion",
		{
			...ValueMetadata.ReadOnlyString,
			label: "Application version",
		},
		{
			minVersion: 3,
			supportsEndpoints: false,
		},
	),
	...V.staticProperty(
		"applicationBuildNumber",
		{
			...ValueMetadata.ReadOnlyString,
			label: "Application build number",
		},
		{
			minVersion: 3,
			supportsEndpoints: false,
		},
	),
});
