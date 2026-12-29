import {
	CommandClass,
	InvalidCC,
	LocalProtectionState,
	ProtectionCCReport,
	ProtectionCommand,
	RFProtectionState,
} from "@zwave-js/cc";
import {
	CommandClasses,
	ZWaveErrorCodes,
	assertZWaveError,
} from "@zwave-js/core";
import { createTestingHost } from "@zwave-js/host";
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

test("the Report command should be rejected when the RF state is reserved", async (t) => {
	const cc = await parseReport(
		LocalProtectionState.NoOperationPossible,
		0x03,
	);
	const host = { ...createTestingHost(), getSupportedCCVersion: () => 2 };
	assertZWaveError(t.expect, () => cc.persistValues(host), {
		errorCode: ZWaveErrorCodes.PacketFormat_InvalidPayload,
	});
	t.expect(
		host.getValueDB(2).getValue({
			commandClass: CommandClasses.Protection,
			property: "local",
		}),
	).toBeUndefined();
});

test("the Report command of a V1 node should be accepted with additional data", async (t) => {
	const cc = await parseReport(
		LocalProtectionState.NoOperationPossible,
		0x03,
	);
	const host = { ...createTestingHost(), getSupportedCCVersion: () => 1 };
	t.expect(cc.persistValues(host)).toBe(true);
});

test("the Report command should reject reserved local states during parsing", async (t) => {
	const cc = await parseReport(0x03, RFProtectionState.Unprotected);
	t.expect(cc).toBeInstanceOf(InvalidCC);
});
