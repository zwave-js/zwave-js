import {
	type UserCredentialCapability,
	UserCredentialCredentialReportType,
	UserCredentialModifierType,
	UserCredentialNameEncoding,
	UserCredentialOperationType,
	UserCredentialRule,
	UserCredentialType,
	UserCredentialUserReportType,
	UserCredentialUserType,
} from "@zwave-js/cc";
import {
	UserCredentialCCAdminPinCodeGet,
	UserCredentialCCAdminPinCodeSet,
	UserCredentialCCCredentialGet,
	UserCredentialCCCredentialReport,
	UserCredentialCCCredentialSet,
	UserCredentialCCUserGet,
	UserCredentialCCUserReport,
	UserCredentialCCUserSet,
	UserCredentialCCValues,
} from "@zwave-js/cc/UserCredentialCC";
import { CommandClasses } from "@zwave-js/core";
import { Bytes } from "@zwave-js/shared";
import {
	type MockNodeBehavior,
	MockZWaveFrameType,
	ccCaps,
	createMockZWaveRequestFrame,
} from "@zwave-js/testing";
import { createDeferredPromise } from "alcalzone-shared/deferred-promise";
import { vi } from "vitest";

import {
	SetCredentialResult,
	SetUserResult,
} from "../../node/feature-apis/AccessControl.js";
import { integrationTest } from "../integrationTestSuite.js";

const defaultPINCapability: UserCredentialCapability = {
	numberOfCredentialSlots: 10,
	minCredentialLength: 4,
	maxCredentialLength: 10,
	maxCredentialHashLength: 0,
	supportsCredentialLearn: false,
};

// =============================================================================
// Capabilities
// =============================================================================

integrationTest(
	"Capabilities are passed through correctly for User Credential CC",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 20,
					supportedCredentialRules: [
						UserCredentialRule.Single,
						UserCredentialRule.Dual,
					],
					maxUserNameLength: 64,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: true,
					supportsAdminCodeDeactivation: true,
					supportedUserTypes: [
						UserCredentialUserType.General,
						UserCredentialUserType.NonAccess,
						UserCredentialUserType.Expiring,
					],
					supportedCredentialTypes: new Map<
						UserCredentialType,
						UserCredentialCapability
					>([
						[UserCredentialType.PINCode, defaultPINCapability],
						[
							UserCredentialType.RFIDCode,
							{
								numberOfCredentialSlots: 5,
								minCredentialLength: 4,
								maxCredentialLength: 32,
								maxCredentialHashLength: 16,
								supportsCredentialLearn: true,
								credentialLearnRecommendedTimeout: 30,
								credentialLearnNumberOfSteps: 1,
							},
						],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			// User capabilities
			const userCaps = node.accessControl!.getUserCapabilitiesCached();
			t.expect(userCaps).toBeDefined();
			t.expect(userCaps.maxUsers).toBe(20);
			t.expect(userCaps.maxUserNameLength).toBe(64);
			t.expect(userCaps.supportedUserTypes).toStrictEqual([
				UserCredentialUserType.General,
				UserCredentialUserType.NonAccess,
				UserCredentialUserType.Expiring,
			]);
			t.expect(userCaps.supportedCredentialRules).toStrictEqual([
				UserCredentialRule.Single,
				UserCredentialRule.Dual,
			]);
			t.expect(userCaps.supportsUsersWithoutCredentials).toBe(true);

			// Credential capabilities
			const credCaps =
				node.accessControl!.getCredentialCapabilitiesCached();
			t.expect(credCaps).toBeDefined();
			t.expect(credCaps.supportsAdminCode).toBe(true);
			t.expect(credCaps.supportsAdminCodeDeactivation).toBe(true);
			t.expect(credCaps.supportedCredentialTypes.size).toBe(2);
			t.expect(
				credCaps.supportedCredentialTypes.has(
					UserCredentialType.PINCode,
				),
			).toBe(true);
			t.expect(
				credCaps.supportedCredentialTypes.has(
					UserCredentialType.RFIDCode,
				),
			).toBe(true);

			const rfid = credCaps.supportedCredentialTypes.get(
				UserCredentialType.RFIDCode,
			);
			t.expect(rfid!.supportsCredentialLearn).toBe(true);
			t.expect(rfid!.numberOfCredentialSlots).toBe(5);
		},
	},
);

// =============================================================================
// User reads after interview
// =============================================================================

integrationTest(
	"getUserCached and getCredentialsForUserCached return data set via the unified API",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 32,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			// Create a user and credential via the unified API.
			// Wait for the unsolicited report events, which indicate
			// the mock's response has been processed and cached.
			const userCreated = createDeferredPromise<void>();
			node.once("user added", () => userCreated.resolve());
			await node.accessControl!.setUser(1, {
				active: true,
				userType: UserCredentialUserType.General,
				userName: "Alice",
			});
			await userCreated;

			const credCreated = createDeferredPromise<void>();
			node.once("credential added", () => credCreated.resolve());
			await node.accessControl!.setCredential(
				1,
				UserCredentialType.PINCode,
				1,
				"1234",
			);
			await credCreated;

			// Now verify reads return the correct data
			const user = node.accessControl!.getUserCached(1);
			t.expect(user).toBeDefined();
			t.expect(user!.active).toBe(true);
			t.expect(user!.userType).toBe(UserCredentialUserType.General);
			t.expect(user!.userName).toBe("Alice");

			t.expect(node.accessControl!.getUserCached(2)).toBeUndefined();

			const users = node.accessControl!.getUsersCached();
			t.expect(users.length).toBe(1);

			const creds = node.accessControl!.getCredentialsForUserCached(1);
			t.expect(creds.length).toBe(1);
			t.expect(creds[0].type).toBe(UserCredentialType.PINCode);
			t.expect(creds[0].slot).toBe(1);

			const credsByType = node.accessControl!.getCredentialsByTypeCached(
				UserCredentialType.PINCode,
			);
			t.expect(credsByType.length).toBe(1);
			t.expect(node.accessControl!.getAllCredentialsCached().length).toBe(
				1,
			);
		},
	},
);

integrationTest(
	"getCredentialCached resolves by type and slot while getCredentialsForUserCached filters by owner",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 32,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const firstUserCreated = createDeferredPromise<void>();
			node.once("user added", () => firstUserCreated.resolve());
			await node.accessControl!.setUser(1, {
				active: true,
				userType: UserCredentialUserType.General,
				userName: "Alice",
			});
			await firstUserCreated;

			const secondUserCreated = createDeferredPromise<void>();
			node.once("user added", () => secondUserCreated.resolve());
			await node.accessControl!.setUser(2, {
				active: true,
				userType: UserCredentialUserType.General,
				userName: "Bob",
			});
			await secondUserCreated;

			const credentialCreated = createDeferredPromise<void>();
			node.once("credential added", () => credentialCreated.resolve());
			await node.accessControl!.setCredential(
				1,
				UserCredentialType.PINCode,
				1,
				"1234",
			);
			await credentialCreated;

			t.expect(
				node.accessControl!.getCredentialCached(
					UserCredentialType.PINCode,
					1,
				),
			).toMatchObject({
				userId: 1,
				type: UserCredentialType.PINCode,
				slot: 1,
				data: "1234",
			});

			t.expect(
				node.accessControl!.getCredentialsForUserCached(2),
			).toStrictEqual([]);
		},
	},
);

integrationTest(
	"setCredential rejects reusing the same credential slot for a different user",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 32,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const firstUserCreated = createDeferredPromise<void>();
			node.once("user added", () => firstUserCreated.resolve());
			await node.accessControl!.setUser(1, {
				active: true,
				userType: UserCredentialUserType.General,
				userName: "Alice",
			});
			await firstUserCreated;

			const secondUserCreated = createDeferredPromise<void>();
			node.once("user added", () => secondUserCreated.resolve());
			await node.accessControl!.setUser(2, {
				active: true,
				userType: UserCredentialUserType.General,
				userName: "Bob",
			});
			await secondUserCreated;

			const firstCredentialCreated = createDeferredPromise<void>();
			node.once("credential added", () =>
				firstCredentialCreated.resolve(),
			);
			await node.accessControl!.setCredential(
				1,
				UserCredentialType.PINCode,
				1,
				"1234",
			);
			await firstCredentialCreated;

			const result = await node.accessControl!.setCredential(
				2,
				UserCredentialType.PINCode,
				1,
				"5678",
			);

			t.expect(result).toBe(
				SetCredentialResult.Error_AddRejectedLocationOccupied,
			);
			t.expect(
				node.accessControl!.getCredentialCached(
					UserCredentialType.PINCode,
					1,
				),
			).toMatchObject({
				userId: 1,
				type: UserCredentialType.PINCode,
				slot: 1,
				data: "1234",
			});
			t.expect(
				node.accessControl!.getCredentialsForUserCached(2),
			).toStrictEqual([]);
		},
	},
);

// =============================================================================
// Events from unsolicited reports
// =============================================================================

