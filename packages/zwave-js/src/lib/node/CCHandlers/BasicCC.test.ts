import { type CCParsingContext, CommandClass } from "@zwave-js/cc";
import { BasicCCValues } from "@zwave-js/cc/BasicCC";
import { MultilevelSwitchCCValues } from "@zwave-js/cc/MultilevelSwitchCC";
import { CommandClasses, type FrameType } from "@zwave-js/core";
import { Bytes } from "@zwave-js/shared";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { Driver } from "../../driver/Driver.js";
import { createEmptyMockDriver } from "../../test/mocks.js";
import { DeviceClass } from "../DeviceClass.js";
import { ZWaveNode } from "../Node.js";

const basic = BasicCCValues.currentValue.endpoint(0);
const level = MultilevelSwitchCCValues.currentValue.endpoint(0);

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

function createDimmer(
	cached?: number,
	enabled = true,
	version = 1,
	listening = true,
) {
	const mock = createEmptyMockDriver();
	const driver = {
		...mock,
		logNode: vi.fn(),
		getNode: (id: number) => mock.controller.nodes.get(id),
	};
	if (enabled) {
		Object.assign(driver.options, {
			features: { skipConfirmedBasicPolls: true },
		});
	}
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
		version,
	});
	node.addCC(CommandClasses["Multilevel Switch"], {
		isSupported: true,
		version: 3,
	});
	node["isListening"] = listening;
	driver.controller.nodes.set(node.id, node);
	if (cached !== undefined) {
		node.valueDB.setValue(basic, cached, { source: "driver" });
	}
	return { node, sent: driver.sendCommand };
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

test.each([0, 1, 42, 99])(
	"a mapped Basic Report confirms level %i",
	async (value) => {
		const { node, sent } = createDimmer(value);
		try {
			expect(
				node.schedulePoll(basic, {
					fromCC: true,
					expectedValue: value,
					timeoutMs: 60000,
				}),
			).toBe(true);
			await node.handleCommand(await parseReport([value]));
			expect(node.getValue(level)).toBe(value);
			expect(node.getValue(basic)).toBe(value);
			expect(node.hasScheduledPolls()).toBe(true);
			await vi.advanceTimersByTimeAsync(60000);
			expect(node.hasScheduledPolls()).toBe(false);
			expect(sent.callCount).toBe(0);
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
	const { node, sent } = createDimmer(0);
	try {
		expect(
			node.schedulePoll(basic, {
				fromCC: true,
				expectedValue: 0,
				timeoutMs: 60000,
			}),
		).toBe(true);
		await node.handleCommand(await parseReport(payload, frame));
		await vi.advanceTimersByTimeAsync(60000);
		expect(sent.callCount).toBe(1);
	} finally {
		node.destroy();
	}
});

test("a mapped Basic Report keeps a poll with no known target", async () => {
	const { node, sent } = createDimmer(42);
	try {
		expect(
			node.schedulePoll(basic, { fromCC: true, timeoutMs: 60000 }),
		).toBe(true);
		await node.handleCommand(await parseReport([42]));
		await vi.advanceTimersByTimeAsync(60000);
		expect(sent.callCount).toBe(1);
	} finally {
		node.destroy();
	}
});

test("the mapped confirmation cannot satisfy an unrelated Multilevel Switch poll", async () => {
	const { node, sent } = createDimmer(0);
	try {
		expect(
			node.schedulePoll(basic, {
				fromCC: true,
				expectedValue: 0,
				timeoutMs: 60000,
			}),
		).toBe(true);
		expect(
			node.schedulePoll(level, { expectedValue: 50, timeoutMs: 60000 }),
		).toBe(true);
		await node.handleCommand(await parseReport([0]));
		await vi.advanceTimersByTimeAsync(60000);
		expect(sent.callCount).toBe(1);
		expect(sent.firstCall.args[0].ccId).toBe(
			CommandClasses["Multilevel Switch"],
		);
	} finally {
		node.destroy();
	}
});

test("a delayed report for an older target keeps the replacement poll", async () => {
	const { node, sent } = createDimmer(0);
	try {
		node.schedulePoll(basic, {
			fromCC: true,
			expectedValue: 0,
			timeoutMs: 60000,
		});
		node.valueDB.setValue(basic, 42, { source: "driver" });
		node.schedulePoll(basic, {
			fromCC: true,
			expectedValue: 42,
			timeoutMs: 60000,
		});
		await node.handleCommand(await parseReport([0]));
		expect(node.hasScheduledPolls()).toBe(true);
		await node.handleCommand(await parseReport([42]));
		await vi.advanceTimersByTimeAsync(60000);
		expect(sent.callCount).toBe(1);
	} finally {
		node.destroy();
	}
});

test("a mapped report only confirms a Basic poll on its own endpoint", async () => {
	const { node, sent } = createDimmer(0);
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
			version: 3,
			isSupported: true,
		});
		const child = BasicCCValues.currentValue.endpoint(1);
		node.valueDB.setValue(child, 0, { source: "driver" });
		expect(
			node.schedulePoll(basic, {
				fromCC: true,
				expectedValue: 0,
				timeoutMs: 60000,
			}),
		).toBe(true);
		expect(
			node.schedulePoll(child, {
				fromCC: true,
				expectedValue: 0,
				timeoutMs: 60000,
			}),
		).toBe(true);
		const report = await parseReport([0]);
		report.endpointIndex = 1;
		await node.handleCommand(report);
		await vi.advanceTimersByTimeAsync(60000);
		expect(sent.callCount).toBe(1);
		expect(sent.firstCall.args[0].endpointIndex).toBe(0);
	} finally {
		node.destroy();
	}
});

