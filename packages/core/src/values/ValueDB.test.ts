import { pick } from "@zwave-js/shared";
import sinon from "sinon";
import { test } from "vitest";

import { CommandClasses } from "../definitions/CommandClasses.js";
import { ZWaveErrorCodes } from "../error/ZWaveError.js";
import { assertZWaveError } from "../test/assertZWaveError.js";

import { ValueMetadata } from "./Metadata.js";
import {
	ValueDB,
	dbKeyToValueIdFast,
	indexDBsByNode,
	valueEquals,
} from "./ValueDB.js";
import type { ValueID } from "./_Types.js";

function setup(): {
	valueDB: ValueDB;
	onValueAdded: sinon.SinonSpy;
	onValueUpdated: sinon.SinonSpy;
	onValueRemoved: sinon.SinonSpy;
	onMetadataUpdated: sinon.SinonSpy;
} {
	const onValueAdded = sinon.spy();
	const onValueUpdated = sinon.spy();
	const onValueRemoved = sinon.spy();
	const onMetadataUpdated = sinon.spy();
	const valueDB = new ValueDB(2, new Map() as any, new Map() as any)
		.on("value added", onValueAdded)
		.on("value updated", onValueUpdated)
		.on("value removed", onValueRemoved)
		.on("metadata updated", onMetadataUpdated);

	return {
		valueDB,
		onValueAdded,
		onValueUpdated,
		onValueRemoved,
		onMetadataUpdated,
	};
}

test("setValue() -> first add", (t) => {
	const { valueDB, onValueAdded } = setup();

	valueDB.setValue(
		{
			commandClass: CommandClasses["Alarm Sensor"],
			endpoint: 4,
			property: "foo",
		},
		"bar",
	);

	// should emit the value added event
	sinon.assert.called(onValueAdded);
	const cbArg = onValueAdded.getCall(0).args[0];

	// The callback arg should contain the CC
	t.expect(typeof cbArg).toBe("object");
	t.expect(cbArg.commandClass).toBe(CommandClasses["Alarm Sensor"]);

	// The callback arg should contain the endpoint
	t.expect(cbArg.endpoint).toBe(4);

	// The callback arg should contain the property name
	t.expect(cbArg.property).toBe("foo");

	// The callback arg should contain the new value
	t.expect(cbArg.newValue).toBe("bar");
});

test("setValue() -> consecutive adds", (t) => {
	const { valueDB, onValueUpdated } = setup();

	const valueId = {
		commandClass: CommandClasses["Wake Up"],
		endpoint: 0,
		property: "prop",
	};
	valueDB.setValue(valueId, "foo");
	valueDB.setValue(valueId, "bar");

	// should emit the value updated event
	sinon.assert.called(onValueUpdated);
	const cbArg = onValueUpdated.getCall(0).args[0];

	// The callback arg should contain the CC
	t.expect(typeof cbArg).toBe("object");
	t.expect(cbArg.commandClass).toBe(CommandClasses["Wake Up"]);

	// The callback arg should contain the endpoint
	t.expect(cbArg.endpoint).toBe(0);

	// The callback arg should contain the property name
	t.expect(cbArg.property).toBe("prop");

	// The callback arg should contain the previous value
	t.expect(cbArg.prevValue).toBe("foo");

	// The callback arg should contain the new value
	t.expect(cbArg.newValue).toBe("bar");
});

test("setValue()/removeValue() -> with the noEvent parameter set to true", (t) => {
	const { valueDB, onValueAdded, onValueUpdated, onValueRemoved } = setup();

	valueDB.setValue(
		{
			commandClass: CommandClasses["Alarm Sensor"],
			endpoint: 4,
			property: "foo",
		},
		"bar",
		{ noEvent: true },
	);
	valueDB.setValue(
		{
			commandClass: CommandClasses["Alarm Sensor"],
			endpoint: 4,
			property: "foo",
		},
		"baz",
		{ noEvent: true },
	);
	valueDB.removeValue(
		{
			commandClass: CommandClasses["Alarm Sensor"],
			endpoint: 4,
			property: "foo",
		},
		{ noEvent: true },
	);

	// should not emit any events
	sinon.assert.notCalled(onValueAdded);
	sinon.assert.notCalled(onValueUpdated);
	sinon.assert.notCalled(onValueRemoved);
});

test("getValue()/setValue() -> should distinguish values by property key", (t) => {
	const { valueDB, onValueAdded } = setup();

	const cc = CommandClasses["Wake Up"];
	valueDB.setValue(
		{
			commandClass: cc,
			endpoint: 0,
			property: "prop",
			propertyKey: "foo",
		},
		1,
	);
	valueDB.setValue(
		{
			commandClass: cc,
			endpoint: 0,
			property: "prop",
			propertyKey: "bar",
		},
		2,
	);

	// treat different property keys as distinct values", () => {
	t.expect(
		valueDB.getValue({
			commandClass: cc,
			endpoint: 0,
			property: "prop",
			propertyKey: "foo",
		}),
	).toBe(1);
	t.expect(
		valueDB.getValue({
			commandClass: cc,
			endpoint: 0,
			property: "prop",
			propertyKey: "bar",
		}),
	).toBe(2);

	// the value added callback should have been called for each added value", () => {
	sinon.assert.calledTwice(onValueAdded);
	t.expect(onValueAdded.getCall(0).args[0].propertyKey).toBe("foo");
	t.expect(onValueAdded.getCall(1).args[0].propertyKey).toBe("bar");

	// after clearing the value DB, the values should all be removed", () => {
	valueDB.clear();
	t.expect(
		valueDB.getValue({
			commandClass: cc,
			endpoint: 0,
			property: "prop",
			propertyKey: "foo",
		}),
	).toBeUndefined();
	t.expect(
		valueDB.getValue({
			commandClass: cc,
			endpoint: 0,
			property: "prop",
			propertyKey: "bar",
		}),
	).toBeUndefined();
});

test("removeValue()", (t) => {
	const { valueDB, onValueRemoved } = setup();

	valueDB.setValue(
		{
			commandClass: CommandClasses["Alarm Sensor"],
			endpoint: 1,
			property: "bar",
		},
		"foo",
	);
	valueDB.removeValue({
		commandClass: CommandClasses["Alarm Sensor"],
		endpoint: 1,
		property: "bar",
	});

	// should emit the value removed event
	sinon.assert.called(onValueRemoved);
	const cbArg = onValueRemoved.getCall(0).args[0];

	// The callback arg should contain the CC
	t.expect(typeof cbArg).toBe("object");
	t.expect(cbArg.commandClass).toBe(CommandClasses["Alarm Sensor"]);

	// The callback arg should contain the endpoint
	t.expect(cbArg.endpoint).toBe(1);

	// The callback arg should contain the property name
	t.expect(cbArg.property).toBe("bar");

	// The callback arg should contain the previous value
	t.expect(cbArg.prevValue).toBe("foo");

	// If the value was not in the DB, the value removed event should not be emitted
	onValueRemoved.resetHistory();
	valueDB.removeValue({
		commandClass: CommandClasses["Basic Tariff Information"],
		endpoint: 9,
		property: "test",
	});
	sinon.assert.notCalled(onValueRemoved);

	// should return true if a value was removed, false otherwise
	const retValNotFound = valueDB.removeValue({
		commandClass: CommandClasses["Basic Tariff Information"],
		endpoint: 9,
		property: "test",
	});
	t.expect(retValNotFound).toBe(false);

	valueDB.setValue(
		{
			commandClass: CommandClasses["Basic Tariff Information"],
			endpoint: 0,
			property: "test",
		},
		"value",
	);
	const retValFound = valueDB.removeValue({
		commandClass: CommandClasses["Basic Tariff Information"],
		endpoint: 0,
		property: "test",
	});
	t.expect(retValFound).toBe(true);

	// After removing a value, getValue should return undefined
	const actual = valueDB.getValue({
		commandClass: CommandClasses["Alarm Sensor"],
		endpoint: 1,
		property: "bar",
	});
	t.expect(actual).toBeUndefined();
});

