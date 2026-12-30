import {
	CommandClass,
	InvalidCC,
	WindowCoveringCCReport,
	WindowCoveringCommand,
	WindowCoveringParameter,
} from "@zwave-js/cc";
import { CommandClasses, Duration } from "@zwave-js/core";
import { test } from "vitest";

function parseReport(duration: number) {
	return CommandClass.parse(
		Uint8Array.from([
			CommandClasses["Window Covering"],
			WindowCoveringCommand.Report,
			WindowCoveringParameter["Outbound Left"],
			10, // current value
			20, // target value
			duration,
		]),
		{ sourceNodeId: 2 } as any,
	);
}

test("the Report command should be discarded when the duration is reserved", async (t) => {
	// 0xff is the only reserved duration
	const cc = await parseReport(0xff);
	t.expect(cc).toBeInstanceOf(InvalidCC);
});

test("the Report command should accept an unknown duration", async (t) => {
	// 0xfe means unknown
	const cc = (await parseReport(0xfe)) as WindowCoveringCCReport;
	t.expect(cc.constructor).toBe(WindowCoveringCCReport);
	t.expect(cc.duration).toStrictEqual(Duration.unknown());
});
