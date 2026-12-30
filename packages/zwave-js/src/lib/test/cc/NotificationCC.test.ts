import {
	CommandClass,
	NotificationCCEventSupportedReport,
	NotificationCCSupportedReport,
	NotificationCommand,
} from "@zwave-js/cc";
import { CommandClasses } from "@zwave-js/core";
import { test } from "vitest";

test("the SupportedReport command should ignore reserved bits", async (t) => {
	const cc = (await CommandClass.parse(
		Uint8Array.from([
			CommandClasses.Notification,
			NotificationCommand.SupportedReport,
			1, // bit mask length
			0b0000_0011, // bit 0 (not allocated), Smoke Alarm
		]),
		{ sourceNodeId: 2 } as any,
	)) as NotificationCCSupportedReport;
	t.expect(cc.constructor).toBe(NotificationCCSupportedReport);
	t.expect(cc.supportedNotificationTypes).toStrictEqual([0x01]);
});

test("the EventSupportedReport command should ignore reserved bits", async (t) => {
	const cc = (await CommandClass.parse(
		Uint8Array.from([
			CommandClasses.Notification,
			NotificationCommand.EventSupportedReport,
			0x01, // Smoke Alarm
			1, // bit mask length
			0b0000_0101, // bit 0 (not allocated), event 2
		]),
		{ sourceNodeId: 2 } as any,
	)) as NotificationCCEventSupportedReport;
	t.expect(cc.constructor).toBe(NotificationCCEventSupportedReport);
	t.expect(cc.supportedEvents).toStrictEqual([0x02]);
});
