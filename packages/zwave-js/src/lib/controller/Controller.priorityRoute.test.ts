import { ProtocolDataRate, RouteKind, ZWaveDataRate } from "@zwave-js/core";
import { FunctionType } from "@zwave-js/serial";
import {
	GetPriorityRouteRequest,
	GetPriorityRouteResponse,
	SetPriorityRouteRequest,
	SetPriorityRouteResponse,
} from "@zwave-js/serial/serialapi";
import {
	getDefaultSupportedFunctionTypes,
	MockController,
	MockNode,
} from "@zwave-js/testing";
import { test as baseTest, vi } from "vitest";

import { createDefaultMockControllerBehaviors } from "../../Testing.js";
import type { Driver } from "../driver/Driver.js";
import { createAndStartTestingDriver } from "../driver/DriverMock.js";

interface PriorityRouteState {
	route: { repeaters: number[]; routeSpeed: ZWaveDataRate } | undefined;
	setCount: number;
}

interface LocalTestContext {
	context: {
		driver: Driver;
		priorityRouteState: PriorityRouteState;
	};
}

const test = baseTest.extend<LocalTestContext>({
	context: [
		async ({}, use) => {
			// Setup
			const context = {} as LocalTestContext["context"];
			const priorityRouteState: PriorityRouteState = {
				route: undefined,
				setCount: 0,
			};
			context.priorityRouteState = priorityRouteState;

			const { driver } = await createAndStartTestingDriver({
				loadConfiguration: false,
				skipNodeInterview: true,
				async beforeStartup(mockPort, serial) {
					const controller = await MockController.create({
						mockPort,
						serial,
						capabilities: {
							supportedFunctionTypes: [
								...getDefaultSupportedFunctionTypes(),
								FunctionType.GetPriorityRoute,
								FunctionType.SetPriorityRoute,
							],
						},
					});
					controller.defineBehavior(
						...createDefaultMockControllerBehaviors(),
						{
							// Mimic controllers that store the priority route
							// as the LWR: GET reports the stored route with
							// routeKind LWR, or no route if none is stored
							async onHostMessage(controller, msg) {
								if (msg instanceof SetPriorityRouteRequest) {
									priorityRouteState.setCount++;
									priorityRouteState.route =
										msg.repeaters != undefined
											? {
													repeaters: [
														...msg.repeaters,
													],
													routeSpeed: msg.routeSpeed!,
												}
											: undefined;
									await controller.sendMessageToHost(
										new SetPriorityRouteResponse({
											destinationNodeId:
												msg.destinationNodeId,
											success: true,
										}),
									);
									return true;
								} else if (
									msg instanceof GetPriorityRouteRequest
								) {
									const stored = priorityRouteState.route;
									await controller.sendMessageToHost(
										new GetPriorityRouteResponse({
											destinationNodeId:
												msg.destinationNodeId,
											routeKind: stored
												? RouteKind.LWR
												: RouteKind.None,
											repeaters: stored?.repeaters,
											routeSpeed: stored?.routeSpeed,
										}),
									);
									return true;
								}
							},
						},
					);
					const node2 = await MockNode.create({
						id: 2,
						controller,
					});
					controller.addNode(node2);
				},
			});
			context.driver = driver;

			// Run tests
			await use(context);

			// Teardown
			driver.removeAllListeners();
			await driver.destroy();
		},
		{ auto: true },
	],
});

test("getPriorityRoute refreshes stale route statistics", async ({
	context,
	expect,
}) => {
	const { driver, priorityRouteState } = context;
	const node = driver.controller.nodes.get(2)!;

	// Simulate stale statistics that disagree with the controller
	node.updateStatistics((current) => ({
		...current,
		lwr: {
			repeaters: [15],
			protocolDataRate: ProtocolDataRate.ZWave_9k6,
		},
	}));
	priorityRouteState.route = {
		repeaters: [27],
		routeSpeed: ZWaveDataRate["100k"],
	};

	const result = await driver.controller.getPriorityRoute(2);
	expect(result?.repeaters).toEqual([27]);

	expect(node.statistics.lwr?.repeaters).toEqual([27]);
	expect(node.statistics.lwr?.protocolDataRate).toBe(
		ProtocolDataRate.ZWave_100k,
	);
});