test("clear()", (t) => {
	const { valueDB, onValueRemoved } = setup();

	const valueId1 = {
		commandClass: CommandClasses["Alarm Sensor"],
		endpoint: 1,
		property: "bar",
	};
	const valueId2 = {
		commandClass: CommandClasses.Battery,
		endpoint: 2,
		property: "prop",
	};

	valueDB.setValue(valueId1, "foo");
	valueDB.setValue(valueId2, "bar");
	valueDB.clear();

	// should emit the value removed event for all stored values
	sinon.assert.callCount(onValueRemoved, 2);
	const cbArgs = onValueRemoved.getCalls().map((c) => c.args[0]);

	// The callback should contain the removed values
	t.expect(typeof cbArgs[0]).toBe("object");
	t.expect(cbArgs[0].prevValue).toBe("foo");
	t.expect(typeof cbArgs[1]).toBe("object");
	t.expect(cbArgs[1].prevValue).toBe("bar");

	// After clearing, getValue should return undefined
	let actual: unknown;
	actual = valueDB.getValue(valueId1);
	t.expect(actual).toBeUndefined();

	actual = valueDB.setValue(valueId2, "bar");
	t.expect(actual).toBeUndefined();
});

test("getValue() should return the value stored for the same combination of CC, endpoint and property", (t) => {
	const { valueDB } = setup();
	const tests = [
		{
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "foo",
			value: "1",
		},
		{
			commandClass: CommandClasses.Basic,
			endpoint: 2,
			property: "foo",
			value: "2",
		},
		{
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "FOO",
			value: "3",
		},
		{
			commandClass: CommandClasses.Basic,
			endpoint: 2,
			property: "FOO",
			value: "4",
		},
	];

	for (const { value, ...valueId } of tests) {
		valueDB.setValue(valueId, value);
	}
	for (const { value, ...valueId } of tests) {
		t.expect(valueDB.getValue(valueId)).toBe(value);
	}
});

test("getValues() should return all values stored for the given CC", (t) => {
	const { valueDB } = setup();

	const values = [
		{
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "foo",
			value: "1",
		},
		{
			commandClass: CommandClasses.Basic,
			endpoint: 2,
			property: "foo",
			value: "2",
		},
		{
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "FOO",
			value: "3",
		},
		{
			commandClass: CommandClasses.Battery,
			endpoint: 2,
			property: "FOO",
			value: "4",
		},
	];
	const requestedCC = CommandClasses.Basic;
	const expected = values.filter((t) => t.commandClass === requestedCC);

	for (const { value, ...valueId } of values) {
		valueDB.setValue(valueId, value);
	}

	const actual = valueDB.getValues(requestedCC);
	t.expect(actual.length).toBe(expected.length);
	t.expect(actual).toStrictEqual(expected);
});

test("getValues() should ignore values from another node", (t) => {
	const { valueDB } = setup();
	const values = [
		{
			nodeId: 2,
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "foo",
			value: "1",
		},
		{
			nodeId: 2,
			commandClass: CommandClasses.Battery,
			endpoint: 2,
			property: "foo",
			value: "2",
		},
		{
			nodeId: 1,
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "FOO",
			value: "3",
		},
		{
			nodeId: 1,
			commandClass: CommandClasses.Battery,
			endpoint: 2,
			property: "FOO",
			value: "4",
		},
	];
	const requestedCC = CommandClasses.Basic;
	const expected = values
		.filter((t) => t.commandClass === requestedCC && t.nodeId === 2)
		.map(({ nodeId, ...rest }) => rest);

	for (const { value, ...valueId } of values) {
		(valueDB as any)._db.set(JSON.stringify(valueId), value);
	}

	// we're bypassing the index, so we need to fix that
	valueDB["_index"] = valueDB["buildIndex"]();

	const actual = valueDB.getValues(requestedCC);
	t.expect(actual.length).toBe(expected.length);
	t.expect(actual).toStrictEqual(expected);
});

test("hasValue() -> should return false if no value is stored for the same combination of CC, endpoint and property", (t) => {
	const { valueDB } = setup();
	const tests = [
		{
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "foo",
			value: "1",
		},
		{
			commandClass: CommandClasses.Basic,
			endpoint: 2,
			property: "foo",
			value: "2",
		},
		{
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "FOO",
			value: "3",
		},
		{
			commandClass: CommandClasses.Basic,
			endpoint: 2,
			property: "FOO",
			value: "4",
		},
	];

	for (const { value, ...valueId } of tests) {
		t.expect(valueDB.hasValue(valueId)).toBe(false);
		valueDB.setValue(valueId, value);
		t.expect(valueDB.hasValue(valueId)).toBe(true);
	}
});

test("findValues() -> should return all values whose id matches the given predicate", (t) => {
	const { valueDB } = setup();
	const values = [
		{
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "foo",
			value: "1",
		},
		{
			commandClass: CommandClasses.Basic,
			endpoint: 2,
			property: "foo",
			value: "2",
		},
		{
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "FOO",
			value: "3",
		},
		{
			commandClass: CommandClasses.Basic,
			endpoint: 2,
			property: "FOO",
			value: "4",
		},
	];

	for (const { value, ...valueId } of values) {
		valueDB.setValue(valueId, value);
	}
	t.expect(valueDB.findValues((id) => id.endpoint === 2)).toStrictEqual(
		values.filter((v) => v.endpoint === 2),
	);
});

test("findValues() -> should ignore values from another node", (t) => {
	const { valueDB } = setup();
	const values = [
		{
			nodeId: 2,
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "foo",
			value: "1",
		},
		{
			nodeId: 2,
			commandClass: CommandClasses.Battery,
			endpoint: 2,
			property: "foo",
			value: "2",
		},
		{
			nodeId: 1,
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "FOO",
			value: "3",
		},
		{
			nodeId: 1,
			commandClass: CommandClasses.Battery,
			endpoint: 2,
			property: "FOO",
			value: "4",
		},
	];
	for (const { value, ...valueId } of values) {
		(valueDB as any)._db.set(JSON.stringify(valueId), value);
	}

	// we're bypassing the index, so we need to fix that
	valueDB["_index"] = valueDB["buildIndex"]();

	// The node has nodeID 2
	const { nodeId, ...expected } = values[1];
	t.expect(valueDB.findValues((id) => id.endpoint === 2)).toStrictEqual([
		expected,
	]);
});

test("Metadata is assigned to a specific combination of endpoint, property name (and property key)", (t) => {
	const { valueDB } = setup();
	const valueId: ValueID = {
		commandClass: 1,
		endpoint: 2,
		property: "3",
	};
	valueDB.setMetadata(valueId, ValueMetadata.Any);
	t.expect(valueDB.hasMetadata(valueId)).toBe(true);
	t.expect(valueDB.hasMetadata({ ...valueId, propertyKey: 4 })).toBe(false);
	t.expect(valueDB.getMetadata(valueId)).toBe(ValueMetadata.Any);
	t.expect(
		valueDB.getMetadata({ ...valueId, propertyKey: 4 }),
	).toBeUndefined();
});

test("Metadata is cleared together with the values", (t) => {
	const { valueDB } = setup();
	const valueId: ValueID = {
		commandClass: 1,
		endpoint: 2,
		property: "3",
	};
	valueDB.setMetadata(valueId, ValueMetadata.Any);
	valueDB.clear();
	t.expect(valueDB.hasMetadata(valueId)).toBe(false);
});

test("getAllMetadata() -> returns all metadata for a given CC", (t) => {
	const { valueDB } = setup();
	t.expect(valueDB.getAllMetadata(1).length).toBe(0);

	valueDB.setMetadata(
		{
			commandClass: 1,
			endpoint: 2,
			property: "3",
		},
		ValueMetadata.Any,
	);
	t.expect(valueDB.getAllMetadata(1).length).toBe(1);

	valueDB.setMetadata(
		{
			commandClass: 55,
			endpoint: 2,
			property: "3",
		},
		ValueMetadata.Any,
	);
	t.expect(valueDB.getAllMetadata(1).length).toBe(1);
	t.expect(valueDB.getAllMetadata(55).length).toBe(1);

	valueDB.setMetadata(
		{
			commandClass: 55,
			endpoint: 2,
			property: "5",
		},
		ValueMetadata.Any,
	);
	t.expect(valueDB.getAllMetadata(1).length).toBe(1);
	t.expect(valueDB.getAllMetadata(55).length).toBe(2);
});

