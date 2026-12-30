import {
	CommandClass,
	InvalidCC,
	UserCredentialAssociationStatus,
	UserCredentialCCAdminPinCodeReport,
	UserCredentialCCAssociationReport,
	UserCredentialCCCredentialLearnReport,
	UserCredentialCCCredentialReport,
	UserCredentialCCCredentialSet,
	UserCredentialCCUserReport,
	UserCredentialCCUserSet,
	UserCredentialCommand,
	UserCredentialCredentialReportType,
	UserCredentialLearnStatus,
	UserCredentialModifierType,
	UserCredentialNameEncoding,
	UserCredentialOperationType,
	UserCredentialRule,
	UserCredentialType,
	UserCredentialUserReportType,
	UserCredentialUserType,
} from "@zwave-js/cc";
import { CommandClasses } from "@zwave-js/core";
import { Bytes, type BytesView } from "@zwave-js/shared";
import { test } from "vitest";

function buildCCBuffer(payload: BytesView): BytesView {
	return Bytes.concat([
		Uint8Array.from([CommandClasses["User Credential"]]),
		payload,
	]);
}

function parse(payload: number[]): Promise<CommandClass> {
	return CommandClass.parse(buildCCBuffer(Uint8Array.from(payload)), {
		sourceNodeId: 2,
	} as any);
}

// "ab" in UTF-16BE, and the same with its last byte cut off
const UTF16_AB = [0x00, 0x61, 0x00, 0x62];
const UTF16_ODD = [0x00, 0x61, 0x00];

function userSet(name: number[]): number[] {
	return [
		UserCredentialCommand.UserSet,
		UserCredentialOperationType.Add,
		0x00,
		0x01, // user ID
		UserCredentialUserType.General,
		0x01, // active
		UserCredentialRule.Single,
		0x00,
		0x00, // expiring timeout
		UserCredentialNameEncoding.UTF16BE,
		name.length,
		...name,
	];
}

function userReport(name: number[]): number[] {
	return [
		UserCredentialCommand.UserReport,
		UserCredentialUserReportType.ResponseToGet,
		0x00,
		0x00, // next user ID
		UserCredentialModifierType.ZWave,
		0x00,
		0x01, // modifier node ID
		0x00,
		0x01, // user ID
		UserCredentialUserType.General,
		0x01, // active
		UserCredentialRule.Single,
		0x00,
		0x00, // expiring timeout
		UserCredentialNameEncoding.UTF16BE,
		name.length,
		...name,
	];
}

function credentialSet(data: number[]): number[] {
	return [
		UserCredentialCommand.CredentialSet,
		0x00,
		0x01, // user ID
		UserCredentialType.Password,
		0x00,
		0x01, // credential slot
		UserCredentialOperationType.Add,
		data.length,
		...data,
	];
}

function credentialReport(data: number[], readBack = true): number[] {
	return [
		UserCredentialCommand.CredentialReport,
		UserCredentialCredentialReportType.ResponseToGet,
		0x00,
		0x01, // user ID
		UserCredentialType.Password,
		0x00,
		0x01, // credential slot
		readBack ? 0b1000_0000 : 0x00,
		data.length,
		...data,
		UserCredentialModifierType.ZWave,
		0x00,
		0x01, // modifier node ID
		UserCredentialType.None,
		0x00,
		0x00, // next credential slot
	];
}

test("a UTF-16 user name in a User Set is decoded", async (t) => {
	const cc = await parse(userSet(UTF16_AB));
	t.expect(cc).toBeInstanceOf(UserCredentialCCUserSet);
	t.expect((cc as UserCredentialCCUserSet).userName).toBe("ab");
});

test("a User Set with an odd-length UTF-16 user name is invalid", async (t) => {
	t.expect(await parse(userSet(UTF16_ODD))).toBeInstanceOf(InvalidCC);
});

test("a UTF-16 user name in a User Report is decoded", async (t) => {
	const cc = await parse(userReport(UTF16_AB));
	t.expect(cc).toBeInstanceOf(UserCredentialCCUserReport);
	t.expect((cc as UserCredentialCCUserReport).userName).toBe("ab");
});

test("a User Report with an odd-length UTF-16 user name is invalid", async (t) => {
	t.expect(await parse(userReport(UTF16_ODD))).toBeInstanceOf(InvalidCC);
});

