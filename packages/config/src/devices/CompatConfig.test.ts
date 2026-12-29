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
			"Multilevel Sensor": {
				Report: [{ type: "Power", scales: ["Watt"] }],
			},
			Meter: {
				Report: [
					{
						endpoint: 1,
						type: "Electric",
						scales: ["kWh", "W"],
						rateTypes: ["Consumed"],
					},
				],
			},
		},
		{
			"0x31": { Report: [{ type: 4, scales: [0] }] },
			"50": {
				Report: [
					{ endpoint: 1, type: 1, scales: [0, 2], rateTypes: [1] },
				],
			},
		},
	]) {
		const allowed = parse(definition);
		t.expect(allowed).toHaveLength(2);
		t.expect(allowed).toContainEqual({
			ccId: CommandClasses["Multilevel Sensor"],
			command: "Report",
			endpoint: 0,
			sensorType: 4,
			scales: [0],
		});
		t.expect(allowed).toContainEqual({
			ccId: CommandClasses.Meter,
			command: "Report",
			endpoint: 1,
			meterType: 1,
			scales: [0, 2],
			rateTypes: [RateType.Consumed],
		});
	}
});

test.each([
	["an unknown CC", { Foo: {} }, /Invalid Command Class/],
	[
		"an unsupported CC",
		{ Basic: { Report: [{ type: 1 }] } },
		/not supported/,
	],
	[
		"an unsupported command",
		{ Meter: { Get: [{ type: 1 }] } },
		/"Get": This command is not supported/,
	],
	["a missing command", { Meter: [{ type: 1 }] }, /must be an object/],
	["no commands", { Meter: {} }, /at least 1 command/],
	["no entries", { Meter: { Report: [] } }, /non-empty array/],
	[
		"an unknown type",
		{ Meter: { Report: [{ type: "Power" }] } },
		/Unknown meter type "Power"/,
	],
	[
		"a missing type",
		{ Meter: { Report: [{ scales: ["W"] }] } },
		/Unknown meter type/,
	],
	[
		"a scale of another type",
		{
			"Multilevel Sensor": {
				Report: [{ type: "Power", scales: ["Celsius"] }],
			},
		},
		/Unknown value "Celsius" in "scales"/,
	],
	[
		"the reserved rate type",
		{ Meter: { Report: [{ type: "Electric", rateTypes: [3] }] } },
		/Unknown value 3 in "rateTypes"/,
	],
	[
		"rate types for sensors",
		{
			"Multilevel Sensor": {
				Report: [{ type: "Power", rateTypes: ["Consumed"] }],
			},
		},
		/Unknown property "rateTypes"/,
	],
	[
		"a typo in a property name",
		{
			"Multilevel Sensor": {
				Report: [{ type: "Power", scale: ["Watt"] }],
			},
		},
		/Unknown property "scale"/,
	],
])("allowedReports rejects %s", (_, definition, error) => {
	expect(() => parse(definition)).toThrow(error);
});

test("allowedReports cannot be combined with disableStrictMeasurementValidation", (t) => {
	const allowedReports = { Meter: { Report: [{ type: "Electric" }] } };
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
		await getHash({
			allowedReports: { Meter: { Report: [{ type: "Electric" }] } },
		}),
	).toStrictEqual(await getHash({}));
});
