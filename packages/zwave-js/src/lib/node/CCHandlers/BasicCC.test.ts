import { type CCParsingContext, CommandClass } from "@zwave-js/cc";
import { BasicCCValues } from "@zwave-js/cc/BasicCC";
import { MultilevelSwitchCCValues } from "@zwave-js/cc/MultilevelSwitchCC";
import { CommandClasses, type FrameType } from "@zwave-js/core";
import { Bytes } from "@zwave-js/shared";
import { expect, test, vi } from "vitest";

import type { Driver } from "../../driver/Driver.js";
import { createEmptyMockDriver } from "../../test/mocks.js";
import { DeviceClass } from "../DeviceClass.js";
import { ZWaveNode } from "../Node.js";

function createDimmer(cached?: number): ZWaveNode {
	const driver = { ...createEmptyMockDriver(), logNode: vi.fn() };
	const node = new ZWaveNode(
		2,
		driver as unknown as Driver,
		new DeviceClass(0x04, 0x11, 0x01),
		[CommandClasses["Multilevel Switch"]],
	);
	// When Basic is hidden by the actuator CC, there is no independent
	// Basic value update to cancel the scheduled verification.
	node.addCC(CommandClasses.Basic, {
		isSupported: false,
		isControlled: false,
		version: 1,
	});
	driver.controller.nodes.set(node.id, node);
	if (cached !== undefined) {
		node.valueDB.setValue(basic, cached, { source: "driver" });
	}
	return node;
}

function parseReport(
	payload: number[],
	frameType: FrameType = "singlecast",
): Promise<CommandClass> {
	return CommandClass.parse(
		Bytes.from([CommandClasses.Basic, 0x03, ...payload]),
		{
			sourceNodeId: 2,
			frameType,
		} as CCParsingContext,
	);
}

const basic = BasicCCValues.currentValue.endpoint(0);
const level = MultilevelSwitchCCValues.currentValue.endpoint(0);

test.each([0, 1, 42, 99])(
	"a mapped Basic Report confirms level %i",
	async (value) => {
		const node = createDimmer(value);
		try {
			expect(
				node.schedulePoll(basic, {
					expectedValue: value,
					timeoutMs: 60000,
				}),
			).toBe(true);
			await node.handleCommand(await parseReport([value]));
			expect(node.getValue(level)).toBe(value);
			expect(node.getValue(basic)).toBe(value);
			expect(node.hasScheduledPolls()).toBe(false);
		} finally {
			node.destroy();
		}
	},
);

test.each([
	{ name: "a different level", payload: [42] },
	{ name: "a different target", payload: [0, 42, 0] },
	{ name: "a reserved duration", payload: [0, 0, 0xff] },
	{ name: "a pending transition", payload: [0, 0, 1] },
	{ name: "an unknown duration", payload: [0, 0, 0xfe] },
	{ name: "a broadcast", payload: [0], frame: "broadcast" as const },
	{ name: "a multicast", payload: [0], frame: "multicast" as const },
])("keep the Basic poll for $name", async ({ payload, frame }) => {
	const node = createDimmer(0);
	try {
		expect(
			node.schedulePoll(basic, { expectedValue: 0, timeoutMs: 60000 }),
		).toBe(true);
		await node.handleCommand(await parseReport(payload, frame));
		expect(node.hasScheduledPolls()).toBe(true);
	} finally {
		node.destroy();
	}
});

test("a mapped Basic Report keeps a poll with no known target", async () => {
	const node = createDimmer(42);
	try {
		expect(node.schedulePoll(basic, { timeoutMs: 60000 })).toBe(true);
		await node.handleCommand(await parseReport([42]));
		expect(node.hasScheduledPolls()).toBe(true);
	} finally {
		node.destroy();
	}
});

test("a completed Basic Report cancels only its matching poll", async () => {
	const node = createDimmer(0);
	try {
		expect(
			node.schedulePoll(basic, { expectedValue: 0, timeoutMs: 60000 }),
		).toBe(true);
		expect(
			node.schedulePoll(level, { expectedValue: 50, timeoutMs: 60000 }),
		).toBe(true);
		await node.handleCommand(await parseReport([0, 0, 0]));
		expect(node.cancelScheduledPoll(basic)).toBe(false);
		expect(node.cancelScheduledPoll(level)).toBe(true);
	} finally {
		node.destroy();
	}
});

test("a delayed report for an older target keeps the replacement poll", async () => {
	const node = createDimmer(0);
	try {
		node.schedulePoll(basic, { expectedValue: 0, timeoutMs: 60000 });
		node.valueDB.setValue(basic, 42, { source: "driver" });
		node.schedulePoll(basic, { expectedValue: 42, timeoutMs: 60000 });
		await node.handleCommand(await parseReport([0]));
		expect(node.hasScheduledPolls()).toBe(true);
		await node.handleCommand(await parseReport([42]));
		expect(node.hasScheduledPolls()).toBe(false);
	} finally {
		node.destroy();
	}
});

test("a mapped report only confirms a Basic poll on its own endpoint", async () => {
	const node = createDimmer(0);
	try {
		node.valueDB.setValue(
			{
				commandClass: CommandClasses["Multi Channel"],
				property: "individualCount",
			},
			1,
		);
		node.valueDB.setValue(
			{
				commandClass: CommandClasses["Multi Channel"],
				endpoint: 0,
				property: "interviewComplete",
			},
			true,
		);
		const endpoint = node.getEndpointOrThrow(1);
		endpoint.addCC(CommandClasses.Basic, {
			isSupported: false,
			version: 1,
		});
		endpoint.addCC(CommandClasses["Multilevel Switch"], {
			isSupported: true,
		});
		const child = BasicCCValues.currentValue.endpoint(1);
		node.valueDB.setValue(child, 0, { source: "driver" });
		expect(
			node.schedulePoll(basic, { expectedValue: 0, timeoutMs: 60000 }),
		).toBe(true);
		expect(
			node.schedulePoll(child, { expectedValue: 0, timeoutMs: 60000 }),
		).toBe(true);
		const report = await parseReport([0]);
		report.endpointIndex = 1;
		await node.handleCommand(report);
		expect(node.cancelScheduledPoll(child)).toBe(false);
		expect(node.cancelScheduledPoll(basic)).toBe(true);
	} finally {
		node.destroy();
	}
});

test.each([undefined, 13])(
	"keep verification when the cached Basic level is %s instead of 0",
	async (cached) => {
		const node = createDimmer(cached);
		try {
			expect(
				node.schedulePoll(basic, {
					expectedValue: 0,
					timeoutMs: 60000,
				}),
			).toBe(true);
			await node.handleCommand(await parseReport([0]));
			expect(node.getValue(level)).toBe(0);
			expect(node.getValue(basic)).toBe(cached);
			expect(node.hasScheduledPolls()).toBe(true);
		} finally {
			node.destroy();
		}
	},
);
