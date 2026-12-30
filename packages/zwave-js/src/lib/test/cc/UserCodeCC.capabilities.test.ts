import {
	CommandClass,
	KeypadMode,
	UserCodeCCCapabilitiesReport,
	UserCodeCommand,
	UserIDStatus,
} from "@zwave-js/cc";
import { CommandClasses } from "@zwave-js/core";
import { test } from "vitest";

test("the CapabilitiesReport command should ignore reserved bits", async (t) => {
	const cc = (await CommandClass.parse(
		Uint8Array.from([
			CommandClasses["User Code"],
			UserCodeCommand.CapabilitiesReport,
			1, // user ID status bit mask length
			0b1110_0111, // Available, Enabled, Disabled, reserved statuses 5 to 7
			1, // keypad modes bit mask length
			0b1111_0011, // Normal, Vacation, reserved modes 4 to 7
			0, // supported keys bit mask length
		]),
		{ sourceNodeId: 2 } as any,
	)) as UserCodeCCCapabilitiesReport;
	t.expect(cc.constructor).toBe(UserCodeCCCapabilitiesReport);
	t.expect(cc.supportedUserIDStatuses).toStrictEqual([
		UserIDStatus.Available,
		UserIDStatus.Enabled,
		UserIDStatus.Disabled,
	]);
	t.expect(cc.supportedKeypadModes).toStrictEqual([
		KeypadMode.Normal,
		KeypadMode.Vacation,
	]);
});