integrationTest(
	"Unsolicited UserReport with UserAdded reportType emits user added event",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 32,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const userEvent = createDeferredPromise<unknown>();
			node.on("user added", (_node, args) => userEvent.resolve(args));

			const cc = new UserCredentialCCUserReport({
				nodeId: mockController.ownNodeId,
				reportType: UserCredentialUserReportType.UserAdded,
				modifierType: UserCredentialModifierType.Locally,
				modifierNodeId: 0,
				userId: 5,
				userType: UserCredentialUserType.General,
				active: true,
				credentialRule: UserCredentialRule.Single,
				expiringTimeoutMinutes: 0,
				nameEncoding: UserCredentialNameEncoding.ASCII,
				userName: "Bob",
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, { ackRequested: false }),
			);

			t.expect(await userEvent).toMatchObject({
				userId: 5,
				active: true,
				userType: UserCredentialUserType.General,
				userName: "Bob",
			});
		},
	},
);

integrationTest(
	"Unsolicited UserReport with UserModified reportType emits user modified event",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 32,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const userEvent = createDeferredPromise<unknown>();
			node.on("user modified", (_node, args) => userEvent.resolve(args));

			const cc = new UserCredentialCCUserReport({
				nodeId: mockController.ownNodeId,
				reportType: UserCredentialUserReportType.UserModified,
				modifierType: UserCredentialModifierType.ZWave,
				modifierNodeId: 1,
				userId: 2,
				userType: UserCredentialUserType.General,
				active: false,
				credentialRule: UserCredentialRule.Single,
				expiringTimeoutMinutes: 0,
				nameEncoding: UserCredentialNameEncoding.ASCII,
				userName: "Disabled User",
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, { ackRequested: false }),
			);

			t.expect(await userEvent).toMatchObject({
				userId: 2,
				active: false,
				userType: UserCredentialUserType.General,
				userName: "Disabled User",
			});
		},
	},
);

integrationTest(
	"Unsolicited UserReport with UserDeleted reportType emits user deleted event",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 0,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const userTypeValueId =
				UserCredentialCCValues.userType(3).endpoint(0);
			const credentialValueId = UserCredentialCCValues.credential(
				UserCredentialType.PINCode,
				1,
			).endpoint(0);
			const credentialOwnerValueId =
				UserCredentialCCValues.credentialOwner(
					UserCredentialType.PINCode,
					1,
				).endpoint(0);
			node.valueDB.setValue(
				userTypeValueId,
				UserCredentialUserType.General,
			);
			node.valueDB.setValue(credentialValueId, "1234");
			node.valueDB.setValue(credentialOwnerValueId, 3);

			const userEvent = createDeferredPromise<{
				args: unknown;
				user: unknown;
				credentials: unknown[];
			}>();
			node.on("user deleted", (_node, args) => {
				userEvent.resolve({
					args,
					user: node.accessControl!.getUserCached(3),
					credentials:
						node.accessControl!.getCredentialsForUserCached(3),
				});
			});

			const cc = new UserCredentialCCUserReport({
				nodeId: mockController.ownNodeId,
				reportType: UserCredentialUserReportType.UserDeleted,
				modifierType: UserCredentialModifierType.ZWave,
				modifierNodeId: 1,
				userId: 3,
				userType: UserCredentialUserType.General,
				active: false,
				credentialRule: UserCredentialRule.Single,
				expiringTimeoutMinutes: 0,
				nameEncoding: UserCredentialNameEncoding.ASCII,
				userName: "",
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, { ackRequested: false }),
			);

			t.expect(await userEvent).toStrictEqual({
				args: { userId: 3 },
				user: undefined,
				credentials: [],
			});
		},
	},
);

integrationTest(
	"Unsolicited UserReport with UserDeleted reportType and user ID 0 purges all cached users and credentials",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 32,
					supportsAllUsersChecksum: true,
					supportsUserChecksum: true,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const cachedValueIds = [
				UserCredentialCCValues.allUsersChecksum.endpoint(0),
				...([1, 2] as const).flatMap((userId) => [
					UserCredentialCCValues.userType(userId).endpoint(0),
					UserCredentialCCValues.userActive(userId).endpoint(0),
					UserCredentialCCValues.credentialRule(userId).endpoint(0),
					UserCredentialCCValues.expiringTimeoutMinutes(
						userId,
					).endpoint(0),
					UserCredentialCCValues.userName(userId).endpoint(0),
					UserCredentialCCValues.userModifierType(userId).endpoint(0),
					UserCredentialCCValues.userModifierNodeId(userId).endpoint(
						0,
					),
					UserCredentialCCValues.userChecksum(userId).endpoint(0),
					UserCredentialCCValues.credential(
						UserCredentialType.PINCode,
						userId,
					).endpoint(0),
					UserCredentialCCValues.credentialOwner(
						UserCredentialType.PINCode,
						userId,
					).endpoint(0),
					UserCredentialCCValues.credentialModifierType(
						UserCredentialType.PINCode,
						userId,
					).endpoint(0),
					UserCredentialCCValues.credentialModifierNodeId(
						UserCredentialType.PINCode,
						userId,
					).endpoint(0),
				]),
			];
			for (const [index, valueId] of cachedValueIds.entries()) {
				node.valueDB.setValue(valueId, index);
			}
			const otherEndpointValueIds = [
				UserCredentialCCValues.allUsersChecksum.endpoint(1),
				UserCredentialCCValues.userType(1).endpoint(1),
				UserCredentialCCValues.credential(
					UserCredentialType.PINCode,
					1,
				).endpoint(1),
				UserCredentialCCValues.credentialOwner(
					UserCredentialType.PINCode,
					1,
				).endpoint(1),
			];
			for (const [index, valueId] of otherEndpointValueIds.entries()) {
				node.valueDB.setValue(valueId, index);
			}

			for (const valueId of cachedValueIds) {
				t.expect(node.getValue(valueId)).toBeDefined();
			}

			const deleted = createDeferredPromise<void>();
			node.once("user deleted", () => deleted.resolve());

			const cc = new UserCredentialCCUserReport({
				nodeId: mockController.ownNodeId,
				reportType: UserCredentialUserReportType.UserDeleted,
				modifierType: UserCredentialModifierType.ZWave,
				modifierNodeId: 1,
				userId: 0,
				userType: UserCredentialUserType.General,
				active: false,
				credentialRule: UserCredentialRule.Single,
				expiringTimeoutMinutes: 0,
				nameEncoding: UserCredentialNameEncoding.ASCII,
				userName: "",
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, { ackRequested: false }),
			);
			await deleted;

			for (const valueId of cachedValueIds) {
				t.expect(node.getValue(valueId)).toBeUndefined();
			}
			for (const valueId of otherEndpointValueIds) {
				t.expect(node.getValue(valueId)).toBeDefined();
			}
		},
	},
);

integrationTest(
	"Unsolicited CredentialReport with CredentialAdded reportType emits credential added event",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 0,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const credEvent = createDeferredPromise<unknown>();
			node.on("credential added", (_node, args) =>
				credEvent.resolve(args),
			);

			const cc = new UserCredentialCCCredentialReport({
				nodeId: mockController.ownNodeId,
				reportType: UserCredentialCredentialReportType.CredentialAdded,
				userId: 1,
				credentialType: UserCredentialType.PINCode,
				credentialSlot: 1,
				credentialReadBack: true,
				credentialData: Bytes.from("9876", "ascii"),
				modifierType: UserCredentialModifierType.Locally,
				modifierNodeId: 0,
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, { ackRequested: false }),
			);

			t.expect(await credEvent).toMatchObject({
				userId: 1,
				credentialType: UserCredentialType.PINCode,
				credentialSlot: 1,
			});
		},
	},
);

integrationTest(
	"Unsolicited CredentialReport with CredentialModified reportType emits credential modified event",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 0,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const credEvent = createDeferredPromise<unknown>();
			node.on("credential modified", (_node, args) =>
				credEvent.resolve(args),
			);

			const cc = new UserCredentialCCCredentialReport({
				nodeId: mockController.ownNodeId,
				reportType:
					UserCredentialCredentialReportType.CredentialModified,
				userId: 1,
				credentialType: UserCredentialType.PINCode,
				credentialSlot: 1,
				credentialReadBack: true,
				credentialData: Bytes.from("5555", "ascii"),
				modifierType: UserCredentialModifierType.Locally,
				modifierNodeId: 0,
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, { ackRequested: false }),
			);

			t.expect(await credEvent).toMatchObject({
				userId: 1,
				credentialType: UserCredentialType.PINCode,
				credentialSlot: 1,
			});
		},
	},
);

integrationTest(
	"Unsolicited CredentialReport with CredentialDeleted reportType emits credential deleted event",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 0,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const credEvent = createDeferredPromise<unknown>();
			node.on("credential deleted", (_node, args) =>
				credEvent.resolve(args),
			);

			const cc = new UserCredentialCCCredentialReport({
				nodeId: mockController.ownNodeId,
				reportType:
					UserCredentialCredentialReportType.CredentialDeleted,
				userId: 1,
				credentialType: UserCredentialType.PINCode,
				credentialSlot: 1,
				credentialReadBack: false,
				modifierType: UserCredentialModifierType.ZWave,
				modifierNodeId: 1,
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, { ackRequested: false }),
			);

			t.expect(await credEvent).toMatchObject({
				userId: 1,
				credentialType: UserCredentialType.PINCode,
				credentialSlot: 1,
			});
		},
	},
);

