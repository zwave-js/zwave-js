import { ConfigurationCC, ConfigurationCCValues } from "@zwave-js/cc";
import { ValueMetadata } from "@zwave-js/core";
import { createTestingHost } from "@zwave-js/host";
import { test } from "vitest";

function setup() {
	const host = createTestingHost();
	const valueDB = host.getValueDB(2);
	const parameter = 3;
	const partials = [
		{ endpoint: 0, bitMask: 0x0f, value: 1 },
		{ endpoint: 1, bitMask: 0xf0, value: 2 },
		{ endpoint: 0, bitMask: 0xf0, value: 3 },
		{ endpoint: 1, bitMask: 0x0f, value: 4 },
	];
	for (const { endpoint, bitMask, value } of partials) {
		valueDB.setMetadata(
			ConfigurationCCValues.paramInformation(parameter, bitMask).endpoint(
				endpoint,
			),
			ValueMetadata.Number,
		);
		valueDB.setValue(
			ConfigurationCCValues.paramInformation(parameter, bitMask).endpoint(
				endpoint,
			),
			value,
		);
	}
	// A full parameter with the same number has no propertyKey and is no partial
	valueDB.setMetadata(
		ConfigurationCCValues.paramInformation(parameter).endpoint(0),
		ValueMetadata.Number,
	);
	valueDB.setValue(
		ConfigurationCCValues.paramInformation(parameter).endpoint(0),
		0xff,
	);
	const ccs = [0, 1].map(
		(endpointIndex) => new ConfigurationCC({ nodeId: 2, endpointIndex }),
	);
	return { host, parameter, ccs };
}

test("getPartialParamInfos() returns only the partials of the CC's endpoint", (t) => {
	const { host, parameter, ccs } = setup();
	// Each CC returns the partials of its own endpoint in insertion order
	const infos = ccs.map((cc) =>
		cc
			.getPartialParamInfos(host, parameter)
			.map(({ endpoint, propertyKey }) => [endpoint, propertyKey]),
	);
	t.expect(infos).toStrictEqual([
		[
			[0, 0x0f],
			[0, 0xf0],
		],
		[
			[1, 0xf0],
			[1, 0x0f],
		],
	]);

	// A parameter without partials returns an empty list
	t.expect(ccs[0].getPartialParamInfos(host, parameter + 1)).toStrictEqual(
		[],
	);
});

test("composePartialParamValues() fills the other bits from the partials of the CC's endpoint", (t) => {
	const { host, parameter, ccs } = setup();
	// Endpoint 0 holds 1 in the low and 3 in the high nibble, endpoint 1 holds 4 and 2
	t.expect(
		ccs[0].composePartialParamValues(host, parameter, [
			{ bitMask: 0x0f, partialValue: 5 },
		]),
	).toBe(0x35);
	t.expect(
		ccs[1].composePartialParamValues(host, parameter, [
			{ bitMask: 0x0f, partialValue: 5 },
		]),
	).toBe(0x25);
	t.expect(
		ccs[1].composePartialParamValues(host, parameter, [
			{ bitMask: 0xf0, partialValue: 7 },
		]),
	).toBe(0x74);
});