test.each([undefined, 13])(
	"keep verification when the cached Basic level is %s instead of 0",
	async (cached) => {
		const { node, sent } = createDimmer(cached);
		try {
			expect(
				node.schedulePoll(basic, {
					fromCC: true,
					expectedValue: 0,
					timeoutMs: 60000,
				}),
			).toBe(true);
			await node.handleCommand(await parseReport([0]));
			expect(node.getValue(level)).toBe(0);
			expect(node.getValue(basic)).toBe(cached);
			await vi.advanceTimersByTimeAsync(60000);
			expect(sent.callCount).toBe(1);
		} finally {
			node.destroy();
		}
	},
);

test.each([
	{ name: "the default settings", enabled: false },
	{ name: "an unknown version", version: 0 },
	{ name: "Basic V2", version: 2 },
	{ name: "a non-listening node", listening: false },
])(
	"keep the scheduled Get for $name",
	async ({ enabled, version, listening }) => {
		const { node, sent } = createDimmer(87, enabled, version, listening);
		try {
			node.schedulePoll(basic, {
				fromCC: true,
				expectedValue: 87,
				timeoutMs: 100,
			});
			await node.handleCommand(await parseReport([87]));
			await vi.advanceTimersByTimeAsync(100);
			expect(sent.callCount).toBe(1);
		} finally {
			node.destroy();
		}
	},
);

test.each([basic, level])(
	"check $commandClass again at the deadline",
	async (valueId) => {
		const { node, sent } = createDimmer(87);
		try {
			node.schedulePoll(basic, {
				fromCC: true,
				expectedValue: 87,
				timeoutMs: 100,
			});
			await node.handleCommand(await parseReport([87]));
			await vi.advanceTimersByTimeAsync(99);
			node.valueDB.setValue(valueId, 69, { source: "driver" });
			expect(sent.callCount).toBe(0);
			await vi.advanceTimersByTimeAsync(1);
			expect(sent.callCount).toBe(1);
		} finally {
			node.destroy();
		}
	},
);

test.each([{ payload: [69] }, { payload: [87, 69, 1] }, { payload: [0xfe] }])(
	"a later conflicting report $payload invalidates a provisional match",
	async ({ payload }) => {
		const { node, sent } = createDimmer(87);
		try {
			node.schedulePoll(basic, {
				fromCC: true,
				expectedValue: 87,
				timeoutMs: 100,
			});
			for (const bytes of [[87], payload, [87]]) {
				await node.handleCommand(await parseReport(bytes));
			}
			await vi.advanceTimersByTimeAsync(100);
			expect(sent.callCount).toBe(1);
		} finally {
			node.destroy();
		}
	},
);

test("a replacement timer does not inherit the earlier confirmation", async () => {
	const { node, sent } = createDimmer(87);
	try {
		node.schedulePoll(basic, {
			fromCC: true,
			expectedValue: 87,
			timeoutMs: 50,
		});
		await node.handleCommand(await parseReport([87]));
		node.schedulePoll(basic, {
			fromCC: true,
			expectedValue: 87,
			timeoutMs: 100,
		});
		await vi.advanceTimersByTimeAsync(100);
		expect(sent.callCount).toBe(1);
	} finally {
		node.destroy();
	}
});

test.each([
	{ name: "a poll scheduled directly", fromCC: false, payload: [99] },
	{ name: "a legacy on value", fromCC: true, payload: [255] },
	{ name: "a truncated extended report", fromCC: true, payload: [99, 69] },
	{
		name: "a restore previous target",
		fromCC: true,
		payload: [99],
		expectedValue: 255,
	},
	{ name: "a complete V2 report", fromCC: true, payload: [99, 99, 0] },
])(
	"keep verification for $name",
	async ({ fromCC, payload, expectedValue = 99 }) => {
		const { node, sent } = createDimmer(99);
		try {
			node.schedulePoll(basic, { fromCC, expectedValue, timeoutMs: 100 });
			await node.handleCommand(await parseReport(payload));
			await vi.advanceTimersByTimeAsync(100);
			expect(sent.callCount).toBe(1);
		} finally {
			node.destroy();
		}
	},
);

test.each(["controlled", "upgraded", "no mapping", "sleeping"] as const)(
	"recheck capabilities at expiry - %s",
	async (change) => {
		const { node, sent } = createDimmer(87);
		try {
			node.schedulePoll(basic, {
				fromCC: true,
				expectedValue: 87,
				timeoutMs: 100,
			});
			await node.handleCommand(await parseReport([87]));
			if (change === "controlled") {
				node.addCC(CommandClasses.Basic, { isControlled: true });
			}
			if (change === "upgraded") {
				node.addCC(CommandClasses.Basic, { version: 2 });
			}
			if (change === "no mapping") {
				node.removeCC(CommandClasses["Multilevel Switch"]);
			}
			if (change === "sleeping") node["isListening"] = false;
			await vi.advanceTimersByTimeAsync(100);
			expect(sent.callCount).toBe(1);
		} finally {
			node.destroy();
		}
	},
);

test.each([0, 1, 2, 3, 4])("Multilevel Switch V%i", async (version) => {
	const { node, sent } = createDimmer(87);
	try {
		node.addCC(CommandClasses["Multilevel Switch"], { version });
		node.schedulePoll(basic, {
			fromCC: true,
			expectedValue: 87,
			timeoutMs: 100,
		});
		await node.handleCommand(await parseReport([87]));
		await vi.advanceTimersByTimeAsync(100);
		expect(sent.callCount).toBe(version >= 1 && version <= 3 ? 0 : 1);
	} finally {
		node.destroy();
	}
});
