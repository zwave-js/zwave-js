import {
	CommandClasses,
	InterviewStage,
	ZWaveErrorCodes,
} from "@zwave-js/core";
import type { ThrowingMap } from "@zwave-js/shared";
import { MockController } from "@zwave-js/testing";
import { wait } from "alcalzone-shared/async";
import { createDeferredPromise } from "alcalzone-shared/deferred-promise";
import { test as baseTest, vi } from "vitest";

import { createDefaultMockControllerBehaviors } from "../../Testing.js";
import type { Driver } from "../driver/Driver.js";
import { createAndStartTestingDriver } from "../driver/DriverMock.js";
import { TaskPriority } from "../driver/Task.js";
import { ZWaveNode } from "../node/Node.js";

import { RemoveNodeReason } from "./Inclusion.js";

type ProgressEvent = [
	event: "progress" | "done",
	progress: [nodeId: number, status: string][],
];

interface LocalTestContext {
	context: {
		driver: Driver;
		makeNode: (id: number, canSleep: boolean) => ZWaveNode;
		removeNode: (node: ZWaveNode, reason: RemoveNodeReason) => void;
		neighborsGate: ReturnType<typeof createDeferredPromise<void>>;
		events: ProgressEvent[];
		/** The nodes whose routes were rebuilt */
		rebuilt: number[];
	};
}

const test = baseTest.extend<LocalTestContext>({
	context: [
		async ({}, use) => {
			const context = {} as LocalTestContext["context"];

			const { driver } = await createAndStartTestingDriver({
				skipNodeInterview: true,
				loadConfiguration: false,
				async beforeStartup(mockPort, serial) {
					const controller = await MockController.create({
						mockPort,
						serial,
					});
					controller.defineBehavior(
						...createDefaultMockControllerBehaviors(),
					);
				},
			});
			context.driver = driver;
			const nodes = driver.controller.nodes as ThrowingMap<
				number,
				ZWaveNode
			>;

			context.makeNode = (id, canSleep) => {
				const node = new ZWaveNode(id, driver);
				node["isListening"] = !canSleep;
				node["isFrequentListening"] = false;
				if (canSleep) {
					node.addCC(CommandClasses["Wake Up"], {
						isSupported: true,
					});
				}
				node.interviewStage = InterviewStage.Complete;
				nodes.set(id, node);
				if (canSleep) node.markAsAsleep();
				return node;
			};

			// Does the same as the controller when a node was removed
			context.removeNode = (node, reason) => {
				driver.controller.emit("node removed", node, reason);
				nodes.delete(node.id);
			};

			// The first neighbor lookup (the controller's) waits for this gate,
			// so a test can remove a node before the rebuild queues anything
			context.neighborsGate = createDeferredPromise<void>();
			let first = true;
			vi.spyOn(driver.controller, "getNodeNeighbors").mockImplementation(
				async () => {
					if (first) {
						first = false;
						await context.neighborsGate;
					}
					return [];
				},
			);
			context.rebuilt = [];
			vi.spyOn(
				driver.controller as any,
				"getRebuildNodeRoutesTask",
			).mockImplementation((node: any) => ({
				priority: TaskPriority.Lower,
				tag: { id: "rebuild-node-routes", nodeId: node.id },
				// oxlint-disable-next-line require-yield
				task: async function* () {
					context.rebuilt.push(node.id);
					return true;
				},
			}));

			context.events = [];
			driver.controller.on("rebuild routes progress", (p) => {
				context.events.push(["progress", [...p]]);
			});
			driver.controller.on("rebuild routes done", (p) => {
				context.events.push(["done", [...p]]);
			});

			await use(context);

			driver.controller.stopRebuildingRoutes();
			await wait(50);
			driver.removeAllListeners();
			await driver.destroy();
		},
		{ auto: true },
	],
});

test("finishes when a node wakes up", async ({ context, expect }) => {
	const { driver, makeNode, neighborsGate, events } = context;
	const node = makeNode(2, true);

	expect(driver.controller.beginRebuildingRoutes()).toBe(true);
	neighborsGate.resolve();
	await wait(50);
	node.markAsAwake();
	await wait(50);

	expect(driver.controller.isRebuildingRoutes).toBe(false);
	expect(events.at(-1)).toEqual(["done", [[2, "done"]]]);
});