test("setPriorityRoute caches the route and restorePriorityRoute re-applies it after the controller drops it", async ({
	context,
	expect,
}) => {
	const { driver, priorityRouteState } = context;

	const ok = await driver.controller.setPriorityRoute(
		2,
		[27],
		ZWaveDataRate["100k"],
	);
	expect(ok).toBe(true);
	expect(driver.controller.getPriorityRouteCached(2)).toEqual({
		repeaters: [27],
		routeSpeed: ZWaveDataRate["100k"],
	});

	// Simulate the controller invalidating the route after a failed
	// transmission
	priorityRouteState.route = undefined;
	const setCountBefore = priorityRouteState.setCount;

	await driver.controller.restorePriorityRoute(2);

	expect(priorityRouteState.setCount).toBe(setCountBefore + 1);
	expect(priorityRouteState.route).toEqual({
		repeaters: [27],
		routeSpeed: ZWaveDataRate["100k"],
	});
});

test("removePriorityRoute clears the cached route", async ({
	context,
	expect,
}) => {
	const { driver, priorityRouteState } = context;

	await driver.controller.setPriorityRoute(2, [27], ZWaveDataRate["100k"]);
	expect(driver.controller.getPriorityRouteCached(2)).toBeDefined();

	const ok = await driver.controller.removePriorityRoute(2);
	expect(ok).toBe(true);
	expect(driver.controller.getPriorityRouteCached(2)).toBeUndefined();

	// Without a cached route, restoring must not send anything
	const setCountBefore = priorityRouteState.setCount;
	await driver.controller.restorePriorityRoute(2);
	expect(priorityRouteState.setCount).toBe(setCountBefore);
});

test("priority route is restored when a dead node comes back alive", async ({
	context,
	expect,
}) => {
	const { driver, priorityRouteState } = context;
	const node = driver.controller.nodes.get(2)!;

	await driver.controller.setPriorityRoute(2, [27], ZWaveDataRate["100k"]);

	// Simulate the controller dropping the route while the node is dead
	priorityRouteState.route = undefined;
	const setCountBefore = priorityRouteState.setCount;

	node.markAsDead();
	node.markAsAlive();

	// The restore happens asynchronously after the alive event
	await expect
		.poll(() => priorityRouteState.setCount, { timeout: 5000 })
		.toBeGreaterThan(setCountBefore);
	expect(priorityRouteState.route).toEqual({
		repeaters: [27],
		routeSpeed: ZWaveDataRate["100k"],
	});
});

test("getPriorityRoute reports Application kind when the controller stores the priority route as LWR", async ({
	context,
	expect,
}) => {
	const { driver, priorityRouteState } = context;

	// Without a cached priority route, the reported kind is returned as-is
	priorityRouteState.route = {
		repeaters: [27],
		routeSpeed: ZWaveDataRate["100k"],
	};
	let result = await driver.controller.getPriorityRoute(2);
	expect(result?.routeKind).toBe(RouteKind.LWR);

	// Cache a priority route; the mock controller stores it as the LWR
	await driver.controller.setPriorityRoute(2, [27], ZWaveDataRate["100k"]);
	result = await driver.controller.getPriorityRoute(2);
	expect(result?.routeKind).toBe(RouteKind.Application);
	expect(result?.repeaters).toEqual([27]);

	// A different controller-reported route keeps its reported kind
	priorityRouteState.route = {
		repeaters: [15],
		routeSpeed: ZWaveDataRate["40k"],
	};
	result = await driver.controller.getPriorityRoute(2);
	expect(result?.routeKind).toBe(RouteKind.LWR);
	expect(result?.repeaters).toEqual([15]);
});