test("getAllMetadata() -> should ignore values from another node", (t) => {
	const { valueDB } = setup();
	const metadata = [
		{
			nodeId: 2,
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "foo",
			meta: ValueMetadata.Any,
		},
		{
			nodeId: 2,
			commandClass: CommandClasses.Battery,
			endpoint: 2,
			property: "foo",
			meta: ValueMetadata.Any,
		},
		{
			nodeId: 1,
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "FOO",
			meta: ValueMetadata.Any,
		},
		{
			nodeId: 1,
			commandClass: CommandClasses.Battery,
			endpoint: 2,
			property: "FOO",
			meta: ValueMetadata.Any,
		},
	];
	const requestedCC = CommandClasses.Basic;
	const expected = metadata
		.filter((t) => t.commandClass === requestedCC && t.nodeId === 2)
		.map(({ nodeId, meta, ...rest }) => ({
			...rest,
			metadata: meta,
		}));

	for (const { meta, ...valueId } of metadata) {
		(valueDB as any)._metadata.set(JSON.stringify(valueId), meta);
	}

	// we're bypassing the index, so we need to fix that
	valueDB["_index"] = valueDB["buildIndex"]();

	const actual = valueDB.getAllMetadata(requestedCC);
	t.expect(actual.length).toBe(expected.length);
	t.expect(actual).toStrictEqual(expected);
});

test("updating dynamic metadata", (t) => {
	const { valueDB, onMetadataUpdated } = setup();

	valueDB.setMetadata(
		{
			commandClass: 1,
			endpoint: 2,
			property: "3",
		},
		ValueMetadata.Any,
	);

	// should emit the "metadata updated" event
	sinon.assert.called(onMetadataUpdated);
	const cbArg = onMetadataUpdated.getCall(0).args[0];

	// The callback arg should contain the CC
	t.expect(typeof cbArg).toBe("object");
	t.expect(cbArg.commandClass).toBe(1);

	// The callback arg should contain the endpoint
	t.expect(cbArg.endpoint).toBe(2);

	// The callback arg should contain the property
	t.expect(cbArg.property).toBe("3");

	// The callback arg should contain the new metadata
	t.expect(cbArg.metadata).toBe(ValueMetadata.Any);
});

test("findMetadata() -> should return all metadata whose id matches the given predicate", (t) => {
	const { valueDB } = setup();

	const metadata = [
		{
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "foo",
			meta: ValueMetadata.Any,
		},
		{
			commandClass: CommandClasses.Battery,
			endpoint: 2,
			property: "foo",
			meta: ValueMetadata.Any,
		},
		{
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "FOO",
			meta: ValueMetadata.Any,
		},
		{
			commandClass: CommandClasses.Battery,
			endpoint: 2,
			property: "FOO",
			meta: ValueMetadata.Any,
		},
	];

	for (const { meta, ...valueId } of metadata) {
		valueDB.setMetadata(valueId, meta);
	}

	const expected = metadata
		.filter((v) => v.endpoint === 2)
		.map(({ meta, ...rest }) => ({
			...rest,
			metadata: meta,
		}));

	t.expect(valueDB.findMetadata((id) => id.endpoint === 2)).toStrictEqual(
		expected,
	);
});

test("findMetadata() -> should ignore metadata from another node", (t) => {
	const { valueDB } = setup();

	const metadata = [
		{
			nodeId: 2,
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "foo",
			meta: ValueMetadata.Any,
		},
		{
			nodeId: 2,
			commandClass: CommandClasses.Battery,
			endpoint: 2,
			property: "foo",
			meta: ValueMetadata.Any,
		},
		{
			nodeId: 1,
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "FOO",
			meta: ValueMetadata.Any,
		},
		{
			nodeId: 1,
			commandClass: CommandClasses.Battery,
			endpoint: 2,
			property: "FOO",
			meta: ValueMetadata.Any,
		},
	];
	for (const { meta, ...valueId } of metadata) {
		(valueDB as any)._metadata.set(JSON.stringify(valueId), meta);
	}

	// we're bypassing the index, so we need to fix that
	valueDB["_index"] = valueDB["buildIndex"]();

	// The node has nodeID 2
	const expectedMeta = metadata[1];
	const expected = {
		...pick(expectedMeta, ["commandClass", "endpoint", "property"]),
		metadata: expectedMeta.meta,
	};
	t.expect(valueDB.findMetadata((id) => id.endpoint === 2)).toStrictEqual([
		expected,
	]);
});

{
	const invalidValueIDs = [
		// missing required properties
		{ commandClass: undefined, property: "test" },
		{ commandClass: 1, property: undefined },
		// wrong type
		{ commandClass: "1", property: 5, propertyKey: 7, endpoint: 1 },
		{ commandClass: 1, property: true, propertyKey: 7, endpoint: 1 },
		{ commandClass: 1, property: 5, propertyKey: false, endpoint: 1 },
		{ commandClass: 1, property: 5, propertyKey: 7, endpoint: "5" },
	];
	test("invalid value IDs should cause an error to be thrown -> getValue()", (t) => {
		const { valueDB } = setup();

		for (const valueId of invalidValueIDs) {
			assertZWaveError(t.expect, () => valueDB.getValue(valueId as any), {
				errorCode: ZWaveErrorCodes.Argument_Invalid,
			});
		}
	});

	test("invalid value IDs should cause an error to be thrown -> setValue()", (t) => {
		const { valueDB } = setup();

		for (const valueId of invalidValueIDs) {
			assertZWaveError(
				t.expect,
				() => valueDB.setValue(valueId as any, 0),
				{
					errorCode: ZWaveErrorCodes.Argument_Invalid,
				},
			);
		}
	});

	test("invalid value IDs should cause an error to be thrown -> hasValue()", (t) => {
		const { valueDB } = setup();

		for (const valueId of invalidValueIDs) {
			assertZWaveError(t.expect, () => valueDB.hasValue(valueId as any), {
				errorCode: ZWaveErrorCodes.Argument_Invalid,
			});
		}
	});

	test("invalid value IDs should cause an error to be thrown -> removeValue()", (t) => {
		const { valueDB } = setup();

		for (const valueId of invalidValueIDs) {
			assertZWaveError(
				t.expect,
				() => valueDB.removeValue(valueId as any),
				{
					errorCode: ZWaveErrorCodes.Argument_Invalid,
				},
			);
		}
	});

	test("invalid value IDs should cause an error to be thrown -> getMetadata()", (t) => {
		const { valueDB } = setup();

		for (const valueId of invalidValueIDs) {
			assertZWaveError(
				t.expect,
				() => valueDB.getMetadata(valueId as any),
				{
					errorCode: ZWaveErrorCodes.Argument_Invalid,
				},
			);
		}
	});

	test("invalid value IDs should cause an error to be thrown -> setMetadata()", (t) => {
		const { valueDB } = setup();

		for (const valueId of invalidValueIDs) {
			assertZWaveError(
				t.expect,
				() => valueDB.setMetadata(valueId as any, {} as any),
				{
					errorCode: ZWaveErrorCodes.Argument_Invalid,
				},
			);
		}
	});

	test("invalid value IDs should cause an error to be thrown -> hasMetadata()", (t) => {
		const { valueDB } = setup();

		for (const valueId of invalidValueIDs) {
			assertZWaveError(
				t.expect,
				() => valueDB.hasMetadata(valueId as any),
				{
					errorCode: ZWaveErrorCodes.Argument_Invalid,
				},
			);
		}
	});
}