integrationTest(
	"setUser(Add) rejected with UserAddRejectedLocationOccupied emits user added event and caches the existing user",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 32,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		customSetup: async (driver, controller, mockNode) => {
			// Simulate a device that already has user 2 before the driver
			// knows about it: reply to any Add with the existing user's data.
			const rejectAddOccupied: MockNodeBehavior = {
				async handleCC(controller, self, receivedCC) {
					if (
						receivedCC instanceof UserCredentialCCUserSet
						&& receivedCC.operationType
							=== UserCredentialOperationType.Add
					) {
						const report = new UserCredentialCCUserReport({
							nodeId: controller.ownNodeId,
							reportType:
								UserCredentialUserReportType.UserAddRejectedLocationOccupied,
							modifierType: UserCredentialModifierType.ZWave,
							modifierNodeId: 1,
							userId: receivedCC.userId,
							userType: UserCredentialUserType.General,
							active: true,
							credentialRule: UserCredentialRule.Single,
							expiringTimeoutMinutes: 0,
							nameEncoding: UserCredentialNameEncoding.ASCII,
							userName: "Existing",
						});
						await self.sendToController(
							createMockZWaveRequestFrame(report, {
								ackRequested: false,
							}),
						);
						return { action: "fail" };
					}
				},
			};
			mockNode.defineBehavior(rejectAddOccupied);
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const userEvent = createDeferredPromise<unknown>();
			node.on("user added", (_node, args) => userEvent.resolve(args));

			// Driver cache is empty, so this sends Add
			await node.accessControl!.setUser(2, {
				userType: UserCredentialUserType.General,
				userName: "Attempted",
			});

			t.expect(await userEvent).toMatchObject({
				userId: 2,
				active: true,
				userType: UserCredentialUserType.General,
				userName: "Existing",
			});

			const cached = node.accessControl!.getUserCached(2);
			t.expect(cached).toBeDefined();
			t.expect(cached!.userName).toBe("Existing");
		},
	},
);

integrationTest(
	"setUser(Modify) rejected with UserModifyRejectedLocationEmpty emits user deleted event and clears the cache",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 32,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			// Prime the driver cache with a user that doesn't exist on the
			// mock device (the unsolicited UserReport caches without
			// populating mock state). A subsequent setUser will use Modify.
			const priming = createDeferredPromise<void>();
			node.once("user added", () => priming.resolve());
			await mockNode.sendToController(
				createMockZWaveRequestFrame(
					new UserCredentialCCUserReport({
						nodeId: mockController.ownNodeId,
						reportType: UserCredentialUserReportType.UserAdded,
						modifierType: UserCredentialModifierType.Locally,
						modifierNodeId: 0,
						userId: 4,
						userType: UserCredentialUserType.General,
						active: true,
						credentialRule: UserCredentialRule.Single,
						expiringTimeoutMinutes: 0,
						nameEncoding: UserCredentialNameEncoding.ASCII,
						userName: "Stale",
					}),
					{ ackRequested: false },
				),
			);
			await priming;
			t.expect(node.accessControl!.getUserCached(4)).toBeDefined();

			const userEvent = createDeferredPromise<unknown>();
			node.on("user deleted", (_node, args) => userEvent.resolve(args));

			// Driver cache has user 4 → this sends Modify. Mock has no user 4
			// in state → replies with UserModifyRejectedLocationEmpty.
			await node.accessControl!.setUser(4, { userName: "Updated" });

			t.expect(await userEvent).toMatchObject({ userId: 4 });
			t.expect(node.accessControl!.getUserCached(4)).toBeUndefined();
		},
	},
);

integrationTest(
	"setCredential(Add) rejected with CredentialAddRejectedLocationOccupied emits credential added event and caches the read-back data",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 0,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		customSetup: async (driver, controller, mockNode) => {
			const rejectAddOccupied: MockNodeBehavior = {
				async handleCC(controller, self, receivedCC) {
					if (
						receivedCC instanceof UserCredentialCCCredentialSet
						&& receivedCC.operationType
							=== UserCredentialOperationType.Add
					) {
						const report = new UserCredentialCCCredentialReport({
							nodeId: controller.ownNodeId,
							reportType:
								UserCredentialCredentialReportType.CredentialAddRejectedLocationOccupied,
							userId: receivedCC.userId,
							credentialType: receivedCC.credentialType,
							credentialSlot: receivedCC.credentialSlot,
							credentialReadBack: true,
							credentialData: Bytes.from("4242", "ascii"),
							modifierType: UserCredentialModifierType.ZWave,
							modifierNodeId: 1,
						});
						await self.sendToController(
							createMockZWaveRequestFrame(report, {
								ackRequested: false,
							}),
						);
						return { action: "fail" };
					}
				},
			};
			mockNode.defineBehavior(rejectAddOccupied);
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const credEvent = createDeferredPromise<unknown>();
			node.on("credential added", (_node, args) =>
				credEvent.resolve(args),
			);

			// Driver cache is empty, so this sends Add
			await node.accessControl!.setCredential(
				2,
				UserCredentialType.PINCode,
				1,
				"1111",
			);

			t.expect(await credEvent).toMatchObject({
				userId: 2,
				credentialType: UserCredentialType.PINCode,
				credentialSlot: 1,
			});

			const cached = node.accessControl!.getCredentialCached(
				UserCredentialType.PINCode,
				1,
			);
			t.expect(cached).toBeDefined();
			t.expect(cached!.data).toBe("4242");
		},
	},
);

integrationTest(
	"CredentialAddRejectedLocationOccupied without read-back does not emit or cache",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 0,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		customSetup: async (driver, controller, mockNode) => {
			const rejectWithoutReadback: MockNodeBehavior = {
				async handleCC(controller, self, receivedCC) {
					if (
						receivedCC instanceof UserCredentialCCCredentialSet
						&& receivedCC.operationType
							=== UserCredentialOperationType.Add
					) {
						const report = new UserCredentialCCCredentialReport({
							nodeId: controller.ownNodeId,
							reportType:
								UserCredentialCredentialReportType.CredentialAddRejectedLocationOccupied,
							userId: receivedCC.userId,
							credentialType: receivedCC.credentialType,
							credentialSlot: receivedCC.credentialSlot,
							credentialReadBack: false,
							modifierType: UserCredentialModifierType.ZWave,
							modifierNodeId: 1,
						});
						await self.sendToController(
							createMockZWaveRequestFrame(report, {
								ackRequested: false,
							}),
						);
						return { action: "fail" };
					}
				},
			};
			mockNode.defineBehavior(rejectWithoutReadback);
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			let emitted = false;
			node.on("credential added", () => {
				emitted = true;
			});

			await node.accessControl!.setCredential(
				2,
				UserCredentialType.PINCode,
				1,
				"1111",
			);

			// Give any (unwanted) event a chance to fire
			await new Promise((resolve) => setTimeout(resolve, 50));

			t.expect(emitted).toBe(false);
			t.expect(
				node.accessControl!.getCredentialCached(
					UserCredentialType.PINCode,
					1,
				),
			).toBeUndefined();
		},
	},
);

integrationTest(
	"setCredential(Modify) rejected with CredentialModifyRejectedLocationEmpty emits credential deleted event and clears the cache",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 0,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		customSetup: async (driver, controller, mockNode) => {
			// Reject Modify operations with LocationEmpty, regardless of
			// whether the credential actually exists in mock state.
			const rejectModifyEmpty: MockNodeBehavior = {
				async handleCC(controller, self, receivedCC) {
					if (
						receivedCC instanceof UserCredentialCCCredentialSet
						&& receivedCC.operationType
							=== UserCredentialOperationType.Modify
					) {
						const report = new UserCredentialCCCredentialReport({
							nodeId: controller.ownNodeId,
							reportType:
								UserCredentialCredentialReportType.CredentialModifyRejectedLocationEmpty,
							userId: receivedCC.userId,
							credentialType: receivedCC.credentialType,
							credentialSlot: receivedCC.credentialSlot,
							credentialReadBack: false,
							modifierType:
								UserCredentialModifierType.DoesNotExist,
							modifierNodeId: 0,
						});
						await self.sendToController(
							createMockZWaveRequestFrame(report, {
								ackRequested: false,
							}),
						);
						return { action: "fail" };
					}
				},
			};
			mockNode.defineBehavior(rejectModifyEmpty);
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			// Prime the driver cache with a credential that doesn't exist
			// on the mock device. A subsequent setCredential will use Modify.
			const priming = createDeferredPromise<void>();
			node.once("credential added", () => priming.resolve());
			await mockNode.sendToController(
				createMockZWaveRequestFrame(
					new UserCredentialCCCredentialReport({
						nodeId: mockController.ownNodeId,
						reportType:
							UserCredentialCredentialReportType.CredentialAdded,
						userId: 1,
						credentialType: UserCredentialType.PINCode,
						credentialSlot: 1,
						credentialReadBack: true,
						credentialData: Bytes.from("1111", "ascii"),
						modifierType: UserCredentialModifierType.Locally,
						modifierNodeId: 0,
					}),
					{ ackRequested: false },
				),
			);
			await priming;
			t.expect(
				node.accessControl!.getCredentialCached(
					UserCredentialType.PINCode,
					1,
				),
			).toBeDefined();

			const credEvent = createDeferredPromise<unknown>();
			node.on("credential deleted", (_node, args) =>
				credEvent.resolve(args),
			);

			await node.accessControl!.setCredential(
				1,
				UserCredentialType.PINCode,
				1,
				"9999",
			);

			t.expect(await credEvent).toMatchObject({
				userId: 1,
				credentialType: UserCredentialType.PINCode,
				credentialSlot: 1,
			});
			t.expect(
				node.accessControl!.getCredentialCached(
					UserCredentialType.PINCode,
					1,
				),
			).toBeUndefined();
		},
	},
);

