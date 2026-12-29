import {
	CommandClass,
	InvalidCC,
	UserCodeCCExtendedUserCodeReport,
	UserCodeCommand,
	UserIDStatus,
} from "@zwave-js/cc";
import { CommandClasses } from "@zwave-js/core";
import { Bytes, type BytesView } from "@zwave-js/shared";
import { test } from "vitest";

function buildCCBuffer(payload: BytesView): BytesView {
	return Bytes.concat([
		Uint8Array.from([
			CommandClasses["User Code"], // CC
		]),
		payload,
	]);
}

test("the Report command should reject reserved statuses during parsing", async (t) => {
	const ccData = buildCCBuffer(
		Uint8Array.from([
			UserCodeCommand.Report, // CC Command
			1, // user ID
			0x05, // reserved status
			...Bytes.from("1234", "ascii"),
		]),
	);
	const cc = await CommandClass.parse(ccData, { sourceNodeId: 2 } as any);
	t.expect(cc).toBeInstanceOf(InvalidCC);
});

test("the ExtendedUserCodeReport command should only drop users with a reserved status", async (t) => {
	const ccData = buildCCBuffer(
		Uint8Array.from([
			UserCodeCommand.ExtendedUserCodeReport, // CC Command
			2, // number of codes
			0x00,
			0x01, // user ID
			0x05, // reserved status
			4, // code length
			...Bytes.from("1234", "ascii"),
			0x00,
			0x02, // user ID
			UserIDStatus.Enabled,
			4, // code length
			...Bytes.from("5678", "ascii"),
			0x00,
			0x03, // next user ID
		]),
	);
	const cc = (await CommandClass.parse(ccData, {
		sourceNodeId: 2,
	} as any)) as UserCodeCCExtendedUserCodeReport;
	t.expect(cc.constructor).toBe(UserCodeCCExtendedUserCodeReport);

	t.expect(cc.userCodes).toStrictEqual([
		{ userId: 2, userIdStatus: UserIDStatus.Enabled, userCode: "5678" },
	]);
	t.expect(cc.nextUserId).toBe(3);
});