{
	const invalidValueIDs = [
		// missing required properties
		{ commandClass: undefined, property: "test" },
		{ commandClass: 1, property: undefined },
		// wrong type
		{ commandClass: "1", property: 5, propertyKey: 7, endpoint: 1 },
		{ commandClass: 1, property: true, propertyKey: 7, endpoint: 1 },
		{ commandClass: 1, property: 5, propertyKey: false, endpoint: 1 },
		{ commandClass: 1, property: 5, propertyKey: 7, endpoint: "5" },
	];

	test(`invalid value IDs should be ignored by the setXYZ methods when the "noThrow" parameter is true -> setValue()`, (t) => {
		const { valueDB } = setup();
		for (const valueId of invalidValueIDs) {
			t.expect(() =>
				valueDB.setValue(valueId as any, 0, { noThrow: true }),
			).not.toThrow();
		}
	});

	test(`invalid value IDs should be ignored by the setXYZ methods when the "noThrow" parameter is true -> setMetadata()`, (t) => {
		const { valueDB } = setup();
		for (const valueId of invalidValueIDs) {
			t.expect(() =>
				valueDB.setMetadata(valueId as any, {} as any, {
					noThrow: true,
				}),
			).not.toThrow();
		}
	});
}

test("dbKeyToValueIdFast() -> should work correctly", (t) => {
	const tests: ({ nodeId: number } & ValueID)[] = [
		{
			nodeId: 1,
			commandClass: 32,
			endpoint: 3,
			property: "4",
			propertyKey: "5",
		},
		{
			nodeId: 2,
			commandClass: 33,
			endpoint: 7,
			property: "44",
			propertyKey: 6,
		},
		{
			nodeId: 3,
			commandClass: 37,
			endpoint: 11,
			property: 48,
			propertyKey: "8",
		},
		{
			nodeId: 4,
			commandClass: 38,
			endpoint: 17,
			property: 48,
			propertyKey: 9,
		},
		{ nodeId: 6, commandClass: 1, endpoint: 0, property: "c" },
	];

	for (const test of tests) {
		t.expect(dbKeyToValueIdFast(JSON.stringify(test))).toStrictEqual(test);
	}
});

test("keys that are invalid JSON should not cause a crash", (t) => {
	const valueDB = new ValueDB(
		30,
		new Map([
			[
				`{"nodeId":30,"commandClass":44,"endpoint<\u0011\u0000\u0000"property":"level","propertyKey":225}`,
				1,
			],
		]) as any,
		new Map([
			[
				`{"nodeId":30,"commandClass":44,"endpoint<\u0011\u0000\u0000"property":"level","propertyKey":225}`,
				`{"type":"number","readable":true,"writeable":true,"min":0,"max":255,"label":"Level (225)","valueChangeOptions":["transitionDuration"]}`,
			],
		]) as any,
	);

	t.expect(valueDB.getAllMetadata(44)).toStrictEqual([]);
	t.expect(valueDB["_index"].size).toBe(0);
});

test("valueEquals() -> should return true for primitive types with equal values", (t) => {
	t.expect(valueEquals(42, 42)).toBe(true);
	t.expect(valueEquals("hello", "hello")).toBe(true);
	t.expect(valueEquals(true, true)).toBe(true);
	t.expect(valueEquals(undefined, undefined)).toBe(true);
	t.expect(valueEquals(null, null)).toBe(true);
});

test("valueEquals() -> should return false for primitive types with different values", (t) => {
	t.expect(valueEquals(42, 43)).toBe(false);
	t.expect(valueEquals("hello", "world")).toBe(false);
	t.expect(valueEquals(true, false)).toBe(false);
	t.expect(valueEquals(undefined, null)).toBe(false);
});

test("valueEquals() -> should return true for equal BytesView values", (t) => {
	const a = new Uint8Array([1, 2, 3]);
	const b = new Uint8Array([1, 2, 3]);
	t.expect(valueEquals(a, b)).toBe(true);
});

test("valueEquals() -> should return false for different BytesView values", (t) => {
	const a = new Uint8Array([1, 2, 3]);
	const b = new Uint8Array([4, 5, 6]);
	t.expect(valueEquals(a, b)).toBe(false);
});

test("valueEquals() -> should return true for equal arrays", (t) => {
	t.expect(valueEquals([1, 2, 3], [1, 2, 3])).toBe(true);
	t.expect(valueEquals(["a", "b", "c"], ["a", "b", "c"])).toBe(true);
});

test("valueEquals() -> should return false for different arrays", (t) => {
	t.expect(valueEquals([1, 2, 3], [4, 5, 6])).toBe(false);
	t.expect(valueEquals(["a", "b", "c"], ["d", "e", "f"])).toBe(false);
	t.expect(valueEquals([1, 2, 3], [1, 2])).toBe(false);
});

test("valueEquals() -> should return true for equal objects", (t) => {
	t.expect(valueEquals({ a: 1, b: 2 }, { a: 1, b: 2 })).toBe(true);
	t.expect(valueEquals({ foo: "bar" }, { foo: "bar" })).toBe(true);
});

test("valueEquals() -> should return false for different objects", (t) => {
	t.expect(valueEquals({ a: 1, b: 2 }, { a: 1, b: 3 })).toBe(false);
	t.expect(valueEquals({ foo: "bar" }, { foo: "baz" })).toBe(false);
	t.expect(valueEquals({ a: 1, b: 2 }, { a: 1 })).toBe(false);
});

test("valueEquals() -> should return false for functions and symbols", (t) => {
	t.expect(
		valueEquals(
			() => {},
			() => {},
		),
	).toBe(false);
	t.expect(valueEquals(Symbol("a"), Symbol("a"))).toBe(false);
});

test("valueEquals() -> should return true for equal nested arrays", (t) => {
	t.expect(
		valueEquals([1, [2, 3], [4, [5, 6]]], [1, [2, 3], [4, [5, 6]]]),
	).toBe(true);
});

test("valueEquals() -> should return false for different nested arrays", (t) => {
	t.expect(
		valueEquals([1, [2, 3], [4, [5, 6]]], [1, [2, 3], [4, [5, 7]]]),
	).toBe(false);
	t.expect(valueEquals([1, [2, 3]], [1, [2, 3, 4]])).toBe(false);
});

// Tests für verschachtelte Objekte
test("valueEquals() -> should return true for equal nested objects", (t) => {
	t.expect(
		valueEquals(
			{ a: 1, b: { c: 2, d: { e: 3 } } },
			{
				a: 1,
				b: { c: 2, d: { e: 3 } },
			},
		),
	).toBe(true);
});

test("valueEquals() -> should return false for different nested objects", (t) => {
	t.expect(
		valueEquals(
			{ a: 1, b: { c: 2, d: { e: 3 } } },
			{ a: 1, b: { c: 2, d: { e: 4 } } },
		),
	).toBe(false);
	t.expect(
		valueEquals({ a: 1, b: { c: 2 } }, { a: 1, b: { c: 2, d: 3 } }),
	).toBe(false);
});

// Tests für den Vergleich von Werten unterschiedlicher Typen
test("valueEquals() -> should return false for values of different types", (t) => {
	t.expect(valueEquals(42, "42")).toBe(false);
	t.expect(valueEquals(true, 1)).toBe(false);
	t.expect(valueEquals(null, undefined)).toBe(false);
	t.expect(valueEquals({ a: 1 }, [1])).toBe(false);
	t.expect(valueEquals(new Uint8Array([1, 2, 3]), [1, 2, 3])).toBe(false);
});

function createValueDB(
	nodeId: number,
	values: Map<string, unknown>,
	metadata: Map<string, unknown>,
	useOwnKeys: boolean,
): ValueDB {
	const ownKeys = useOwnKeys
		? (indexDBsByNode([values as any, metadata as any]).get(nodeId)
			?? new Set<string>())
		: undefined;
	return new ValueDB(nodeId, values as any, metadata as any, ownKeys);
}

/** Returns every scan of the given CCs as one JSON string, so property order counts */
function scanAll(valueDB: ValueDB, ccs: number[]): string {
	return JSON.stringify({
		values: ccs.map((cc) => valueDB.getValues(cc)),
		metadata: ccs.map((cc) => valueDB.getAllMetadata(cc)),
		findValues: valueDB.findValues(() => true),
		findMetadata: valueDB.findMetadata(() => true),
		index: [...valueDB["_index"].keys()],
	});
}