const credentialValueIds = (type: UserCredentialType, slot: number) =>
	[
		UserCredentialCCValues.credential(type, slot),
		UserCredentialCCValues.credentialOwner(type, slot),
		UserCredentialCCValues.credentialModifierType(type, slot),
		UserCredentialCCValues.credentialModifierNodeId(type, slot),
	].map((value) => value.id);

integrationTest("getCredential for an empty slot does not cache a credential", {
	nodeCapabilities: {
		commandClasses: [
			CommandClasses.Version,
			ccCaps({
				ccId: CommandClasses["User Credential"],
				isSupported: true,
				version: 1,
				numberOfSupportedUsers: 10,
				supportedCredentialRules: [UserCredentialRule.Single],
				maxUserNameLength: 0,
				supportsAllUsersChecksum: false,
				supportsUserChecksum: false,
				supportsAdminCode: false,
				supportedCredentialTypes: new Map([
					[UserCredentialType.PINCode, defaultPINCapability],
				]),
			}),
		],
	},

	testBody: async (t, driver, node, mockController, mockNode) => {
		const result = await node.accessControl!.getCredential(
			UserCredentialType.PINCode,
			5,
		);
		t.expect(result).toBeUndefined();
		mockNode.assertReceivedControllerFrame(
			(frame) =>
				frame.type === MockZWaveFrameType.Request
				&& frame.payload instanceof UserCredentialCCCredentialGet
				&& frame.payload.credentialSlot === 5,
			{ errorMessage: "Expected a Credential Get for slot 5" },
		);

		for (const valueId of credentialValueIds(
			UserCredentialType.PINCode,
			5,
		)) {
			t.expect(node.getValue(valueId)).toBeUndefined();
		}
		t.expect(node.accessControl!.getAllCredentialsCached()).toEqual([]);
	},
});

integrationTest(
	"getCredential for an empty slot removes a stale cached credential",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 0,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			// Prime the driver cache with a credential that doesn't exist
			// on the mock device
			const priming = createDeferredPromise<void>();
			node.once("credential added", () => priming.resolve());
			await mockNode.sendToController(
				createMockZWaveRequestFrame(
					new UserCredentialCCCredentialReport({
						nodeId: mockController.ownNodeId,
						reportType:
							UserCredentialCredentialReportType.CredentialAdded,
						userId: 1,
						credentialType: UserCredentialType.PINCode,
						credentialSlot: 5,
						credentialReadBack: true,
						credentialData: Bytes.from("1111", "ascii"),
						modifierType: UserCredentialModifierType.Locally,
						modifierNodeId: 0,
					}),
					{ ackRequested: false },
				),
			);
			await priming;
			t.expect(
				node.accessControl!.getCredentialCached(
					UserCredentialType.PINCode,
					5,
				),
			).toBeDefined();

			const result = await node.accessControl!.getCredential(
				UserCredentialType.PINCode,
				5,
			);
			t.expect(result).toBeUndefined();

			for (const valueId of credentialValueIds(
				UserCredentialType.PINCode,
				5,
			)) {
				t.expect(node.getValue(valueId)).toBeUndefined();
			}
			t.expect(
				node.accessControl!.getCredentialCached(
					UserCredentialType.PINCode,
					5,
				),
			).toBeUndefined();
		},
	},
);

const userValueIds = (userId: number) =>
	[
		UserCredentialCCValues.userType(userId),
		UserCredentialCCValues.userActive(userId),
		UserCredentialCCValues.credentialRule(userId),
		UserCredentialCCValues.expiringTimeoutMinutes(userId),
		UserCredentialCCValues.userName(userId),
		UserCredentialCCValues.userModifierType(userId),
		UserCredentialCCValues.userModifierNodeId(userId),
	].map((value) => value.id);

integrationTest("getUser for a non-existing user does not cache a user", {
	nodeCapabilities: {
		commandClasses: [
			CommandClasses.Version,
			ccCaps({
				ccId: CommandClasses["User Credential"],
				isSupported: true,
				version: 1,
				numberOfSupportedUsers: 10,
				supportedCredentialRules: [UserCredentialRule.Single],
				maxUserNameLength: 32,
				supportsAllUsersChecksum: false,
				supportsUserChecksum: false,
				supportsAdminCode: false,
				supportedCredentialTypes: new Map([
					[UserCredentialType.PINCode, defaultPINCapability],
				]),
			}),
		],
	},

	testBody: async (t, driver, node, mockController, mockNode) => {
		const result = await node.accessControl!.getUser(3);
		t.expect(result).toBeUndefined();

		for (const valueId of userValueIds(3)) {
			t.expect(node.getValue(valueId)).toBeUndefined();
		}
		t.expect(node.accessControl!.getUsersCached()).toEqual([]);
	},
});

integrationTest(
	"getUser for a non-existing user removes the stale cached user and their credentials",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 32,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			// Prime the driver cache with a user and credential that don't
			// exist on the mock device
			const userAdded = createDeferredPromise<void>();
			node.once("user added", () => userAdded.resolve());
			await mockNode.sendToController(
				createMockZWaveRequestFrame(
					new UserCredentialCCUserReport({
						nodeId: mockController.ownNodeId,
						reportType: UserCredentialUserReportType.UserAdded,
						modifierType: UserCredentialModifierType.Locally,
						modifierNodeId: 0,
						userId: 3,
						userType: UserCredentialUserType.General,
						active: true,
						credentialRule: UserCredentialRule.Single,
						expiringTimeoutMinutes: 0,
						nameEncoding: UserCredentialNameEncoding.ASCII,
						userName: "Bob",
					}),
					{ ackRequested: false },
				),
			);
			await userAdded;

			const credentialAdded = createDeferredPromise<void>();
			node.once("credential added", () => credentialAdded.resolve());
			await mockNode.sendToController(
				createMockZWaveRequestFrame(
					new UserCredentialCCCredentialReport({
						nodeId: mockController.ownNodeId,
						reportType:
							UserCredentialCredentialReportType.CredentialAdded,
						userId: 3,
						credentialType: UserCredentialType.PINCode,
						credentialSlot: 1,
						credentialReadBack: true,
						credentialData: Bytes.from("1111", "ascii"),
						modifierType: UserCredentialModifierType.Locally,
						modifierNodeId: 0,
					}),
					{ ackRequested: false },
				),
			);
			await credentialAdded;
			t.expect(node.accessControl!.getUserCached(3)).toBeDefined();

			const result = await node.accessControl!.getUser(3);
			t.expect(result).toBeUndefined();

			for (const valueId of userValueIds(3)) {
				t.expect(node.getValue(valueId)).toBeUndefined();
			}
			for (const valueId of credentialValueIds(
				UserCredentialType.PINCode,
				1,
			)) {
				t.expect(node.getValue(valueId)).toBeUndefined();
			}
		},
	},
);

// =============================================================================
// Set-type commands use correct CC commands
// =============================================================================

integrationTest("setUser sends UserSet with Add operationType for new users", {
	nodeCapabilities: {
		commandClasses: [
			CommandClasses.Version,
			ccCaps({
				ccId: CommandClasses["User Credential"],
				isSupported: true,
				version: 1,
				numberOfSupportedUsers: 10,
				supportedCredentialRules: [UserCredentialRule.Single],
				maxUserNameLength: 32,
				supportsAllUsersChecksum: false,
				supportsUserChecksum: false,
				supportsAdminCode: false,
				supportedCredentialTypes: new Map([
					[UserCredentialType.PINCode, defaultPINCapability],
				]),
			}),
		],
	},

	testBody: async (t, driver, node, mockController, mockNode) => {
		await node.accessControl!.setUser(1, {
			active: true,
			userType: UserCredentialUserType.General,
			userName: "Charlie",
		});

		mockNode.assertReceivedControllerFrame(
			(frame) =>
				frame.type === MockZWaveFrameType.Request
				&& frame.payload instanceof UserCredentialCCUserSet
				&& frame.payload.operationType
					=== UserCredentialOperationType.Add
				&& frame.payload.userId === 1,
			{
				errorMessage: "Should have sent UserSet with Add operation",
			},
		);
	},
});

