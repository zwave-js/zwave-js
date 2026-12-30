import {
	AlarmSensorCCSupportedReport,
	AlarmSensorCommand,
	AlarmSensorType,
	CommandClass,
} from "@zwave-js/cc";
import { CommandClasses } from "@zwave-js/core";
import { test } from "vitest";

test("the SupportedReport command should ignore reserved bits", async (t) => {
	const cc = (await CommandClass.parse(
		Uint8Array.from([
			CommandClasses["Alarm Sensor"],
			AlarmSensorCommand.SupportedReport,
			2, // bit mask length
			0b1100_0010, // Smoke, reserved types 6 and 7
			0xff, // reserved types 8 to 15
		]),
		{ sourceNodeId: 2 } as any,
	)) as AlarmSensorCCSupportedReport;
	t.expect(cc.constructor).toBe(AlarmSensorCCSupportedReport);
	t.expect(cc.supportedSensorTypes).toStrictEqual([AlarmSensorType.Smoke]);
});
