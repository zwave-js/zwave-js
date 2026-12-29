import { CommandClasses, RateType } from "@zwave-js/core";
import { expect, test } from "vitest";

import { ConditionalCompatConfig } from "./CompatConfig.js";
import { ConditionalDeviceConfig } from "./DeviceConfig.js";

function parse(allowedReports: any, otherFlags: any = {}) {
	return new ConditionalCompatConfig("test.json", {
		allowedReports,
		...otherFlags,
	}).evaluateCondition()!.allowedReports!;
}

test("allowedReports supports names and numbers", (t) => {
	for (const definition of [
		{
			"Multilevel Sensor": [{ type: "Power", scales: ["Watt"] }],
			Meter: [
				{
					type: "Electric",
					scales: ["kWh", "W"],
					rateTypes: ["Consumed"],
				},
			],
		},
		{
			"0x31": [{ type: 4, scales: [0] }],
			"50": [{ type: 1, scales: [0, 2], rateTypes: [1] }],
		},
	]) {
		const allowed = parse(definition);

		const sensor = CommandClasses["Multilevel Sensor"];
		t.expect(allowed.isAllowed(sensor, 0, { type: 4, scale: 0 })).toBe(
			true,
		);
		t.expect(allowed.isAllowed(sensor, 0, { type: 4, scale: 1 })).toBe(
			false,
		);
		t.expect(allowed.isAllowed(sensor, 0, { type: 5, scale: 0 })).toBe(
			false,
		);

		const isMeterAllowed = (scale: number, rateType: RateType) =>
			allowed.isAllowed(CommandClasses.Meter, 0, {
				type: 1,
				scale,
				rateType,
			});
		t.expect(isMeterAllowed(0, RateType.Consumed)).toBe(true);
		t.expect(isMeterAllowed(2, RateType.Consumed)).toBe(true);
		t.expect(isMeterAllowed(1, RateType.Consumed)).toBe(false);
		t.expect(isMeterAllowed(0, RateType.Unspecified)).toBe(false);
	}
});

test("allowedReports does not restrict CCs and endpoints that are not listed", (t) => {
	const allowed = parse({
		"Multilevel Sensor": [{ endpoint: 1, type: "Power" }],
	});
	const sensor = CommandClasses["Multilevel Sensor"];
	t.expect(allowed.isAllowed(sensor, 1, { type: 5 })).toBe(false);
	t.expect(allowed.isAllowed(sensor, 0, { type: 5 })).toBeUndefined();
	t.expect(
		allowed.isAllowed(CommandClasses.Meter, 1, { type: 1 }),
	).toBeUndefined();
});

test("allowedReports without scales allows all scales", (t) => {
	const allowed = parse({ "Multilevel Sensor": [{ type: "Power" }] });
	t.expect(
		allowed.isAllowed(CommandClasses["Multilevel Sensor"], 0, {
			type: 4,
			scale: 1,
		}),
	).toBe(true);
});

test.each([
	["an unknown CC", { Foo: [{ type: 1 }] }, /Invalid Command Class/],
	["an unsupported CC", { Basic: [{ type: 1 }] }, /not supported/],
	["no entries", { Meter: [] }, /non-empty array/],
	["an unknown type", { Meter: [{ type: "Power" }] }, /Unknown type "Power"/],
	["a missing type", { Meter: [{ scales: ["W"] }] }, /Unknown type/],
	[
		"a scale of another type",
		{ "Multilevel Sensor": [{ type: "Power", scales: ["Celsius"] }] },
		/Unknown value "Celsius" in "scales"/,
	],
	[
		"the reserved rate type",
		{ Meter: [{ type: "Electric", rateTypes: [3] }] },
		/Unknown value 3 in "rateTypes"/,
	],
	[
		"rate types for sensors",
		{ "Multilevel Sensor": [{ type: "Power", rateTypes: ["Consumed"] }] },
		/only supported for Meter/,
	],
	[
		"a typo in a property name",
		{ "Multilevel Sensor": [{ type: "Power", scale: ["Watt"] }] },
		/Unknown property "scale"/,
	],
])("allowedReports rejects %s", (_, definition, error) => {
	expect(() => parse(definition)).toThrow(error);
});

test("allowedReports cannot be combined with disableStrictMeasurementValidation", (t) => {
	const allowedReports = { Meter: [{ type: "Electric" }] };
	t.expect(() =>
		parse(allowedReports, { disableStrictMeasurementValidation: true }),
	).toThrow(/cannot be used together with/);
});

test("allowedReports does not affect the device config hash", async (t) => {
	const getHash = (compat: any) =>
		new ConditionalDeviceConfig("test.json", true, {
			manufacturer: "Test",
			manufacturerId: "0x9999",
			label: "Test",
			description: "Test",
			devices: [{ productType: "0x0001", productId: "0x0001" }],
			firmwareVersion: { min: "0.0", max: "255.255" },
			compat,
		})
			.evaluate()
			.getHash();

	t.expect(
		await getHash({ allowedReports: { Meter: [{ type: "Electric" }] } }),
	).toStrictEqual(await getHash({}));
});