integrationTest("addUser without credential sends only UserSet (Add) on U3C", {
	nodeCapabilities: {
		commandClasses: [
			CommandClasses.Version,
			ccCaps({
				ccId: CommandClasses["User Credential"],
				isSupported: true,
				version: 1,
				numberOfSupportedUsers: 10,
				supportedCredentialRules: [UserCredentialRule.Single],
				maxUserNameLength: 32,
				supportsAllUsersChecksum: false,
				supportsUserChecksum: false,
				supportsAdminCode: false,
				supportedCredentialTypes: new Map([
					[UserCredentialType.PINCode, defaultPINCapability],
				]),
			}),
		],
	},

	testBody: async (t, driver, node, mockController, mockNode) => {
		const userEvent = createDeferredPromise<unknown>();
		node.on("user added", (_node, args) => userEvent.resolve(args));
		let credEmitted = false;
		node.on("credential added", () => {
			credEmitted = true;
		});

		const result = await node.accessControl!.addUser(1, {
			active: true,
			userType: UserCredentialUserType.General,
			userName: "Alice",
		});

		t.expect(result.user).toBe(SetUserResult.OK);
		t.expect(result.credential).toBeUndefined();

		t.expect(await userEvent).toMatchObject({
			userId: 1,
			active: true,
			userType: UserCredentialUserType.General,
			userName: "Alice",
		});
		t.expect(credEmitted).toBe(false);

		mockNode.assertReceivedControllerFrame(
			(frame) =>
				frame.type === MockZWaveFrameType.Request
				&& frame.payload instanceof UserCredentialCCUserSet
				&& frame.payload.operationType
					=== UserCredentialOperationType.Add
				&& frame.payload.userId === 1,
			{
				errorMessage: "Should have sent UserSet with Add operation",
			},
		);

		mockNode.assertReceivedControllerFrame(
			(frame) =>
				frame.type === MockZWaveFrameType.Request
				&& frame.payload instanceof UserCredentialCCCredentialSet,
			{
				noMatch: true,
				errorMessage:
					"Should not have sent a CredentialSet when no credential was provided",
			},
		);
	},
});

integrationTest(
	"addUser with credential sends UserSet (Add) then CredentialSet (Add) on U3C",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 32,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const userEvent = createDeferredPromise<unknown>();
			const credEvent = createDeferredPromise<unknown>();
			node.on("user added", (_node, args) => userEvent.resolve(args));
			node.on("credential added", (_node, args) =>
				credEvent.resolve(args),
			);

			const result = await node.accessControl!.addUser(
				2,
				{
					active: true,
					userType: UserCredentialUserType.General,
					userName: "Bob",
				},
				{
					type: UserCredentialType.PINCode,
					slot: 2,
					data: "4321",
				},
			);

			t.expect(result.user).toBe(SetUserResult.OK);
			t.expect(result.credential).toBe(SetCredentialResult.OK);

			t.expect(await userEvent).toMatchObject({
				userId: 2,
				active: true,
				userType: UserCredentialUserType.General,
				userName: "Bob",
			});
			t.expect(await credEvent).toMatchObject({
				userId: 2,
				credentialType: UserCredentialType.PINCode,
				credentialSlot: 2,
				data: "4321",
			});

			mockNode.assertReceivedControllerFrame(
				(frame) =>
					frame.type === MockZWaveFrameType.Request
					&& frame.payload instanceof UserCredentialCCUserSet
					&& frame.payload.operationType
						=== UserCredentialOperationType.Add
					&& frame.payload.userId === 2,
				{
					errorMessage: "Should have sent UserSet with Add operation",
				},
			);

			mockNode.assertReceivedControllerFrame(
				(frame) =>
					frame.type === MockZWaveFrameType.Request
					&& frame.payload instanceof UserCredentialCCCredentialSet
					&& frame.payload.operationType
						=== UserCredentialOperationType.Add
					&& frame.payload.userId === 2
					&& frame.payload.credentialType
						=== UserCredentialType.PINCode
					&& frame.payload.credentialSlot === 2,
				{
					errorMessage:
						"Should have sent CredentialSet with Add operation",
				},
			);
		},
	},
);

integrationTest(
	"setCredential sends CredentialSet with Add operationType for new credentials",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 0,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			await node.accessControl!.setCredential(
				1,
				UserCredentialType.PINCode,
				1,
				"4567",
			);

			mockNode.assertReceivedControllerFrame(
				(frame) =>
					frame.type === MockZWaveFrameType.Request
					&& frame.payload instanceof UserCredentialCCCredentialSet
					&& frame.payload.operationType
						=== UserCredentialOperationType.Add
					&& frame.payload.userId === 1
					&& frame.payload.credentialType
						=== UserCredentialType.PINCode
					&& frame.payload.credentialSlot === 1,
				{
					errorMessage:
						"Should have sent CredentialSet with Add operation",
				},
			);
		},
	},
);

integrationTest("deleteUser sends UserSet with Delete operationType", {
	nodeCapabilities: {
		commandClasses: [
			CommandClasses.Version,
			ccCaps({
				ccId: CommandClasses["User Credential"],
				isSupported: true,
				version: 1,
				numberOfSupportedUsers: 10,
				supportedCredentialRules: [UserCredentialRule.Single],
				maxUserNameLength: 0,
				supportsAllUsersChecksum: false,
				supportsUserChecksum: false,
				supportsAdminCode: false,
				supportedCredentialTypes: new Map([
					[UserCredentialType.PINCode, defaultPINCapability],
				]),
			}),
		],
	},

	testBody: async (t, driver, node, mockController, mockNode) => {
		await node.accessControl!.deleteUser(5);

		mockNode.assertReceivedControllerFrame(
			(frame) =>
				frame.type === MockZWaveFrameType.Request
				&& frame.payload instanceof UserCredentialCCUserSet
				&& frame.payload.operationType
					=== UserCredentialOperationType.Delete
				&& frame.payload.userId === 5,
			{
				errorMessage: "Should have sent UserSet with Delete operation",
			},
		);
	},
});

integrationTest(
	"deleteAllUsers sends UserSet with Delete operationType and userId 0",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 0,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			await node.accessControl!.deleteAllUsers();

			mockNode.assertReceivedControllerFrame(
				(frame) =>
					frame.type === MockZWaveFrameType.Request
					&& frame.payload instanceof UserCredentialCCUserSet
					&& frame.payload.operationType
						=== UserCredentialOperationType.Delete
					&& frame.payload.userId === 0,
				{
					errorMessage:
						"Should have sent UserSet Delete with userId 0",
				},
			);
		},
	},
);

integrationTest(
	"deleteCredential sends CredentialSet with Delete operationType",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 0,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			await node.accessControl!.deleteCredential(
				1,
				UserCredentialType.PINCode,
				1,
			);

			mockNode.assertReceivedControllerFrame(
				(frame) =>
					frame.type === MockZWaveFrameType.Request
					&& frame.payload instanceof UserCredentialCCCredentialSet
					&& frame.payload.operationType
						=== UserCredentialOperationType.Delete
					&& frame.payload.userId === 1
					&& frame.payload.credentialType
						=== UserCredentialType.PINCode
					&& frame.payload.credentialSlot === 1,
				{
					errorMessage: "Should have sent CredentialSet Delete",
				},
			);
		},
	},
);

integrationTest("setAdminCode sends AdminPinCodeSet", {
	nodeCapabilities: {
		commandClasses: [
			CommandClasses.Version,
			ccCaps({
				ccId: CommandClasses["User Credential"],
				isSupported: true,
				version: 1,
				numberOfSupportedUsers: 10,
				supportedCredentialRules: [UserCredentialRule.Single],
				maxUserNameLength: 0,
				supportsAllUsersChecksum: false,
				supportsUserChecksum: false,
				supportsAdminCode: true,
				supportedCredentialTypes: new Map([
					[UserCredentialType.PINCode, defaultPINCapability],
				]),
			}),
		],
	},

	testBody: async (t, driver, node, mockController, mockNode) => {
		await node.accessControl!.setAdminCode("9876");

		mockNode.assertReceivedControllerFrame(
			(frame) =>
				frame.type === MockZWaveFrameType.Request
				&& frame.payload instanceof UserCredentialCCAdminPinCodeSet,
			{
				errorMessage: "Should have sent AdminPinCodeSet",
			},
		);
	},
});

integrationTest("getAdminCode sends AdminPinCodeGet", {
	nodeCapabilities: {
		commandClasses: [
			CommandClasses.Version,
			ccCaps({
				ccId: CommandClasses["User Credential"],
				isSupported: true,
				version: 1,
				numberOfSupportedUsers: 10,
				supportedCredentialRules: [UserCredentialRule.Single],
				maxUserNameLength: 0,
				supportsAllUsersChecksum: false,
				supportsUserChecksum: false,
				supportsAdminCode: true,
				supportedCredentialTypes: new Map([
					[UserCredentialType.PINCode, defaultPINCapability],
				]),
			}),
		],
	},

	testBody: async (t, driver, node, mockController, mockNode) => {
		await node.accessControl!.getAdminCode();

		mockNode.assertReceivedControllerFrame(
			(frame) =>
				frame.type === MockZWaveFrameType.Request
				&& frame.payload instanceof UserCredentialCCAdminPinCodeGet,
			{
				errorMessage: "Should have sent AdminPinCodeGet",
			},
		);
	},
});