const properties = (ids: ValueID[]) =>
	ids.map((id) => [id.property, id.propertyKey]);

test("removeValue() then setValue() moves the key to the end, unless the key still has metadata", (t) => {
	const { valueDB } = setup();
	const cc = CommandClasses.Basic;
	const a = { commandClass: cc, endpoint: 0, property: "a" };
	const b = { commandClass: cc, endpoint: 0, property: "b" };
	const c = { commandClass: cc, endpoint: 0, property: "c" };
	// Store a, b and c in this order
	valueDB.setValue(a, 1);
	valueDB.setValue(b, 2);
	valueDB.setValue(c, 3);

	// Remove a and set it again
	valueDB.removeValue(a);
	valueDB.setValue(a, 1);

	// Both scans return a last
	t.expect(properties(valueDB.getValues(cc))).toStrictEqual([
		["b", undefined],
		["c", undefined],
		["a", undefined],
	]);
	t.expect(properties(valueDB.findValues(() => true))).toStrictEqual([
		["b", undefined],
		["c", undefined],
		["a", undefined],
	]);

	// Give b metadata, then remove its value and set it again
	valueDB.setMetadata(b, ValueMetadata.Any);
	valueDB.removeValue(b);
	valueDB.setValue(b, 2);

	// The key of b keeps its slot because its metadata stayed in the DB
	t.expect(properties(valueDB.getValues(cc))).toStrictEqual([
		["b", undefined],
		["c", undefined],
		["a", undefined],
	]);

	// Store three interleaved Meter values, then remove value1 and set it again
	const meter = CommandClasses.Meter;
	const value1 = { commandClass: meter, property: "value", propertyKey: 1 };
	const value2 = { commandClass: meter, property: "value", propertyKey: 2 };
	const reset = { commandClass: meter, property: "reset" };
	valueDB.setValue(value1, 1);
	valueDB.setValue(value2, 2);
	valueDB.setValue(reset, false);
	valueDB.removeValue(value1);
	valueDB.setValue(value1, 1);

	// Only value1 moves to the end
	t.expect(properties(valueDB.getValues(meter))).toStrictEqual([
		["value", 2],
		["reset", undefined],
		["value", 1],
	]);
});

test("a metadata-only key keeps its slot at runtime and moves behind the keys with a value after a reload", (t) => {
	const values = new Map<string, unknown>();
	const metadata = new Map<string, unknown>();
	const valueDB = createValueDB(2, values, metadata, false);
	const cc = CommandClasses.Basic;
	const a = { commandClass: cc, endpoint: 0, property: "a" };
	const m = { commandClass: cc, endpoint: 0, property: "m" };
	const c = { commandClass: cc, endpoint: 0, property: "c" };
	// Add a value for a, metadata only for m and a value for c, then metadata for a and c
	valueDB.setValue(a, 1);
	valueDB.setMetadata(m, ValueMetadata.Any);
	valueDB.setValue(c, 3);
	valueDB.setMetadata(a, ValueMetadata.Any);
	valueDB.setMetadata(c, ValueMetadata.Any);

	// At runtime m stays between a and c
	t.expect(properties(valueDB.getAllMetadata(cc))).toStrictEqual([
		["a", undefined],
		["m", undefined],
		["c", undefined],
	]);

	// After a reload with or without ownKeys, m comes after a and c
	for (const useOwnKeys of [false, true]) {
		const reloaded = createValueDB(2, values, metadata, useOwnKeys);
		t.expect(properties(reloaded.getAllMetadata(cc))).toStrictEqual([
			["a", undefined],
			["c", undefined],
			["m", undefined],
		]);
		t.expect(properties(reloaded.findMetadata(() => true))).toStrictEqual([
			["a", undefined],
			["c", undefined],
			["m", undefined],
		]);
	}
});

test("scans after a reload with or without ownKeys return the same results as before the reload", (t) => {
	const values = new Map<string, unknown>();
	const metadata = new Map<string, unknown>();
	const valueDB = createValueDB(2, values, metadata, false);
	const ccs = [CommandClasses.Basic, CommandClasses.Meter, 0x70];
	// Fill the DB with values and metadata of three CCs, then remove one value and add another
	for (let i = 0; i < 12; i++) {
		const valueId: ValueID = {
			commandClass: ccs[i % 3],
			endpoint: i % 2,
			property: i % 4 === 0 ? i : `p${i}`,
		};
		if (i % 5 === 0) valueId.propertyKey = i % 2 ? "k" : 0;
		valueDB.setValue(valueId, i);
		if (i % 3 !== 1) valueDB.setMetadata(valueId, ValueMetadata.Any);
	}
	valueDB.removeValue({ commandClass: ccs[1], endpoint: 1, property: "p1" });
	valueDB.setValue({ commandClass: ccs[0], endpoint: 1, property: "new" }, 1);

	// Both reloaded instances return the scans of the original instance
	const expected = scanAll(valueDB, ccs);
	t.expect(scanAll(createValueDB(2, values, metadata, true), ccs)).toBe(
		expected,
	);
	t.expect(scanAll(createValueDB(2, values, metadata, false), ccs)).toBe(
		expected,
	);
});

test("with an empty ownKeys set, scans return nothing even if the DBs hold keys of the node", (t) => {
	const values = new Map<string, unknown>();
	const metadata = new Map<string, unknown>();
	// Write a value and metadata of node 2
	const writer = createValueDB(2, values, metadata, false);
	const id = { commandClass: CommandClasses.Basic, property: "a" };
	writer.setValue(id, 1);
	writer.setMetadata(id, ValueMetadata.Any);

	// Load node 2 with an empty ownKeys set
	const valueDB = new ValueDB(2, values as any, metadata as any, new Set());

	// No scan finds the key and the index is empty
	t.expect(valueDB.getValues(CommandClasses.Basic)).toStrictEqual([]);
	t.expect(valueDB.getAllMetadata(CommandClasses.Basic)).toStrictEqual([]);
	t.expect(valueDB.findValues(() => true)).toStrictEqual([]);
	t.expect(valueDB.findMetadata(() => true)).toStrictEqual([]);
	t.expect(valueDB["_index"].size).toBe(0);
});

test("scans ignore keys of other nodes with the same CC, endpoint and property", (t) => {
	const values = new Map<string, unknown>();
	const metadata = new Map<string, unknown>();
	// Store the same value ID for nodes 1, 2, 12 and 22
	for (const nodeId of [1, 2, 22, 12]) {
		const key = JSON.stringify({
			nodeId,
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "currentValue",
		});
		values.set(key, nodeId);
		metadata.set(key, ValueMetadata.Any);
	}
	const expected = [
		{
			commandClass: CommandClasses.Basic,
			endpoint: 0,
			property: "currentValue",
		},
	];

	// Every scan of node 2 returns only its own entry, with or without ownKeys
	for (const useOwnKeys of [false, true]) {
		const valueDB = createValueDB(2, values, metadata, useOwnKeys);
		t.expect(valueDB.getValues(CommandClasses.Basic)).toStrictEqual([
			{ ...expected[0], value: 2 },
		]);
		t.expect(valueDB.findValues(() => true)).toStrictEqual([
			{ ...expected[0], value: 2 },
		]);
		t.expect(valueDB.getAllMetadata(CommandClasses.Basic)).toStrictEqual([
			{ ...expected[0], metadata: ValueMetadata.Any },
		]);
		t.expect(valueDB.findMetadata(() => true)).toStrictEqual([
			{ ...expected[0], metadata: ValueMetadata.Any },
		]);
	}
});

