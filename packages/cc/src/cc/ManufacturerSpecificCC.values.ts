// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";
import { getEnumMemberName } from "@zwave-js/shared";

import { V } from "../lib/Values.js";
import { DeviceIdType } from "../lib/_Types.js";

export const ManufacturerSpecificCCValues = V.defineCCValues(
	CommandClasses["Manufacturer Specific"],
	{
		...V.staticProperty(
			"manufacturerId",
			{
				...ValueMetadata.ReadOnlyUInt16,
				label: "Manufacturer ID",
			},
			{ supportsEndpoints: false },
		),
		...V.staticProperty(
			"productType",
			{
				...ValueMetadata.ReadOnlyUInt16,
				label: "Product type",
			},
			{ supportsEndpoints: false },
		),
		...V.staticProperty(
			"productId",
			{
				...ValueMetadata.ReadOnlyUInt16,
				label: "Product ID",
			},
			{ supportsEndpoints: false },
		),
		...V.dynamicPropertyAndKeyWithName(
			"deviceId",
			"deviceId",
			(type: DeviceIdType) => getEnumMemberName(DeviceIdType, type),
			({ property, propertyKey }) =>
				property === "deviceId"
				&& typeof propertyKey === "string"
				&& propertyKey in DeviceIdType,
			(type: DeviceIdType) => ({
				...ValueMetadata.ReadOnlyString,
				label: `Device ID (${getEnumMemberName(DeviceIdType, type)})`,
			}),
			{ minVersion: 2 },
		),
	},
);