const defaultDeleteTestCaps = {
	ccId: CommandClasses["User Credential"],
	isSupported: true,
	version: 1,
	numberOfSupportedUsers: 10,
	supportedCredentialRules: [UserCredentialRule.Single],
	maxUserNameLength: 32,
	supportsAllUsersChecksum: false,
	supportsUserChecksum: false,
	supportsAdminCode: false,
	supportedCredentialTypes: new Map([
		[UserCredentialType.PINCode, defaultPINCapability],
	]),
};

/** Creates a user and credential via the API, waits for the reports to be cached */
async function populateUserAndCredential(
	node: Parameters<Parameters<typeof integrationTest>[1]["testBody"]>[2],
) {
	const userCreated = createDeferredPromise<void>();
	node.once("user added", () => userCreated.resolve());
	await node.accessControl!.setUser(1, {
		active: true,
		userType: UserCredentialUserType.General,
		userName: "Test",
	});
	await userCreated;

	const credCreated = createDeferredPromise<void>();
	node.once("credential added", () => credCreated.resolve());
	await node.accessControl!.setCredential(
		1,
		UserCredentialType.PINCode,
		1,
		"1234",
	);
	await credCreated;
}

integrationTest(
	"deleteCredentials purges cached credentials before emitting the filtered bulk delete event",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps(defaultDeleteTestCaps),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			await populateUserAndCredential(node);

			t.expect(node.accessControl!.getAllCredentialsCached().length).toBe(
				1,
			);

			const cacheAtEvent = createDeferredPromise<number>();
			node.once("credential deleted", () => {
				cacheAtEvent.resolve(
					node.accessControl!.getAllCredentialsCached().length,
				);
			});

			const result = await node.accessControl!.deleteCredentials({
				credentialType: UserCredentialType.PINCode,
			});
			t.expect(result).toBe(SetCredentialResult.OK);

			t.expect(await cacheAtEvent).toBe(0);
			t.expect(node.accessControl!.getAllCredentialsCached().length).toBe(
				0,
			);
			t.expect(node.accessControl!.getUserCached(1)).toBeDefined();
		},
	},
);

integrationTest("deleteUser purges cached credentials (unsupervised)", {
	nodeCapabilities: {
		commandClasses: [CommandClasses.Version, ccCaps(defaultDeleteTestCaps)],
	},

	testBody: async (t, driver, node, mockController, mockNode) => {
		await populateUserAndCredential(node);

		// Verify data is cached
		t.expect(node.accessControl!.getUserCached(1)).toBeDefined();
		t.expect(
			node.accessControl!.getCredentialsForUserCached(1).length,
		).toBe(1);

		const deleted = createDeferredPromise<void>();
		node.once("user deleted", () => deleted.resolve());
		await node.accessControl!.deleteUser(1);
		await deleted;

		t.expect(node.accessControl!.getUserCached(1)).toBeUndefined();
		t.expect(
			node.accessControl!.getCredentialsForUserCached(1).length,
		).toBe(0);
	},
});

integrationTest(
	"deleteUser does not purge cached credentials when the node does not respond",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps(defaultDeleteTestCaps),
			],
		},

		customSetup: async (driver, controller, mockNode) => {
			// Stop any default response to UserSet Delete. Without a UserReport,
			// the setUser API call resolves with an undefined result, which the
			// feature API must treat as a failure (do not purge the cache).
			const dropUserDelete: MockNodeBehavior = {
				handleCC(controller, self, receivedCC) {
					if (
						receivedCC instanceof UserCredentialCCUserSet
						&& receivedCC.operationType
							=== UserCredentialOperationType.Delete
					) {
						return { action: "stop" };
					}
				},
			};
			mockNode.defineBehavior(dropUserDelete);
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			await populateUserAndCredential(node);

			t.expect(node.accessControl!.getUserCached(1)).toBeDefined();
			t.expect(
				node.accessControl!.getCredentialsForUserCached(1).length,
			).toBe(1);

			const result = await node.accessControl!.deleteUser(1);
			t.expect(result).toBe(SetUserResult.Error_Unknown);

			// Command had no response — cache must remain intact
			t.expect(node.accessControl!.getUserCached(1)).toBeDefined();
			t.expect(
				node.accessControl!.getCredentialsForUserCached(1).length,
			).toBe(1);
		},
	},
);

integrationTest(
	"deleteAllUsers purges the cache before emitting the bulk delete event",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps(defaultDeleteTestCaps),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			await populateUserAndCredential(node);

			t.expect(node.accessControl!.getUsersCached().length).toBe(1);
			t.expect(
				node.accessControl!.getCredentialsForUserCached(1).length,
			).toBe(1);

			const cacheAtEvent = createDeferredPromise<{
				users: number;
				credentials: number;
			}>();
			node.once("user deleted", () => {
				cacheAtEvent.resolve({
					users: node.accessControl!.getUsersCached().length,
					credentials:
						node.accessControl!.getCredentialsForUserCached(1)
							.length,
				});
			});

			const result = await node.accessControl!.deleteAllUsers();
			t.expect(result).toBe(SetUserResult.OK);

			t.expect(await cacheAtEvent).toStrictEqual({
				users: 0,
				credentials: 0,
			});
		},
	},
);

integrationTest(
	"deleteAllUsers purges all cached users and credentials (unsupervised)",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps(defaultDeleteTestCaps),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			await populateUserAndCredential(node);

			t.expect(node.accessControl!.getUsersCached().length).toBe(1);
			t.expect(
				node.accessControl!.getCredentialsForUserCached(1).length,
			).toBe(1);

			// deleteAllUsers returns after the API call completes;
			// the purge happens synchronously before returning
			await node.accessControl!.deleteAllUsers();

			t.expect(node.accessControl!.getUsersCached().length).toBe(0);
			t.expect(
				node.accessControl!.getCredentialsForUserCached(1).length,
			).toBe(0);
		},
	},
);

integrationTest(
	"deleteAllUsers does not purge when the node does not respond",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps(defaultDeleteTestCaps),
			],
		},

		customSetup: async (driver, controller, mockNode) => {
			const dropUserDelete: MockNodeBehavior = {
				handleCC(controller, self, receivedCC) {
					if (
						receivedCC instanceof UserCredentialCCUserSet
						&& receivedCC.operationType
							=== UserCredentialOperationType.Delete
					) {
						return { action: "stop" };
					}
				},
			};
			mockNode.defineBehavior(dropUserDelete);
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			await populateUserAndCredential(node);

			t.expect(node.accessControl!.getUsersCached().length).toBe(1);
			t.expect(
				node.accessControl!.getCredentialsForUserCached(1).length,
			).toBe(1);

			const result = await node.accessControl!.deleteAllUsers();
			t.expect(result).toBe(SetUserResult.Error_Unknown);

			// Command had no response — cache must remain intact
			t.expect(node.accessControl!.getUsersCached().length).toBe(1);
			t.expect(
				node.accessControl!.getCredentialsForUserCached(1).length,
			).toBe(1);
		},
	},
);

integrationTest(
	"getAllCredentials purges leading, interior, and trailing orphaned credentials",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 32,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const userCreated = createDeferredPromise<void>();
			node.once("user added", () => userCreated.resolve());
			await node.accessControl!.setUser(1, {
				active: true,
				userType: UserCredentialUserType.General,
				userName: "Alice",
			});
			await userCreated;

			for (const slot of [1, 2, 3, 4, 5]) {
				const added = createDeferredPromise<void>();
				node.once("credential added", () => added.resolve());
				await node.accessControl!.setCredential(
					1,
					UserCredentialType.PINCode,
					slot,
					`000${slot}`,
				);
				await added;
			}
			t.expect(node.accessControl!.getAllCredentialsCached().length).toBe(
				5,
			);

			// Delete slots 1 (leading), 3 (interior) and 5 (trailing) directly on
			// the device so the driver's cache is stale.
			for (const slot of [1, 3, 5]) {
				mockNode.state.delete(
					`UserCredential_cred_${UserCredentialType.PINCode}_${slot}`,
				);
			}

			const fresh = await node.accessControl!.getAllCredentials();
			t.expect(
				fresh.map((c) => c.slot).toSorted((a, b) => a - b),
			).toStrictEqual([2, 4]);

			t.expect(
				node
					.accessControl!.getAllCredentialsCached()
					.map((c) => c.slot)
					.toSorted((a, b) => a - b),
			).toStrictEqual([2, 4]);
			for (const slot of [1, 3, 5]) {
				t.expect(
					node.accessControl!.getCredentialCached(
						UserCredentialType.PINCode,
						slot,
					),
				).toBeUndefined();
			}
		},
	},
);

