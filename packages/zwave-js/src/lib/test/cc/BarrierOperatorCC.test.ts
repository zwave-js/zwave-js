import {
	BarrierOperatorCCSignalingCapabilitiesReport,
	BarrierOperatorCommand,
	CommandClass,
	SubsystemType,
} from "@zwave-js/cc";
import { CommandClasses } from "@zwave-js/core";
import { test } from "vitest";

test("the SignalingCapabilitiesReport command should ignore reserved bits", async (t) => {
	const cc = (await CommandClass.parse(
		Uint8Array.from([
			CommandClasses["Barrier Operator"],
			BarrierOperatorCommand.SignalingCapabilitiesReport,
			0b1111_1110, // Visual, reserved types 3 to 8
		]),
		{ sourceNodeId: 2 } as any,
	)) as BarrierOperatorCCSignalingCapabilitiesReport;
	t.expect(cc.constructor).toBe(BarrierOperatorCCSignalingCapabilitiesReport);
	t.expect(cc.supportedSubsystemTypes).toStrictEqual([SubsystemType.Visual]);
});