test("scans skip a key that was deleted from the DB directly, and setValue() puts it back in its old slot", (t) => {
	const values = new Map<string, unknown>();
	const metadata = new Map<string, unknown>();
	const valueDB = createValueDB(2, values, metadata, false);
	const cc = CommandClasses.Basic;
	const a = { commandClass: cc, endpoint: 0, property: "a" };
	const b = { commandClass: cc, endpoint: 0, property: "b" };
	const c = { commandClass: cc, endpoint: 0, property: "c" };
	// Store a, b and c with metadata and a Meter value without metadata
	for (const id of [a, b, c]) valueDB.setMetadata(id, ValueMetadata.Any);
	valueDB.setValue(a, 1);
	valueDB.setValue(b, 2);
	valueDB.setValue(c, 3);
	valueDB.setValue({ commandClass: CommandClasses.Meter, property: "v" }, 4);
	t.expect(valueDB.getAllMetadata(CommandClasses.Meter)).toStrictEqual([]);

	// Delete the value of b from the value DB directly
	const keyB = JSON.stringify({ nodeId: 2, ...b });
	values.delete(keyB);

	// The value scans skip b
	t.expect(properties(valueDB.getValues(cc))).toStrictEqual([
		["a", undefined],
		["c", undefined],
	]);
	t.expect(properties(valueDB.findValues(() => true))).toStrictEqual([
		["a", undefined],
		["c", undefined],
		["v", undefined],
	]);

	// Delete the metadata of b from the metadata DB directly
	metadata.delete(keyB);

	// The metadata scans skip b
	t.expect(properties(valueDB.getAllMetadata(cc))).toStrictEqual([
		["a", undefined],
		["c", undefined],
	]);
	t.expect(properties(valueDB.findMetadata(() => true))).toStrictEqual([
		["a", undefined],
		["c", undefined],
	]);

	// Set b again
	valueDB.setValue(b, 2);

	// The value scan returns b between a and c again
	t.expect(properties(valueDB.getValues(cc))).toStrictEqual([
		["a", undefined],
		["b", undefined],
		["c", undefined],
	]);
});

test("scans return new objects in a fixed property order, with a propertyKey only where the key has one", (t) => {
	const { valueDB } = setup();
	const cc = CommandClasses.Basic;
	// Store a without a property key and b with one
	valueDB.setValue({ commandClass: cc, property: "a" }, 1);
	valueDB.setValue({ commandClass: cc, property: "b", propertyKey: 0 }, 2);
	valueDB.setMetadata({ commandClass: cc, property: "a" }, ValueMetadata.Any);

	// Results list their properties in a fixed order and have propertyKey only for b
	const values = valueDB.getValues(cc);
	t.expect(Object.keys(values[0])).toStrictEqual([
		"commandClass",
		"endpoint",
		"property",
		"value",
	]);
	t.expect(Object.keys(values[1])).toStrictEqual([
		"commandClass",
		"endpoint",
		"property",
		"propertyKey",
		"value",
	]);
	t.expect(Object.keys(valueDB.getAllMetadata(cc)[0])).toStrictEqual([
		"commandClass",
		"endpoint",
		"property",
		"metadata",
	]);
	t.expect(Object.keys(valueDB.findValues(() => true)[1])).toStrictEqual([
		"commandClass",
		"endpoint",
		"property",
		"propertyKey",
		"value",
	]);

	// Change returned objects and the predicate arguments
	values[0].property = "changed";
	(values[1] as any).endpoint = 5;
	const mutated = valueDB.findValues((id) => {
		id.property = "changed";
		return true;
	});

	// The find results keep the changes the predicate made
	t.expect(mutated.map((v) => v.property)).toStrictEqual([
		"changed",
		"changed",
	]);
	const mutatedMeta = valueDB.findMetadata((id) => {
		id.endpoint = 7;
		return true;
	});
	t.expect(mutatedMeta[0].endpoint).toBe(7);

	// Later scans are unaffected by those changes
	const expected = JSON.stringify([
		{ commandClass: cc, endpoint: 0, property: "a", value: 1 },
		{
			commandClass: cc,
			endpoint: 0,
			property: "b",
			propertyKey: 0,
			value: 2,
		},
	]);
	t.expect(JSON.stringify(valueDB.getValues(cc))).toBe(expected);
	t.expect(JSON.stringify(valueDB.findValues(() => true))).toBe(expected);
	t.expect(valueDB.getAllMetadata(cc)[0].endpoint).toBe(0);
});

test("keys with a CC that is not an integer are found under that CC", (t) => {
	const values = new Map<string, unknown>();
	const metadata = new Map<string, unknown>();
	// Write keys with the CCs 37.5 and 1e-7 directly to the DBs
	for (const cc of ["37.5", "1e-7"]) {
		const key = `{"nodeId":2,"commandClass":${cc},"endpoint":0,"property":"currentValue"}`;
		values.set(key, 1);
		metadata.set(key, ValueMetadata.Any);
	}

	// The scans of each CC find its key, and getValues() finds nothing for CC 37 and CC 0
	for (const useOwnKeys of [false, true]) {
		const valueDB = createValueDB(2, values, metadata, useOwnKeys);
		for (const cc of [37.5, 1e-7]) {
			t.expect(valueDB.getValues(cc)).toStrictEqual([
				{
					commandClass: cc,
					endpoint: 0,
					property: "currentValue",
					value: 1,
				},
			]);
			t.expect(valueDB.getAllMetadata(cc)).toStrictEqual([
				{
					commandClass: cc,
					endpoint: 0,
					property: "currentValue",
					metadata: ValueMetadata.Any,
				},
			]);
		}
		t.expect(valueDB.getValues(37)).toStrictEqual([]);
		t.expect(valueDB.getValues(0)).toStrictEqual([]);
	}
});

test("properties and property keys with escaped characters come back unescaped after a reload", (t) => {
	const values = new Map<string, unknown>();
	const metadata = new Map<string, unknown>();
	const ids: ValueID[] = [
		{ commandClass: 37, endpoint: 0, property: 'k"x' },
		{
			commandClass: 37,
			endpoint: 0,
			property: "a\\b",
			propertyKey: "line\nbreak",
		},
		{ commandClass: 37, endpoint: 0, property: ',"commandClass":38,' },
	];
	// Store a value for each ID
	const valueDB = createValueDB(2, values, metadata, false);
	ids.forEach((id, i) => valueDB.setValue(id, i));

	// After a reload, getValues() returns the original IDs and getValue() finds each of them
	for (const useOwnKeys of [false, true]) {
		const reloaded = createValueDB(2, values, metadata, useOwnKeys);
		const result = reloaded.getValues(37);
		t.expect(result).toStrictEqual(
			ids.map((id, value) => ({ ...id, value })),
		);
		for (const { value, ...id } of result) {
			t.expect(reloaded.getValue(id)).toBe(value);
		}
		// The property that contains `"commandClass":38` is not found under CC 38
		t.expect(reloaded.getValues(38)).toStrictEqual([]);
	}
});