test("rebuilding node routes clears the cached priority route", async ({
	context,
	expect,
}) => {
	const { driver, priorityRouteState } = context;

	await driver.controller.setPriorityRoute(2, [27], ZWaveDataRate["100k"]);
	expect(driver.controller.getPriorityRouteCached(2)).toBeDefined();

	// The neighbor discovery and return-route messages used by the
	// rebuild process cannot be parsed by the mock controller yet
	// (their deserialization is not implemented), so stub those steps
	// and drive the real rebuild task, including its cache handling
	vi.spyOn(driver.controller, "discoverNodeNeighbors").mockResolvedValue(
		true,
	);
	vi.spyOn(driver.controller, "assignSUCReturnRoutes").mockResolvedValue(
		true,
	);
	const deleteReturnRoutes = vi
		.spyOn(driver.controller, "deleteReturnRoutes")
		.mockResolvedValue(true);

	// Simulate the controller forgetting the priority route during
	// the rebuild
	priorityRouteState.route = undefined;
	const setCountBefore = priorityRouteState.setCount;

	const result = await driver.controller.rebuildNodeRoutes(2);

	expect(result).toBe(true);
	expect(deleteReturnRoutes).toHaveBeenCalledWith(2);

	// Rebuilding routes discards priority routes: the cached route
	// must be forgotten, not restored
	expect(priorityRouteState.setCount).toBe(setCountBefore);
	expect(driver.controller.getPriorityRouteCached(2)).toBeUndefined();

	// And a later restore must not resurrect it
	await driver.controller.restorePriorityRoute(2);
	expect(priorityRouteState.setCount).toBe(setCountBefore);
	expect(priorityRouteState.route).toBeUndefined();
});

test("cached priority route is isolated from caller mutations", async ({
	context,
	expect,
}) => {
	const { driver, priorityRouteState } = context;

	const repeaters = [27];
	const ok = await driver.controller.setPriorityRoute(
		2,
		repeaters,
		ZWaveDataRate["100k"],
	);
	expect(ok).toBe(true);

	// Mutating the caller's array after setting must not change the
	// cached route
	repeaters.push(15);
	expect(driver.controller.getPriorityRouteCached(2)).toEqual({
		repeaters: [27],
		routeSpeed: ZWaveDataRate["100k"],
	});

	// Mutating the returned route must not change the cached route
	const cached = driver.controller.getPriorityRouteCached(2)!;
	cached.repeaters.push(15);
	expect(driver.controller.getPriorityRouteCached(2)).toEqual({
		repeaters: [27],
		routeSpeed: ZWaveDataRate["100k"],
	});

	// Restoring applies the route the controller originally accepted
	priorityRouteState.route = undefined;
	await driver.controller.restorePriorityRoute(2);
	expect(priorityRouteState.route).toEqual({
		repeaters: [27],
		routeSpeed: ZWaveDataRate["100k"],
	});
});

test("restore is aborted when the cached route is cleared while the query is in flight", async ({
	context,
	expect,
}) => {
	const { driver, priorityRouteState } = context;

	await driver.controller.setPriorityRoute(2, [27], ZWaveDataRate["100k"]);
	expect(driver.controller.getPriorityRouteCached(2)).toBeDefined();

	// Hold the restore's controller query in flight so the cache can
	// be cleared underneath it, like a route rebuild starting while a
	// restore is waiting on the serial queue
	let resolveGet!: (
		value: Awaited<ReturnType<typeof driver.controller.getPriorityRoute>>,
	) => void;
	const getSpy = vi
		.spyOn(driver.controller, "getPriorityRoute")
		.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					resolveGet = resolve;
				}),
		);

	const restore = driver.controller.restorePriorityRoute(2);
	await expect
		.poll(() => getSpy.mock.calls.length, { timeout: 5000 })
		.toBe(1);

	// Rebuild the node's routes, which clears the cached priority route
	vi.spyOn(driver.controller, "discoverNodeNeighbors").mockResolvedValue(
		true,
	);
	vi.spyOn(driver.controller, "assignSUCReturnRoutes").mockResolvedValue(
		true,
	);
	vi.spyOn(driver.controller, "deleteReturnRoutes").mockResolvedValue(true);
	priorityRouteState.route = undefined;
	const setCountBefore = priorityRouteState.setCount;

	const rebuilt = await driver.controller.rebuildNodeRoutes(2);
	expect(rebuilt).toBe(true);
	expect(driver.controller.getPriorityRouteCached(2)).toBeUndefined();

	// The query now completes and reports no route; the restore must
	// not resurrect the route the rebuild just discarded
	resolveGet(undefined);
	await restore;

	expect(priorityRouteState.setCount).toBe(setCountBefore);
	expect(priorityRouteState.route).toBeUndefined();
	expect(driver.controller.getPriorityRouteCached(2)).toBeUndefined();
});