integrationTest(
	"getAllCredentials scans the value DB once for all purges of a walk",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps(defaultDeleteTestCaps),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			// Cache five credentials
			await populateUsers(node, [1]);
			for (const slot of [1, 2, 3, 4, 5]) {
				const added = createDeferredPromise<void>();
				node.once("credential added", () => added.resolve());
				await node.accessControl!.setCredential(
					1,
					UserCredentialType.PINCode,
					slot,
					`000${slot}`,
				);
				await added;
			}

			// Delete slots 1, 3 and 5 on the node so the walk purges three ranges
			for (const slot of [1, 3, 5]) {
				mockNode.state.delete(
					`UserCredential_cred_${UserCredentialType.PINCode}_${slot}`,
				);
			}

			// Walk the credentials and count the scans over all values of the node
			const scanSpies = (
				[
					"findValues",
					"getValues",
					"findMetadata",
					"getAllMetadata",
				] as const
			).map((method) => vi.spyOn(node.valueDB, method));
			const fresh = await node.accessControl!.getAllCredentials();
			const scans = scanSpies.reduce(
				(sum, spy) => sum + spy.mock.calls.length,
				0,
			);

			// The walk keeps slots 2 and 4 and scans once
			t.expect(fresh.map((c) => c.slot)).toStrictEqual([2, 4]);
			t.expect(
				node
					.accessControl!.getAllCredentialsCached()
					.map((c) => c.slot),
			).toStrictEqual([2, 4]);
			t.expect(scans).toBe(1);
		},
	},
);

integrationTest(
	"getAllCredentials keeps the cached credentials of a type whose last slot 65535 is in use",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					...defaultDeleteTestCaps,
					supportedCredentialTypes: new Map([
						[
							UserCredentialType.PINCode,
							{
								...defaultPINCapability,
								numberOfCredentialSlots: 0xffff,
							},
						],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			// Cache a credential in the first and in the last slot
			await populateUsers(node, [1]);
			for (const slot of [1, 0xffff]) {
				const added = createDeferredPromise<void>();
				node.once("credential added", () => added.resolve());
				await node.accessControl!.setCredential(
					1,
					UserCredentialType.PINCode,
					slot,
					String(slot).padStart(4, "0"),
				);
				await added;
			}

			// Walk the credentials. The walk ends on slot 65535.
			const fresh = await node.accessControl!.getAllCredentials();

			// Both credentials are reported and stay cached
			t.expect(fresh.map((c) => c.slot)).toStrictEqual([1, 0xffff]);
			t.expect(
				node
					.accessControl!.getAllCredentialsCached()
					.map((c) => c.slot),
			).toStrictEqual([1, 0xffff]);
		},
	},
);

integrationTest(
	"getAllCredentials purges orphans across a credential type boundary",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 32,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
						[UserCredentialType.Password, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const userCreated = createDeferredPromise<void>();
			node.once("user added", () => userCreated.resolve());
			await node.accessControl!.setUser(1, {
				active: true,
				userType: UserCredentialUserType.General,
				userName: "Alice",
			});
			await userCreated;

			for (const [type, slot] of [
				[UserCredentialType.PINCode, 1],
				[UserCredentialType.PINCode, 2],
				[UserCredentialType.Password, 1],
				[UserCredentialType.Password, 2],
			] as const) {
				const added = createDeferredPromise<void>();
				node.once("credential added", () => added.resolve());
				await node.accessControl!.setCredential(
					1,
					type,
					slot,
					`000${slot}`,
				);
				await added;
			}

			// Delete the tail of the PIN type and the lead-in of the Password type.
			mockNode.state.delete(
				`UserCredential_cred_${UserCredentialType.PINCode}_2`,
			);
			mockNode.state.delete(
				`UserCredential_cred_${UserCredentialType.Password}_1`,
			);

			const fresh = await node.accessControl!.getAllCredentials();
			t.expect(fresh.map((c) => `${c.type}:${c.slot}`)).toStrictEqual([
				`${UserCredentialType.PINCode}:1`,
				`${UserCredentialType.Password}:2`,
			]);

			t.expect(
				node.accessControl!.getCredentialCached(
					UserCredentialType.PINCode,
					2,
				),
			).toBeUndefined();
			t.expect(
				node.accessControl!.getCredentialCached(
					UserCredentialType.Password,
					1,
				),
			).toBeUndefined();
		},
	},
);

integrationTest(
	"getCredentialsForUser purges only the queried user's orphaned credentials",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 32,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			for (const userId of [1, 2]) {
				const uc = createDeferredPromise<void>();
				node.once("user added", () => uc.resolve());
				await node.accessControl!.setUser(userId, {
					active: true,
					userType: UserCredentialUserType.General,
					userName: `U${userId}`,
				});
				await uc;
			}

			// user 1 owns slots 1 and 3; user 2 owns slot 2, sitting in user 1's gap.
			for (const [userId, slot] of [
				[1, 1],
				[2, 2],
				[1, 3],
			] as const) {
				const added = createDeferredPromise<void>();
				node.once("credential added", () => added.resolve());
				await node.accessControl!.setCredential(
					userId,
					UserCredentialType.PINCode,
					slot,
					`000${slot}`,
				);
				await added;
			}

			// Delete user 1's slot 3 on the device only.
			mockNode.state.delete(
				`UserCredential_cred_${UserCredentialType.PINCode}_3`,
			);

			const fresh = await node.accessControl!.getCredentialsForUser(1);
			t.expect(fresh.map((c) => c.slot)).toStrictEqual([1]);

			t.expect(
				node.accessControl!.getCredentialCached(
					UserCredentialType.PINCode,
					3,
				),
			).toBeUndefined();
			// User 2's credential in the gap must survive.
			t.expect(
				node.accessControl!.getCredentialCached(
					UserCredentialType.PINCode,
					2,
				),
			).toMatchObject({ userId: 2, slot: 2 });
		},
	},
);

integrationTest(
	"getCredentialsByType purges the filtered type's tail past a type boundary",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 32,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
						[UserCredentialType.Password, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const userCreated = createDeferredPromise<void>();
			node.once("user added", () => userCreated.resolve());
			await node.accessControl!.setUser(1, {
				active: true,
				userType: UserCredentialUserType.General,
				userName: "Alice",
			});
			await userCreated;

			for (const [type, slot] of [
				[UserCredentialType.PINCode, 1],
				[UserCredentialType.PINCode, 2],
				[UserCredentialType.PINCode, 3],
				[UserCredentialType.Password, 1],
			] as const) {
				const added = createDeferredPromise<void>();
				node.once("credential added", () => added.resolve());
				await node.accessControl!.setCredential(
					1,
					type,
					slot,
					`000${slot}`,
				);
				await added;
			}

			// Delete the last PIN credential; the walk then crosses into Password.
			mockNode.state.delete(
				`UserCredential_cred_${UserCredentialType.PINCode}_3`,
			);

			const fresh = await node.accessControl!.getCredentialsByType(
				UserCredentialType.PINCode,
			);
			t.expect(fresh.map((c) => c.slot)).toStrictEqual([1, 2]);

			t.expect(
				node.accessControl!.getCredentialCached(
					UserCredentialType.PINCode,
					3,
				),
			).toBeUndefined();
			// The later type is out of scope and must be left untouched.
			t.expect(
				node.accessControl!.getCredentialCached(
					UserCredentialType.Password,
					1,
				),
			).toMatchObject({ slot: 1 });
		},
	},
);

integrationTest(
	"getCredentialsForUser with a type purges that type's tail past a type boundary",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 32,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
						[UserCredentialType.Password, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const userCreated = createDeferredPromise<void>();
			node.once("user added", () => userCreated.resolve());
			await node.accessControl!.setUser(1, {
				active: true,
				userType: UserCredentialUserType.General,
				userName: "Alice",
			});
			await userCreated;

			for (const [type, slot] of [
				[UserCredentialType.PINCode, 1],
				[UserCredentialType.PINCode, 2],
				[UserCredentialType.Password, 1],
			] as const) {
				const added = createDeferredPromise<void>();
				node.once("credential added", () => added.resolve());
				await node.accessControl!.setCredential(
					1,
					type,
					slot,
					`000${slot}`,
				);
				await added;
			}

			mockNode.state.delete(
				`UserCredential_cred_${UserCredentialType.PINCode}_2`,
			);

			const fresh = await node.accessControl!.getCredentialsForUser(
				1,
				UserCredentialType.PINCode,
			);
			t.expect(fresh.map((c) => c.slot)).toStrictEqual([1]);

			t.expect(
				node.accessControl!.getCredentialCached(
					UserCredentialType.PINCode,
					2,
				),
			).toBeUndefined();
			t.expect(
				node.accessControl!.getCredentialCached(
					UserCredentialType.Password,
					1,
				),
			).toMatchObject({ slot: 1 });
		},
	},
);

integrationTest(
	"getAllCredentials clears the cache when the node reports no credentials",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps({
					ccId: CommandClasses["User Credential"],
					isSupported: true,
					version: 1,
					numberOfSupportedUsers: 10,
					supportedCredentialRules: [UserCredentialRule.Single],
					maxUserNameLength: 32,
					supportsAllUsersChecksum: false,
					supportsUserChecksum: false,
					supportsAdminCode: false,
					supportedCredentialTypes: new Map([
						[UserCredentialType.PINCode, defaultPINCapability],
					]),
				}),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const userCreated = createDeferredPromise<void>();
			node.once("user added", () => userCreated.resolve());
			await node.accessControl!.setUser(1, {
				active: true,
				userType: UserCredentialUserType.General,
				userName: "Alice",
			});
			await userCreated;

			for (const slot of [1, 2]) {
				const added = createDeferredPromise<void>();
				node.once("credential added", () => added.resolve());
				await node.accessControl!.setCredential(
					1,
					UserCredentialType.PINCode,
					slot,
					`000${slot}`,
				);
				await added;
			}
			t.expect(node.accessControl!.getAllCredentialsCached().length).toBe(
				2,
			);

			// All credentials removed on the device; the node now reports empty.
			for (const slot of [1, 2]) {
				mockNode.state.delete(
					`UserCredential_cred_${UserCredentialType.PINCode}_${slot}`,
				);
			}

			const fresh = await node.accessControl!.getAllCredentials();
			t.expect(fresh).toStrictEqual([]);
			t.expect(
				node.accessControl!.getAllCredentialsCached(),
			).toStrictEqual([]);
		},
	},
);

