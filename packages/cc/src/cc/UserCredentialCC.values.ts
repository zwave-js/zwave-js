// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses } from "@zwave-js/core";

import { V } from "../lib/Values.js";
import {
	type UserCredentialKeyLockerEntryType,
	type UserCredentialType,
} from "../lib/_Types.js";

// All of these values are internal, and not meant to be used by applications directly.
// To interact with user credentials, use the functionality on the ZWaveNode class.
export const UserCredentialCCValues = V.defineCCValues(
	CommandClasses["User Credential"],
	{
		// Internal capability values
		...V.staticProperty("supportedUsers", undefined, {
			internal: true,
		}),
		...V.staticProperty("supportedCredentialRules", undefined, {
			internal: true,
		}),
		...V.staticProperty("maxUserNameLength", undefined, {
			internal: true,
		}),
		...V.staticProperty("supportsUserSchedule", undefined, {
			internal: true,
		}),
		...V.staticProperty("supportsAllUsersChecksum", undefined, {
			internal: true,
		}),
		...V.staticProperty("supportsUserChecksum", undefined, {
			internal: true,
		}),
		...V.staticProperty("supportedUserNameEncodings", undefined, {
			internal: true,
		}),
		...V.staticProperty("supportedUserTypes", undefined, {
			internal: true,
		}),
		...V.staticProperty("supportsCredentialChecksum", undefined, {
			internal: true,
		}),
		...V.staticProperty("supportsAdminCode", undefined, {
			internal: true,
		}),
		...V.staticProperty("supportsAdminCodeDeactivation", undefined, {
			internal: true,
		}),
		...V.staticProperty("supportedCredentialTypes", undefined, {
			internal: true,
		}),
		...V.dynamicPropertyAndKeyWithName(
			"credentialCapabilities",
			"credentialCapabilities",
			(credentialType: UserCredentialType) => credentialType,
			({ property, propertyKey }) =>
				property === "credentialCapabilities"
				&& typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
		...V.staticProperty("allUsersChecksum", undefined, {
			internal: true,
		}),
		...V.staticProperty("supportedKeyLockerEntryTypes", undefined, {
			internal: true,
			minVersion: 2,
		}),
		...V.dynamicPropertyAndKeyWithName(
			"keyLockerCapabilities",
			"keyLockerCapabilities",
			(entryType: UserCredentialKeyLockerEntryType) => entryType,
			({ property, propertyKey }) =>
				property === "keyLockerCapabilities"
				&& typeof propertyKey === "number",
			undefined,
			{ internal: true, minVersion: 2 },
		),

		// Per-user values
		...V.dynamicPropertyAndKeyWithName(
			"userType",
			"userType",
			(userId: number) => userId,
			({ property, propertyKey }) =>
				property === "userType" && typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
		...V.dynamicPropertyAndKeyWithName(
			"userActive",
			"userActive",
			(userId: number) => userId,
			({ property, propertyKey }) =>
				property === "userActive" && typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
		...V.dynamicPropertyAndKeyWithName(
			"credentialRule",
			"credentialRule",
			(userId: number) => userId,
			({ property, propertyKey }) =>
				property === "credentialRule"
				&& typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
		...V.dynamicPropertyAndKeyWithName(
			"expiringTimeoutMinutes",
			"expiringTimeoutMinutes",
			(userId: number) => userId,
			({ property, propertyKey }) =>
				property === "expiringTimeoutMinutes"
				&& typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
		...V.dynamicPropertyAndKeyWithName(
			"userName",
			"userName",
			(userId: number) => userId,
			({ property, propertyKey }) =>
				property === "userName" && typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
		...V.dynamicPropertyAndKeyWithName(
			"userModifierType",
			"userModifierType",
			(userId: number) => userId,
			({ property, propertyKey }) =>
				property === "userModifierType"
				&& typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
		...V.dynamicPropertyAndKeyWithName(
			"userModifierNodeId",
			"userModifierNodeId",
			(userId: number) => userId,
			({ property, propertyKey }) =>
				property === "userModifierNodeId"
				&& typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
		...V.dynamicPropertyAndKeyWithName(
			"userChecksum",
			"userChecksum",
			(userId: number) => userId,
			({ property, propertyKey }) =>
				property === "userChecksum" && typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),

		// Per-credential owner info (keyed by type << 16 | slot)
		...V.dynamicPropertyAndKeyWithName(
			"credentialOwner",
			"credentialOwner",
			(type: UserCredentialType, slot: number) => (type << 16) | slot,
			({ property, propertyKey }) =>
				property === "credentialOwner"
				&& typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),

		// Per-credential modifier info (keyed by type << 16 | slot)
		...V.dynamicPropertyAndKeyWithName(
			"credentialModifierType",
			"credentialModifierType",
			(type: UserCredentialType, slot: number) => (type << 16) | slot,
			({ property, propertyKey }) =>
				property === "credentialModifierType"
				&& typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
		...V.dynamicPropertyAndKeyWithName(
			"credentialModifierNodeId",
			"credentialModifierNodeId",
			(type: UserCredentialType, slot: number) => (type << 16) | slot,
			({ property, propertyKey }) =>
				property === "credentialModifierNodeId"
				&& typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),

		// Per-credential values (keyed by type << 16 | slot)
		...V.dynamicPropertyAndKeyWithName(
			"credential",
			"credential",
			(type: UserCredentialType, slot: number) => (type << 16) | slot,
			({ property, propertyKey }) =>
				property === "credential" && typeof propertyKey === "number",
			undefined,
			{ internal: true, secret: true },
		),

		// Admin PIN Code
		...V.staticProperty("adminPinCode", undefined, {
			internal: true,
			secret: true,
		}),

		// V2 Key Locker entries
		...V.dynamicPropertyAndKeyWithName(
			"keyLockerEntry",
			"keyLockerEntry",
			(type: UserCredentialKeyLockerEntryType, slot: number) =>
				(type << 16) | slot,
			({ property, propertyKey }) =>
				property === "keyLockerEntry"
				&& typeof propertyKey === "number",
			undefined,
			{ internal: true, minVersion: 2 },
		),
	},
);
