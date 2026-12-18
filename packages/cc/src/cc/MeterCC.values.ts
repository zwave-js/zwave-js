// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses, ValueMetadata } from "@zwave-js/core";
import { num2hex } from "@zwave-js/shared";

import { meterTypesToPropertyKey } from "../lib/CCValueUtils.js";
import { V } from "../lib/Values.js";
import { RateType } from "../lib/_Types.js";

export const MeterCCValues = V.defineCCValues(CommandClasses.Meter, {
	...V.staticProperty("type", undefined, { internal: true }),
	...V.staticProperty("supportsReset", undefined, { internal: true }),
	...V.staticProperty("supportedScales", undefined, { internal: true }),
	...V.staticProperty("supportedRateTypes", undefined, {
		internal: true,
	}),
	...V.staticPropertyWithName("resetAll", "reset", {
		...ValueMetadata.WriteOnlyBoolean,
		label: `Reset accumulated values`,
		states: {
			true: "Reset",
		},
	}),
	...V.dynamicPropertyAndKeyWithName(
		"resetSingle",
		"reset",
		meterTypesToPropertyKey,
		({ property, propertyKey }) =>
			property === "reset" && typeof propertyKey === "number",
		(meterType: number, rateType: RateType, scale: number) => ({
			...ValueMetadata.WriteOnlyBoolean,
			// This is only a placeholder label. A config manager is needed to
			// determine the actual label.
			label: `Reset (${
				rateType === RateType.Consumed
					? "Consumption, "
					: rateType === RateType.Produced
						? "Production, "
						: ""
			}${num2hex(scale)})`,
			states: {
				true: "Reset",
			},
			ccSpecific: {
				meterType,
				rateType,
				scale,
			},
		}),
	),
	...V.dynamicPropertyAndKeyWithName(
		"value",
		"value",
		meterTypesToPropertyKey,
		({ property, propertyKey }) =>
			property === "value" && typeof propertyKey === "number",
		(meterType: number, rateType: RateType, scale: number) => ({
			...ValueMetadata.ReadOnlyNumber,
			// Label and unit can only be determined with a config manager
			ccSpecific: {
				meterType,
				rateType,
				scale,
			},
		}),
	),
});