test("finishes when a sleeping node is removed while waiting for its wakeup", async ({
	context,
	expect,
}) => {
	const { driver, makeNode, removeNode, neighborsGate, events } = context;
	const node2 = makeNode(2, true);
	const node3 = makeNode(3, true);

	expect(driver.controller.beginRebuildingRoutes()).toBe(true);
	neighborsGate.resolve();
	await wait(50);

	removeNode(node2, RemoveNodeReason.Excluded);
	await wait(50);
	// The process still waits for the other node
	expect(driver.controller.isRebuildingRoutes).toBe(true);

	node3.markAsAwake();
	await wait(50);

	expect(driver.controller.isRebuildingRoutes).toBe(false);
	expect(events).toEqual([
		[
			"progress",
			[
				[2, "pending"],
				[3, "pending"],
			],
		],
		["progress", [[3, "pending"]]],
		["progress", [[3, "done"]]],
		["done", [[3, "done"]]],
	]);
});

test("finishes when the last sleeping node is removed", async ({
	context,
	expect,
}) => {
	const { driver, makeNode, removeNode, neighborsGate, events } = context;
	const node = makeNode(2, true);

	expect(driver.controller.beginRebuildingRoutes()).toBe(true);
	neighborsGate.resolve();
	await wait(50);
	removeNode(node, RemoveNodeReason.Excluded);
	await wait(50);

	expect(driver.controller.isRebuildingRoutes).toBe(false);
	expect(events.at(-1)).toEqual(["done", []]);
});

test("does not rebuild routes for a node that is removed right after waking up", async ({
	context,
	expect,
}) => {
	const { driver, makeNode, removeNode, neighborsGate, events, rebuilt } =
		context;
	const node = makeNode(2, true);

	expect(driver.controller.beginRebuildingRoutes()).toBe(true);
	neighborsGate.resolve();
	await wait(50);
	node.markAsAwake();
	removeNode(node, RemoveNodeReason.Excluded);
	await wait(50);

	expect(rebuilt).toEqual([]);
	expect(driver.controller.isRebuildingRoutes).toBe(false);
	expect(events.at(-1)).toEqual(["done", []]);
});

test("does not include the replacement of a node", async ({
	context,
	expect,
}) => {
	const { driver, makeNode, removeNode, neighborsGate, events, rebuilt } =
		context;
	const oldNode = makeNode(2, true);

	expect(driver.controller.beginRebuildingRoutes()).toBe(true);
	await wait(10);
	// Replace the node before it is queued. The new node has the same ID.
	removeNode(oldNode, RemoveNodeReason.Replaced);
	makeNode(2, false);
	neighborsGate.resolve();
	await wait(50);

	expect(rebuilt).toEqual([]);
	expect(driver.controller.isRebuildingRoutes).toBe(false);
	expect(events.at(-1)).toEqual(["done", []]);
});

test("rebuilds routes for the remaining nodes when a node is removed before it is queued", async ({
	context,
	expect,
}) => {
	const { driver, makeNode, removeNode, neighborsGate, events, rebuilt } =
		context;
	const node2 = makeNode(2, false);
	makeNode(3, false);

	expect(driver.controller.beginRebuildingRoutes()).toBe(true);
	// The scheduler has not started the task yet
	removeNode(node2, RemoveNodeReason.RemoveFailed);
	neighborsGate.resolve();
	await wait(100);

	expect(rebuilt).toEqual([3]);
	expect(events.at(-1)).toEqual(["done", [[3, "done"]]]);
});

test("removing a node aborts rebuilding its routes", async ({
	context,
	expect,
}) => {
	const { driver, makeNode, removeNode } = context;
	// Use the actual implementation, which waits for the node to wake up
	vi.restoreAllMocks();
	const node = makeNode(2, true);

	const result = driver.controller.rebuildNodeRoutes(node.id);
	const assertion = expect(result).rejects.toMatchObject({
		code: ZWaveErrorCodes.Controller_NodeRemoved,
	});
	await wait(50);
	removeNode(node, RemoveNodeReason.Excluded);

	await assertion;
	expect(driver.controller.isRebuildingRoutes).toBe(false);
});

test("stops listening for removed nodes when the process is stopped", async ({
	context,
	expect,
}) => {
	const { driver, makeNode, neighborsGate } = context;
	makeNode(2, true);
	const on = vi.spyOn(driver.controller, "on");
	const off = vi.spyOn(driver.controller, "off");

	expect(driver.controller.beginRebuildingRoutes()).toBe(true);
	neighborsGate.resolve();
	await wait(50);
	driver.controller.stopRebuildingRoutes();
	await wait(50);

	expect(on).toHaveBeenCalledExactlyOnceWith(
		"node removed",
		expect.any(Function),
	);
	expect(off).toHaveBeenCalledExactlyOnceWith(...on.mock.calls[0]);
});
