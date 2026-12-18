// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.

import { CommandClasses } from "@zwave-js/core";

import { V } from "../lib/Values.js";
import { type ScheduleEntryLockScheduleKind } from "../lib/_Types.js";

export const ScheduleEntryLockCCValues = V.defineCCValues(
	CommandClasses["Schedule Entry Lock"],
	{
		...V.staticProperty("numWeekDaySlots", undefined, { internal: true }),
		...V.staticProperty("numYearDaySlots", undefined, { internal: true }),
		...V.staticProperty("numDailyRepeatingSlots", undefined, {
			internal: true,
		}),
		...V.dynamicPropertyAndKeyWithName(
			"userEnabled",
			"userEnabled",
			(userId: number) => userId,
			({ property, propertyKey }) =>
				property === "userEnabled" && typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
		...V.dynamicPropertyAndKeyWithName(
			"scheduleKind",
			"scheduleKind",
			(userId: number) => userId,
			({ property, propertyKey }) =>
				property === "scheduleKind" && typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
		...V.dynamicPropertyAndKeyWithName(
			"schedule",
			"schedule",
			(
				scheduleKind: ScheduleEntryLockScheduleKind,
				userId: number,
				slotId: number,
			) => (scheduleKind << 16) | (userId << 8) | slotId,
			({ property, propertyKey }) =>
				property === "schedule" && typeof propertyKey === "number",
			undefined,
			{ internal: true },
		),
	},
);
