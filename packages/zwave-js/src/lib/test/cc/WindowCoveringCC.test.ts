import {
	CommandClass,
	WindowCoveringCCSupportedReport,
	WindowCoveringCommand,
	WindowCoveringParameter,
} from "@zwave-js/cc";
import { CommandClasses } from "@zwave-js/core";
import { test } from "vitest";

test("the SupportedReport command should ignore reserved bits", async (t) => {
	const cc = (await CommandClass.parse(
		Uint8Array.from([
			CommandClasses["Window Covering"],
			WindowCoveringCommand.SupportedReport,
			4, // bit mask length
			0b0000_0010, // Outbound Left
			0, // parameters 8 to 15
			0, // parameters 16 to 23
			0xff, // reserved parameters 24 to 31
		]),
		{ sourceNodeId: 2 } as any,
	)) as WindowCoveringCCSupportedReport;
	t.expect(cc.constructor).toBe(WindowCoveringCCSupportedReport);
	t.expect(cc.supportedParameters).toStrictEqual([
		WindowCoveringParameter["Outbound Left"],
	]);
});
