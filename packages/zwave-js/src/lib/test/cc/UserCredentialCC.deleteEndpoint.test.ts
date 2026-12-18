import {
	UserCredentialCCCredentialReport,
	UserCredentialCCUserReport,
	UserCredentialCredentialReportType,
	UserCredentialModifierType,
	UserCredentialNameEncoding,
	UserCredentialRule,
	UserCredentialType,
	UserCredentialUserReportType,
	UserCredentialUserType,
} from "@zwave-js/cc";
import { UserCredentialCCValues } from "@zwave-js/cc/UserCredentialCC";
import type { ValueID } from "@zwave-js/core";
import { createTestingHost } from "@zwave-js/host";
import { test } from "vitest";

const nodeId = 2;
const userId = 3;
const slot = 1;
const PIN = UserCredentialType.PINCode;

function setup() {
	const host = createTestingHost();
	const valueDB = host.getValueDB(nodeId);
	for (const endpoint of [0, 1]) {
		valueDB.setValue(
			UserCredentialCCValues.userType(userId).endpoint(endpoint),
			UserCredentialUserType.General,
		);
		valueDB.setValue(
			UserCredentialCCValues.credentialOwner(PIN, slot).endpoint(
				endpoint,
			),
			userId,
		);
	}
	const has = (
		value: { endpoint: (endpoint: number) => ValueID },
		endpoint: number,
	) => valueDB.hasValue(value.endpoint(endpoint));
	return { host, has };
}

function userReport(reportedUserId: number): UserCredentialCCUserReport {
	return new UserCredentialCCUserReport({
		nodeId,
		endpointIndex: 1,
		reportType: UserCredentialUserReportType.UserDeleted,
		modifierType: UserCredentialModifierType.ZWave,
		modifierNodeId: 1,
		userId: reportedUserId,
		userType: UserCredentialUserType.General,
		active: false,
		credentialRule: UserCredentialRule.Single,
		expiringTimeoutMinutes: 0,
		nameEncoding: UserCredentialNameEncoding.ASCII,
		userName: "",
	});
}

test("a User Deleted report for all users on endpoint 1 keeps the users and credentials of endpoint 0", (t) => {
	const { host, has } = setup();
	// Endpoint 1 reports that all users were deleted
	userReport(0).persistValues(host);

	// Only endpoint 1 loses its users and credentials
	const owner = UserCredentialCCValues.credentialOwner(PIN, slot);
	const type = UserCredentialCCValues.userType(userId);
	t.expect([has(type, 0), has(owner, 0)]).toStrictEqual([true, true]);
	t.expect([has(type, 1), has(owner, 1)]).toStrictEqual([false, false]);
});

test("a User Deleted report on endpoint 1 keeps the user's credentials on endpoint 0", (t) => {
	const { host, has } = setup();
	// Endpoint 1 reports that the user was deleted
	userReport(userId).persistValues(host);

	// Only endpoint 1 loses the user's credentials
	const owner = UserCredentialCCValues.credentialOwner(PIN, slot);
	t.expect(has(owner, 0)).toBe(true);
	t.expect(has(owner, 1)).toBe(false);
});

test("a bulk Credential Deleted report on endpoint 1 keeps the credentials of endpoint 0", (t) => {
	const { host, has } = setup();
	// Endpoint 1 reports that all credentials of the user were deleted
	new UserCredentialCCCredentialReport({
		nodeId,
		endpointIndex: 1,
		reportType: UserCredentialCredentialReportType.CredentialDeleted,
		userId,
		credentialType: UserCredentialType.None,
		credentialSlot: 0,
		modifierType: UserCredentialModifierType.ZWave,
		modifierNodeId: 1,
		credentialReadBack: false,
	}).persistValues(host);

	// Only endpoint 1 loses the user's credentials
	const owner = UserCredentialCCValues.credentialOwner(PIN, slot);
	t.expect(has(owner, 0)).toBe(true);
	t.expect(has(owner, 1)).toBe(false);
});
