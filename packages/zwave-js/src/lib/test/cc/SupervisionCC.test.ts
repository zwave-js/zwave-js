import {
	BasicCCSet,
	CommandClass,
	InvalidCC,
	SupervisionCC,
	SupervisionCCReport,
	SupervisionCommand,
} from "@zwave-js/cc";
import { CommandClasses, SupervisionStatus } from "@zwave-js/core";
import { test } from "vitest";

test("SupervisionCCGet should expect a response", (t) => {
	const ccRequest = SupervisionCC.encapsulate(
		new BasicCCSet({
			nodeId: 2,
			targetValue: 5,
		}),
		1,
	);
	t.expect(ccRequest.expectsCCResponse({} as any)).toBe(true);
});

test("SupervisionCC/BasicCCSet => SupervisionCCReport (correct session ID) = expected", (t) => {
	const ccRequest = SupervisionCC.encapsulate(
		new BasicCCSet({
			nodeId: 2,
			targetValue: 5,
		}),
		2,
	);
	const ccResponse = new SupervisionCCReport({
		nodeId: 2,
		moreUpdatesFollow: false,
		sessionId: ccRequest.sessionId,
		status: SupervisionStatus.Success,
	});

	t.expect(ccRequest.isExpectedCCResponse({} as any, ccResponse)).toBe(true);
});

test("SupervisionCC/BasicCCSet => SupervisionCCReport (wrong session ID) = unexpected", (t) => {
	const ccRequest = SupervisionCC.encapsulate(
		new BasicCCSet({
			nodeId: 2,
			targetValue: 5,
		}),
		3,
	);
	const ccResponse = new SupervisionCCReport({
		nodeId: 2,
		moreUpdatesFollow: false,
		sessionId: ccRequest.sessionId + 1,
		status: SupervisionStatus.Success,
	});

	t.expect(ccRequest.isExpectedCCResponse({} as any, ccResponse)).toBe(false);
});

test.for([
	[0x03, 0], // reserved status
	[SupervisionStatus.Working, 0xff], // reserved duration
])(
	"SupervisionCCReport should be discarded when a field is reserved (status %i, duration %i)",
	async ([status, duration], t) => {
		const cc = await CommandClass.parse(
			Uint8Array.from([
				CommandClasses.Supervision,
				SupervisionCommand.Report,
				1, // session ID
				status,
				duration,
			]),
			{ sourceNodeId: 2 } as any,
		);
		t.expect(cc).toBeInstanceOf(InvalidCC);
	},
);

test("SupervisionCCReport should accept an unknown duration", async (t) => {
	const cc = (await CommandClass.parse(
		Uint8Array.from([
			CommandClasses.Supervision,
			SupervisionCommand.Report,
			1, // session ID
			SupervisionStatus.Working,
			0xfe, // duration (unknown)
		]),
		{ sourceNodeId: 2 } as any,
	)) as SupervisionCCReport;
	t.expect(cc.constructor).toBe(SupervisionCCReport);
	t.expect(cc.duration?.unit).toBe("unknown");
});