/** Creates users with the given IDs via the API, waits for the reports to be cached */
async function populateUsers(
	node: Parameters<Parameters<typeof integrationTest>[1]["testBody"]>[2],
	userIds: number[],
) {
	for (const userId of userIds) {
		const userCreated = createDeferredPromise<void>();
		node.once("user added", () => userCreated.resolve());
		await node.accessControl!.setUser(userId, {
			active: true,
			userType: UserCredentialUserType.General,
			userName: `User ${userId}`,
		});
		await userCreated;
	}
}

integrationTest(
	"getUsers purges leading, interior, and trailing orphaned users",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps(defaultDeleteTestCaps),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			await populateUsers(node, [1, 2, 3, 4, 5]);

			const credCreated = createDeferredPromise<void>();
			node.once("credential added", () => credCreated.resolve());
			await node.accessControl!.setCredential(
				5,
				UserCredentialType.PINCode,
				1,
				"1234",
			);
			await credCreated;

			// Delete users 1 (leading), 3 (interior) and 5 (trailing) directly
			// on the device so the driver's cache is stale.
			for (const userId of [1, 3, 5]) {
				mockNode.state.delete(`UserCredential_user_${userId}`);
			}
			mockNode.state.delete(
				`UserCredential_cred_${UserCredentialType.PINCode}_1`,
			);

			const fresh = await node.accessControl!.getUsers();
			t.expect(fresh.map((u) => u.userId)).toStrictEqual([2, 4]);

			t.expect(
				node
					.accessControl!.getUsersCached()
					.map((u) => u.userId)
					.toSorted((a, b) => a - b),
			).toStrictEqual([2, 4]);
			t.expect(
				node.accessControl!.getAllCredentialsCached(),
			).toHaveLength(0);
		},
	},
);

integrationTest(
	"getUsers scans the value DB once when it purges several users and their credentials",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps(defaultDeleteTestCaps),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			// Cache five users with one credential each
			await populateUsers(node, [1, 2, 3, 4, 5]);
			for (const userId of [1, 2, 3, 4, 5]) {
				const added = createDeferredPromise<void>();
				node.once("credential added", () => added.resolve());
				await node.accessControl!.setCredential(
					userId,
					UserCredentialType.PINCode,
					userId,
					`000${userId}`,
				);
				await added;
			}

			// Delete users 1, 3 and 5 with their credentials on the node
			for (const userId of [1, 3, 5]) {
				mockNode.state.delete(`UserCredential_user_${userId}`);
				mockNode.state.delete(
					`UserCredential_cred_${UserCredentialType.PINCode}_${userId}`,
				);
			}

			// Walk the users and count the scans over all values of the node
			const scanSpies = (
				[
					"findValues",
					"getValues",
					"findMetadata",
					"getAllMetadata",
				] as const
			).map((method) => vi.spyOn(node.valueDB, method));
			const fresh = await node.accessControl!.getUsers();
			const scans = scanSpies.reduce(
				(sum, spy) => sum + spy.mock.calls.length,
				0,
			);

			// The purge keeps users 2 and 4 with their credentials and scans once
			t.expect(fresh.map((u) => u.userId)).toStrictEqual([2, 4]);
			t.expect(
				node.accessControl!.getUsersCached().map((u) => u.userId),
			).toStrictEqual([2, 4]);
			t.expect(
				node
					.accessControl!.getAllCredentialsCached()
					.map((c) => c.userId),
			).toStrictEqual([2, 4]);
			t.expect(scans).toBe(1);
		},
	},
);

integrationTest("getUsers purges all cached users when the node has no users", {
	nodeCapabilities: {
		commandClasses: [CommandClasses.Version, ccCaps(defaultDeleteTestCaps)],
	},

	testBody: async (t, driver, node, mockController, mockNode) => {
		await populateUsers(node, [1, 2]);

		for (const userId of [1, 2]) {
			mockNode.state.delete(`UserCredential_user_${userId}`);
		}

		const fresh = await node.accessControl!.getUsers();
		t.expect(fresh).toHaveLength(0);
		t.expect(node.accessControl!.getUsersCached()).toHaveLength(0);
	},
});

integrationTest("getUsers keeps cached users after an unanswered User Get", {
	nodeCapabilities: {
		commandClasses: [CommandClasses.Version, ccCaps(defaultDeleteTestCaps)],
	},

	customSetup: async (driver, controller, mockNode) => {
		const dropUserGet3: MockNodeBehavior = {
			handleCC(controller, self, receivedCC) {
				if (
					receivedCC instanceof UserCredentialCCUserGet
					&& receivedCC.userId === 3
				) {
					return { action: "stop" };
				}
			},
		};
		mockNode.defineBehavior(dropUserGet3);
	},

	testBody: async (t, driver, node, mockController, mockNode) => {
		await populateUsers(node, [1, 2, 3]);

		// The node now reports 3 as the user after 1, but never answers
		// the request for user 3.
		mockNode.state.delete("UserCredential_user_2");

		const fresh = await node.accessControl!.getUsers();
		t.expect(fresh.map((u) => u.userId)).toStrictEqual([1]);

		t.expect(
			node
				.accessControl!.getUsersCached()
				.map((u) => u.userId)
				.toSorted((a, b) => a - b),
		).toStrictEqual([1, 2, 3]);
	},
});

integrationTest(
	"getUsers follows the next user ID of a user deleted during the walk",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps(defaultDeleteTestCaps),
			],
		},

		customSetup: async (driver, controller, mockNode) => {
			// Delete users 2 and 4 right before the node answers their User Get
			const deleteBeforeGet: MockNodeBehavior = {
				handleCC(controller, self, receivedCC) {
					if (
						receivedCC instanceof UserCredentialCCUserGet
						&& (receivedCC.userId === 2 || receivedCC.userId === 4)
					) {
						self.state.delete(
							`UserCredential_user_${receivedCC.userId}`,
						);
					}
				},
			};
			mockNode.defineBehavior(deleteBeforeGet);
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			await populateUsers(node, [1, 2, 3, 4]);

			const fresh = await node.accessControl!.getUsers();
			t.expect(fresh.map((u) => u.userId)).toStrictEqual([1, 3]);

			t.expect(
				node
					.accessControl!.getUsersCached()
					.map((u) => u.userId)
					.toSorted((a, b) => a - b),
			).toStrictEqual([1, 3]);
		},
	},
);

integrationTest(
	"getAllCredentials follows the next pointer of a credential deleted during the walk",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps(defaultDeleteTestCaps),
			],
		},

		customSetup: async (driver, controller, mockNode) => {
			// Delete PIN slots 2 and 4 right before the node answers their
			// Credential Get
			const deleteBeforeGet: MockNodeBehavior = {
				handleCC(controller, self, receivedCC) {
					if (
						receivedCC instanceof UserCredentialCCCredentialGet
						&& receivedCC.credentialType
							=== UserCredentialType.PINCode
						&& (receivedCC.credentialSlot === 2
							|| receivedCC.credentialSlot === 4)
					) {
						self.state.delete(
							`UserCredential_cred_${UserCredentialType.PINCode}_${receivedCC.credentialSlot}`,
						);
					}
				},
			};
			mockNode.defineBehavior(deleteBeforeGet);
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			await populateUsers(node, [1]);
			for (const slot of [1, 2, 3, 4]) {
				const added = createDeferredPromise<void>();
				node.once("credential added", () => added.resolve());
				await node.accessControl!.setCredential(
					1,
					UserCredentialType.PINCode,
					slot,
					`000${slot}`,
				);
				await added;
			}

			const fresh = await node.accessControl!.getAllCredentials();
			t.expect(fresh.map((c) => c.slot)).toStrictEqual([1, 3]);

			t.expect(
				node
					.accessControl!.getAllCredentialsCached()
					.map((c) => c.slot)
					.toSorted((a, b) => a - b),
			).toStrictEqual([1, 3]);
		},
	},
);

integrationTest(
	"getUsers keeps credentials when an empty slot was cached with owner 0",
	{
		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				ccCaps(defaultDeleteTestCaps),
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			await populateUserAndCredential(node);

			// Querying an empty slot caches its owner as UUID 0
			await node.accessControl!.getCredential(
				UserCredentialType.PINCode,
				5,
			);

			const fresh = await node.accessControl!.getUsers();
			t.expect(fresh.map((u) => u.userId)).toStrictEqual([1]);
			t.expect(
				node.accessControl!.getCredentialCached(
					UserCredentialType.PINCode,
					1,
				),
			).toBeDefined();
		},
	},
);
