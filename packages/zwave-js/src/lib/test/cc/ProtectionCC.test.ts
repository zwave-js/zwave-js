import {
	CommandClass,
	InvalidCC,
	LocalProtectionState,
	ProtectionCCReport,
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