test("keys that are not written by valueIdToDBKey appear in no scan and are deleted by clear()", (t) => {
	// `damaged` holds keys of node 30 that valueIdToDBKey never writes
	const damaged = [
		`{"nodeId":30,"commandClass":37x,"endpoint":0,"property":"currentValue"}`,
		`{"nodeId":30,"commandClass": 37,"endpoint":0,"property":"currentValue"}`,
		`{"nodeId":30,"commandClass":037,"endpoint":0,"property":"currentValue"}`,
		`{"nodeId":30,"commandClass":37,"endpoint":0,"property":"currentValue","propertyKey":1}x`,
		`{"nodeId":30,"commandClass":37,"endpoint":0,"property":null}`,
		`{"nodeId":30,"commandClass":37,"endpoint<\u0011\u0000"property":"x"}`,
		`{"nodeId":30,"commandClass":37,"endpoint":0,"prop`,
	];
	// `indexDBsByNode` reads the node ID with parseInt, so only ownKeys contains `damagedNodeId`
	const damagedNodeId = `{"nodeId":30x,"commandClass":37,"endpoint":0,"property":"currentValue"}`;
	const valid = `{"nodeId":30,"commandClass":37,"endpoint":0,"property":"currentValue"}`;

	for (const useOwnKeys of [false, true]) {
		// Store a value and metadata for every key
		const keys = [...damaged, damagedNodeId, valid];
		const values = new Map<string, unknown>(keys.map((k) => [k, 1]));
		const metadata = new Map<string, unknown>(
			keys.map((k) => [k, ValueMetadata.Any]),
		);
		const valueDB = createValueDB(30, values, metadata, useOwnKeys);
		const onValueRemoved = sinon.spy();
		const onMetadataUpdated = sinon.spy();
		valueDB.on("value removed", onValueRemoved);
		valueDB.on("metadata updated", onMetadataUpdated);

		// The scans return only the valid key, and the DBs still hold every key
		const validResult = {
			commandClass: 37,
			endpoint: 0,
			property: "currentValue",
		};
		t.expect(valueDB.getValues(37)).toStrictEqual([
			{ ...validResult, value: 1 },
		]);
		t.expect(valueDB.getAllMetadata(37)).toStrictEqual([
			{ ...validResult, metadata: ValueMetadata.Any },
		]);
		t.expect(valueDB.findValues(() => true)).toStrictEqual([
			{ ...validResult, value: 1 },
		]);
		t.expect(valueDB.findMetadata(() => true)).toStrictEqual([
			{ ...validResult, metadata: ValueMetadata.Any },
		]);
		t.expect(valueDB.getValues(NaN)).toStrictEqual([]);
		t.expect(valueDB["_index"].size).toBe(1);
		for (const key of keys) {
			t.expect(values.has(key)).toBe(true);
			t.expect(metadata.has(key)).toBe(true);
		}

		// Clear the value DB
		valueDB.clear();

		// Every key the value DB read for node 30 is gone, and only the valid key caused events
		const deleted = useOwnKeys ? keys : [...damaged, valid];
		for (const key of deleted) {
			t.expect(values.has(key), key).toBe(false);
			t.expect(metadata.has(key), key).toBe(false);
		}
		t.expect(values.has(damagedNodeId)).toBe(!useOwnKeys);
		t.expect(onValueRemoved.getCalls().map((c) => c.args[0])).toStrictEqual(
			[{ ...validResult, prevValue: 1 }],
		);
		t.expect(
			onMetadataUpdated.getCalls().map((c) => c.args[0]),
		).toStrictEqual([{ ...validResult, metadata: undefined }]);
		t.expect(valueDB["_index"].size).toBe(0);
	}
});

test("a value with a NaN property is found by getValue() but by no scan", (t) => {
	const values = new Map<string, unknown>();
	const metadata = new Map<string, unknown>();
	const valueDB = createValueDB(2, values, metadata, false);
	// Store a value and metadata with the property NaN
	const id = { commandClass: 37, endpoint: 0, property: NaN };
	valueDB.setValue(id, 1);
	valueDB.setMetadata(id, ValueMetadata.Any);

	// The live instance and both reloads find it by ID, but no scan returns it
	const dbs = [
		valueDB,
		createValueDB(2, values, metadata, false),
		createValueDB(2, values, metadata, true),
	];
	for (const db of dbs) {
		t.expect(db.getValue(id)).toBe(1);
		t.expect(db.getValue({ ...id, property: Infinity })).toBe(1);
		t.expect(db.getMetadata(id)).toBe(ValueMetadata.Any);
		t.expect(db.getValues(37)).toStrictEqual([]);
		t.expect(db.getAllMetadata(37)).toStrictEqual([]);
		t.expect(db.findValues(() => true)).toStrictEqual([]);
		t.expect(db.findMetadata(() => true)).toStrictEqual([]);
		t.expect(db["_index"].size).toBe(0);
	}
});

test("clear() emits its events in index order and deletes values with a NaN property", (t) => {
	const { valueDB, onValueRemoved, onMetadataUpdated } = setup();
	const events: unknown[] = [];
	valueDB.on("value removed", (arg) => events.push(["value removed", arg]));
	valueDB.on("metadata updated", (arg) =>
		events.push(["metadata updated", arg]),
	);
	const cc = CommandClasses.Basic;
	const a = { commandClass: cc, endpoint: 0, property: "a" };
	const b = { commandClass: cc, endpoint: 1, property: "b", propertyKey: 0 };
	const c = { commandClass: cc, endpoint: 0, property: "c" };
	const nan = { commandClass: cc, endpoint: 0, property: NaN };
	const cc0 = { commandClass: 0, endpoint: 0, property: "z" };
	// Fill the DB in a known order, then forget the events of the setup
	valueDB.setValue(a, 1);
	valueDB.setMetadata(b, ValueMetadata.Any);
	valueDB.setValue(c, 3);
	valueDB.setMetadata(a, ValueMetadata.Any);
	valueDB.setValue(nan, 4);
	valueDB.setValue(cc0, 5);
	events.length = 0;
	onValueRemoved.resetHistory();
	onMetadataUpdated.resetHistory();

	valueDB.clear();

	// The events follow the index order and skip the NaN value
	t.expect(JSON.stringify(events)).toBe(
		JSON.stringify([
			["value removed", { ...a, prevValue: 1 }],
			["metadata updated", { ...a, metadata: undefined }],
			["metadata updated", { ...b, metadata: undefined }],
			["value removed", { ...c, prevValue: 3 }],
			["value removed", { ...cc0, prevValue: 5 }],
		]),
	);

	// Both DBs are empty, including the NaN value
	t.expect(valueDB["_index"].size).toBe(0);
	t.expect(valueDB.getValue(nan)).toBeUndefined();
	t.expect(valueDB["_db"].size).toBe(0);
	t.expect(valueDB["_metadata"].size).toBe(0);
});

test("getValues() and getAllMetadata() with a filter return only the entries of that endpoint and property", (t) => {
	const { valueDB } = setup();
	const cc = CommandClasses.Basic;
	// Store values and metadata on endpoints 0 and 2 of two CCs
	const ids = [
		{ commandClass: cc, endpoint: 0, property: "foo" },
		{ commandClass: cc, endpoint: 2, property: "foo" },
		{ commandClass: cc, endpoint: 0, property: "FOO" },
		{ commandClass: CommandClasses.Battery, endpoint: 2, property: "FOO" },
	];
	ids.forEach((id, i) => {
		valueDB.setValue(id, i);
		valueDB.setMetadata(id, ValueMetadata.Any);
	});

	// A filter by endpoint returns only the entries of that endpoint and CC
	t.expect(properties(valueDB.getValues(cc, { endpoint: 0 }))).toStrictEqual([
		["foo", undefined],
		["FOO", undefined],
	]);
	t.expect(valueDB.getValues(cc, { endpoint: 2 })).toStrictEqual([
		{ ...ids[1], value: 1 },
	]);
	t.expect(valueDB.getAllMetadata(cc, { endpoint: 2 })).toStrictEqual([
		{ ...ids[1], metadata: ValueMetadata.Any },
	]);
	// A filter by endpoint and property matches the property case-sensitively
	t.expect(
		properties(
			valueDB.getAllMetadata(cc, { endpoint: 0, property: "FOO" }),
		),
	).toStrictEqual([["FOO", undefined]]);

	// Without a filter, getValues() returns every endpoint
	t.expect(valueDB.getValues(cc).map((v) => v.endpoint)).toStrictEqual([
		0, 2, 0,
	]);
	// An undefined endpoint from a JavaScript caller filters by endpoint 0
	t.expect(
		properties(valueDB.getValues(cc, { endpoint: undefined as any })),
	).toStrictEqual([
		["foo", undefined],
		["FOO", undefined],
	]);
});

