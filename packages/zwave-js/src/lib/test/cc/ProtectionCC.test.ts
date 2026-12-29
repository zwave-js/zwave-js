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

test("the Report command should only ignore the RF state when it is reserved", async (t) => {
	const cc = (await parseReport(
		LocalProtectionState.NoOperationPossible,
		0x03,
	)) as ProtectionCCReport;
	t.expect(cc.constructor).toBe(ProtectionCCReport);
	t.expect(cc.local).toBe(LocalProtectionState.NoOperationPossible);
	t.expect(cc.rf).toBeUndefined();
});

test("the Report command should reject reserved local states during parsing", async (t) => {
	const cc = await parseReport(0x03, RFProtectionState.Unprotected);
	t.expect(cc).toBeInstanceOf(InvalidCC);
});
