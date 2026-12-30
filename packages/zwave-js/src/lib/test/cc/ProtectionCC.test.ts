import {
	CommandClass,
	InvalidCC,
	LocalProtectionState,
	ProtectionCCReport,
	ProtectionCCSupportedReport,
	ProtectionCommand,
	RFProtectionState,
} from "@zwave-js/cc";
import { CommandClasses } from "@zwave-js/core";
import { test } from "vitest";

function parseReport(...payload: number[]): Promise<CommandClass> {
	return CommandClass.parse(
		Uint8Array.from([
			CommandClasses.Protection,
			ProtectionCommand.Report,
			...payload,
		]),
		{ sourceNodeId: 2 } as any,
	);
}

test("the Report command should be deserialized correctly", async (t) => {
	const cc = (await parseReport(
		LocalProtectionState.NoOperationPossible,
		RFProtectionState.NoControl,
	)) as ProtectionCCReport;
	t.expect(cc.constructor).toBe(ProtectionCCReport);
	t.expect(cc.local).toBe(LocalProtectionState.NoOperationPossible);
	t.expect(cc.rf).toBe(RFProtectionState.NoControl);
});

test("the Report command should be deserialized correctly without the RF state", async (t) => {
	const cc = (await parseReport(
		LocalProtectionState.NoOperationPossible,
	)) as ProtectionCCReport;
	t.expect(cc.constructor).toBe(ProtectionCCReport);
	t.expect(cc.local).toBe(LocalProtectionState.NoOperationPossible);
	t.expect(cc.rf).toBeUndefined();
});

test("the Report command should be rejected when the local state is reserved", async (t) => {
	const cc = await parseReport(0x03, RFProtectionState.Unprotected);
	t.expect(cc).toBeInstanceOf(InvalidCC);
});

test("the Report command should be rejected when the RF state is reserved", async (t) => {
	const cc = await parseReport(
		LocalProtectionState.NoOperationPossible,
		0x03,
	);
	t.expect(cc).toBeInstanceOf(InvalidCC);
});

test("the SupportedReport command should ignore reserved bits", async (t) => {
	const cc = (await CommandClass.parse(
		Uint8Array.from([
			CommandClasses.Protection,
			ProtectionCommand.SupportedReport,
			0, // flags
			0b1111_1101, // local states 0 and 2, reserved states 3 to 7
			0xff, // reserved local states 8 to 15
			0b1111_1011, // RF states 0 and 1, reserved states 3 to 7
			0xff, // reserved RF states 8 to 15
		]),
		{ sourceNodeId: 2 } as any,
	)) as ProtectionCCSupportedReport;
	t.expect(cc.constructor).toBe(ProtectionCCSupportedReport);
	t.expect(cc.supportedLocalStates).toStrictEqual([
		LocalProtectionState.Unprotected,
		LocalProtectionState.NoOperationPossible,
	]);
	t.expect(cc.supportedRFStates).toStrictEqual([
		RFProtectionState.Unprotected,
		RFProtectionState.NoControl,
	]);
});
