// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";

import { meterTablePropertyKey } from "../lib/CCValueUtils.js";
import { V } from "../lib/Values.js";
import type { MeterTableRateType } from "../lib/_Types.js";

export const MeterTableMonitorCCValues = V.defineCCValues(
	CommandClasses["Meter Table Monitor"],
	{
		...V.staticProperty("meterType", undefined, { internal: true }),
		...V.staticProperty("rateType", undefined, { internal: true }),
		...V.staticProperty("payMeter", undefined, { internal: true }),
		...V.staticProperty("supportedDatasets", undefined, {
			internal: true,
		}),
		...V.staticProperty("meterId", {
			...ValueMetadata.ReadOnlyString,
			label: "Meter ID",
		}),
		...V.staticProperty("pointAdmNumber", {
			...ValueMetadata.ReadOnlyString,
			label: "Meter point administration number",
		}),
		...V.dynamicPropertyAndKeyWithName(
			"value",
			"value",
			meterTablePropertyKey,
			({ property, propertyKey }) =>
				property === "value" && typeof propertyKey === "number",
			(
				meterType: number,
				rateType: MeterTableRateType,
				dataset: number,
			) => ({
				...ValueMetadata.ReadOnlyNumber,
				label: `Dataset ${dataset}`,
				// label, unit and the rest of ccSpecific are set when a value
				// is received
				ccSpecific: { meterType, rateType, dataset },
			}),
		),
	},
);
