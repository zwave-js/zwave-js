// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses } from "@zwave-js/core";

import { V } from "../lib/Values.js";

export const AssociationGroupInfoCCValues = V.defineCCValues(
	CommandClasses["Association Group Information"],
	{
		...V.staticProperty("hasDynamicInfo", undefined, { internal: true }),
		...V.dynamicPropertyAndKeyWithName(
			"groupName",
			"name",
			(groupId: number) => groupId,
			({ property, propertyKey }) =>
				property === "name" && typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
		...V.dynamicPropertyAndKeyWithName(
			"groupInfo",
			"info",
			(groupId: number) => groupId,
			({ property, propertyKey }) =>
				property === "info" && typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
		...V.dynamicPropertyAndKeyWithName(
			"commands",
			"issuedCommands",
			(groupId: number) => groupId,
			({ property, propertyKey }) =>
				property === "issuedCommands"
				&& typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
	},
);