test("a password in a Credential Set is kept as received", async (t) => {
	const cc = await parse(credentialSet(UTF16_AB));
	t.expect(cc).toBeInstanceOf(UserCredentialCCCredentialSet);
	t.expect(
		(cc as UserCredentialCCCredentialSet).credentialData,
	).toStrictEqual(Bytes.from(UTF16_AB));
});

test("a Credential Set with an odd-length password is invalid", async (t) => {
	t.expect(await parse(credentialSet(UTF16_ODD))).toBeInstanceOf(InvalidCC);
});

test("a password read back in a Credential Report is kept as received", async (t) => {
	const cc = await parse(credentialReport(UTF16_AB));
	t.expect(cc).toBeInstanceOf(UserCredentialCCCredentialReport);
	t.expect(
		(cc as UserCredentialCCCredentialReport).credentialData,
	).toStrictEqual(Bytes.from(UTF16_AB));
});

test("a Credential Report with an odd-length password is invalid", async (t) => {
	t.expect(await parse(credentialReport(UTF16_ODD))).toBeInstanceOf(
		InvalidCC,
	);
});

test("a Credential Report without read back does not check the password's length", async (t) => {
	const cc = await parse(credentialReport(UTF16_ODD, false));
	t.expect(cc).toBeInstanceOf(UserCredentialCCCredentialReport);
	t.expect((cc as UserCredentialCCCredentialReport).credentialReadBack).toBe(
		false,
	);
});

function learnReport(status: number): number[] {
	return [
		UserCredentialCommand.CredentialLearnReport,
		status,
		0x00,
		0x01, // user ID
		UserCredentialType.Password,
		0x00,
		0x01, // credential slot
		0x00, // steps remaining
	];
}

function associationReport(status: number): number[] {
	return [
		UserCredentialCommand.UserCredentialAssociationReport,
		UserCredentialType.Password,
		0x00,
		0x01, // credential slot
		0x00,
		0x02, // destination user ID
		status,
	];
}

test("a User Report with a reserved report type is invalid", async (t) => {
	const payload = userReport(UTF16_AB);
	payload[1] = 0x08;
	t.expect(await parse(payload)).toBeInstanceOf(InvalidCC);
});

test("a Credential Report with a reserved report type is invalid", async (t) => {
	const payload = credentialReport(UTF16_AB);
	payload[1] = 0x0b;
	t.expect(await parse(payload)).toBeInstanceOf(InvalidCC);
});

test("a Credential Learn Report with a defined status is accepted", async (t) => {
	for (const status of [UserCredentialLearnStatus.StepRetry, 0xfe, 0xff]) {
		const cc = await parse(learnReport(status));
		t.expect(cc).toBeInstanceOf(UserCredentialCCCredentialLearnReport);
		t.expect(
			(cc as UserCredentialCCCredentialLearnReport).learnStatus,
		).toBe(status);
	}
});

test("a Credential Learn Report with a reserved status is invalid", async (t) => {
	t.expect(await parse(learnReport(0x06))).toBeInstanceOf(InvalidCC);
});

test("a User Credential Association Report with a defined status is accepted", async (t) => {
	const cc = await parse(
		associationReport(
			UserCredentialAssociationStatus.DestinationUserIdNonexistent,
		),
	);
	t.expect(cc).toBeInstanceOf(UserCredentialCCAssociationReport);
	t.expect((cc as UserCredentialCCAssociationReport).status).toBe(
		UserCredentialAssociationStatus.DestinationUserIdNonexistent,
	);
});

test("a User Credential Association Report with a reserved status is invalid", async (t) => {
	t.expect(await parse(associationReport(0x06))).toBeInstanceOf(InvalidCC);
});

test("an Admin PIN Code Report with a defined result is accepted", async (t) => {
	const cc = await parse([
		UserCredentialCommand.AdminPinCodeReport,
		0x10, // operation result 1, empty PIN
	]);
	t.expect(cc).toBeInstanceOf(UserCredentialCCAdminPinCodeReport);
});

test("an Admin PIN Code Report with a reserved result is invalid", async (t) => {
	const cc = await parse([
		UserCredentialCommand.AdminPinCodeReport,
		0x20, // operation result 2, empty PIN
	]);
	t.expect(cc).toBeInstanceOf(InvalidCC);
});