test("a filter by property keeps the order of interleaved properties", (t) => {
	const { valueDB } = setup();
	const cc = CommandClasses.Meter;
	// Store values and metadata whose properties alternate between value and reset
	const ids = [
		{
			commandClass: cc,
			endpoint: 0,
			property: "value",
			propertyKey: 66049,
		},
		{ commandClass: cc, endpoint: 0, property: "reset", propertyKey: 1 },
		{
			commandClass: cc,
			endpoint: 0,
			property: "value",
			propertyKey: 66561,
		},
		{
			commandClass: cc,
			endpoint: 1,
			property: "value",
			propertyKey: 66049,
		},
	];
	ids.forEach((id, i) => {
		valueDB.setValue(id, i);
		valueDB.setMetadata(id, ValueMetadata.Any);
	});

	// Filters by endpoint and by property keep the insertion order
	t.expect(properties(valueDB.getValues(cc, { endpoint: 0 }))).toStrictEqual([
		["value", 66049],
		["reset", 1],
		["value", 66561],
	]);
	const valueFilter = { endpoint: 0, property: "value" };
	t.expect(properties(valueDB.getValues(cc, valueFilter))).toStrictEqual([
		["value", 66049],
		["value", 66561],
	]);
	t.expect(properties(valueDB.getAllMetadata(cc, valueFilter))).toStrictEqual(
		[
			["value", 66049],
			["value", 66561],
		],
	);

	// A key that loses its value and its metadata moves to the end of the filtered result
	valueDB.setMetadata(ids[0], undefined);
	valueDB.removeValue(ids[0]);
	valueDB.setValue(ids[0], 0);
	t.expect(properties(valueDB.getValues(cc, valueFilter))).toStrictEqual([
		["value", 66561],
		["value", 66049],
	]);

	// A key that keeps its metadata keeps its slot
	valueDB.removeValue(ids[2]);
	valueDB.setValue(ids[2], 2);
	t.expect(properties(valueDB.getValues(cc, valueFilter))).toStrictEqual([
		["value", 66561],
		["value", 66049],
	]);
});

test("a filter compares endpoint and property with === and leaves the index unchanged", (t) => {
	const { valueDB } = setup();
	const cc = CommandClasses.Configuration;
	// Store values for the properties 1 and "1", with metadata only for 1
	const numeric = { commandClass: cc, endpoint: 0, property: 1 };
	const text = { commandClass: cc, endpoint: 0, property: "1" };
	valueDB.setValue(numeric, "number");
	valueDB.setValue(text, "string");
	valueDB.setMetadata(numeric, ValueMetadata.Any);

	// The number and the string select different entries, and a string endpoint matches nothing
	t.expect(valueDB.getValues(cc, { endpoint: 0, property: 1 })).toStrictEqual(
		[{ ...numeric, value: "number" }],
	);
	t.expect(
		valueDB.getValues(cc, { endpoint: 0, property: "1" }),
	).toStrictEqual([{ ...text, value: "string" }]);
	t.expect(
		valueDB.getAllMetadata(cc, { endpoint: 0, property: "1" }),
	).toStrictEqual([]);
	t.expect(valueDB.getValues(cc, { endpoint: "0" as any })).toStrictEqual([]);

	// Filters that match nothing return an empty list and leave the index unchanged
	const before = JSON.stringify([...valueDB["_index"].entries()]);
	t.expect(
		valueDB.getValues(CommandClasses.Meter, { endpoint: 0 }),
	).toStrictEqual([]);
	t.expect(
		valueDB.getAllMetadata(CommandClasses.Meter, { endpoint: 0 }),
	).toStrictEqual([]);
	t.expect(valueDB.getValues(cc, { endpoint: 3 })).toStrictEqual([]);
	t.expect(
		valueDB.getValues(cc, { endpoint: 0, property: "unknown" }),
	).toStrictEqual([]);
	t.expect(valueDB["_index"].ofCC(CommandClasses.Meter)).toBeUndefined();
	t.expect(JSON.stringify([...valueDB["_index"].entries()])).toBe(before);
});

test("filtered scans ignore other nodes and keys that were deleted from the DB directly", (t) => {
	const values = new Map<string, unknown>();
	const metadata = new Map<string, unknown>();
	// Store the same value ID for nodes 1, 2 and 22
	for (const nodeId of [1, 2, 22]) {
		const key = JSON.stringify({
			nodeId,
			commandClass: CommandClasses.Basic,
			endpoint: 1,
			property: "currentValue",
		});
		values.set(key, nodeId);
		metadata.set(key, ValueMetadata.Any);
	}
	const filter = { endpoint: 1, property: "currentValue" };

	// Filtered scans of node 2 return only its own entry, with or without ownKeys
	for (const useOwnKeys of [false, true]) {
		const valueDB = createValueDB(2, values, metadata, useOwnKeys);
		t.expect(valueDB.getValues(CommandClasses.Basic, filter)).toStrictEqual(
			[
				{
					commandClass: CommandClasses.Basic,
					endpoint: 1,
					property: "currentValue",
					value: 2,
				},
			],
		);
		t.expect(
			valueDB.getAllMetadata(CommandClasses.Basic, filter),
		).toHaveLength(1);
	}

	// Load node 2, then delete its value from the value DB directly
	const valueDB = createValueDB(2, values, metadata, true);
	const key = JSON.stringify({
		nodeId: 2,
		commandClass: CommandClasses.Basic,
		...filter,
	});
	values.delete(key);

	// getValues() skips the key and getAllMetadata() still finds its metadata
	t.expect(valueDB.getValues(CommandClasses.Basic, filter)).toStrictEqual([]);
	t.expect(valueDB.getAllMetadata(CommandClasses.Basic, filter)).toHaveLength(
		1,
	);

	// After the metadata is deleted directly as well, getAllMetadata() skips the key
	metadata.delete(key);
	t.expect(
		valueDB.getAllMetadata(CommandClasses.Basic, filter),
	).toStrictEqual([]);
});

/** Returns a seeded random number generator for values in [0, 1) */
function mulberry32(seed: number): () => number {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
		return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
	};
}

test("filtered scans equal findValues() and findMetadata() after random operations", (t) => {
	const ccs = [CommandClasses.Basic, CommandClasses.Meter, 0x70];
	const endpoints = [0, 1, 2];
	const props: (string | number)[] = [1, "1", "value", "reset"];
	const propertyKeys = [undefined, 0, "k"];

	for (let seed = 1; seed <= 6; seed++) {
		const random = mulberry32(seed);
		const pick = <T>(list: readonly T[]): T =>
			list[Math.floor(random() * list.length)];
		const values = new Map<string, unknown>();
		const metadata = new Map<string, unknown>();
		let valueDB = createValueDB(2, values, metadata, false);

		// `check` compares every filter of every CC with findValues() and findMetadata() using the same condition
		const check = (step: number) => {
			for (const cc of ccs) {
				for (const endpoint of endpoints) {
					for (const property of [undefined, ...props]) {
						const matches = (id: ValueID) =>
							id.commandClass === cc
							&& id.endpoint === endpoint
							&& (property === undefined
								|| id.property === property);
						const filter =
							property === undefined
								? { endpoint }
								: { endpoint, property };
						const label = `seed ${seed}, step ${step}, ${cc}/${endpoint}/${property}`;
						t.expect(
							JSON.stringify(valueDB.getValues(cc, filter)),
							label,
						).toBe(JSON.stringify(valueDB.findValues(matches)));
						t.expect(
							JSON.stringify(valueDB.getAllMetadata(cc, filter)),
							label,
						).toBe(JSON.stringify(valueDB.findMetadata(matches)));
					}
				}
				// The scans without a filter equal the find results for the CC
				const label = `seed ${seed}, step ${step}, ${cc}`;
				t.expect(JSON.stringify(valueDB.getValues(cc)), label).toBe(
					JSON.stringify(
						valueDB.findValues((id) => id.commandClass === cc),
					),
				);
				t.expect(
					JSON.stringify(valueDB.getAllMetadata(cc)),
					label,
				).toBe(
					JSON.stringify(
						valueDB.findMetadata((id) => id.commandClass === cc),
					),
				);
			}
		};

		// Apply random sets, removes, clears and reloads, and check after each step
		for (let step = 0; step < 200; step++) {
			const valueId: ValueID = {
				commandClass: pick(ccs),
				endpoint: pick(endpoints),
				property: pick(props),
			};
			const propertyKey = pick(propertyKeys);
			if (propertyKey !== undefined) valueId.propertyKey = propertyKey;

			const op = random();
			if (op < 0.35) {
				valueDB.setValue(valueId, step);
			} else if (op < 0.6) {
				valueDB.setMetadata(valueId, { ...ValueMetadata.Any, step });
			} else if (op < 0.8) {
				valueDB.removeValue(valueId);
			} else if (op < 0.97) {
				valueDB.setMetadata(valueId, undefined);
			} else if (op < 0.985) {
				valueDB.clear();
			} else {
				valueDB = createValueDB(2, values, metadata, random() < 0.5);
			}
			check(step);
		}
	}
});
