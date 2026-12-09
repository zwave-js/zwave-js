import {
	BasicDeviceClass,
	NodeType,
	SecurityClass,
	randomBytes,
} from "@zwave-js/core";

import {
	JoinNetworkResult,
	JoinNetworkStrategy,
	LeaveNetworkResult,
} from "../../controller/Inclusion.js";
import { integrationTest } from "../integrationTestSuiteMulti.js";

integrationTest("Joining another network switches to its home ID", {
	// debug: true,

	controllerCapabilities: {
		noNodesIncluded: true,
	},

	testBody: async (t, driver, nodes, mockController) => {
		mockController.networkToJoin = {
			homeId: 0xc0ffee00,
			assignedNodeId: 26,
			includingNode: {
				id: 1,
				capabilities: {
					nodeType: NodeType.Controller,
					basicDeviceClass: BasicDeviceClass["Static Controller"],
					genericDeviceClass: 0x02,
					specificDeviceClass: 0x01,
				},
			},
		};

		const networkFound = new Promise<[number, number]>((resolve) => {
			driver.controller.once("network found", (homeId, ownNodeId) =>
				resolve([homeId, ownNodeId]),
			);
		});

		const result = await driver.controller.beginJoiningNetwork();
		t.expect(result).toBe(JoinNetworkResult.OK);

		t.expect(await networkFound).toStrictEqual([0xc0ffee00, 26]);
	},
});

integrationTest("Leaving the joined network starts a new network", {
	// debug: true,

	controllerCapabilities: {
		isUsingHomeIdFromOtherNetwork: true,
		isSISPresent: true,
		wasRealPrimary: false,
		isStaticUpdateController: false,
		sucNodeId: 2,
	},

	testBody: async (t, driver, nodes, mockController) => {
		const oldHomeId = mockController.homeId;
		const networkLeft = new Promise<void>((resolve) => {
			driver.controller.once("network left", () => resolve());
		});

		const result = await driver.controller.beginLeavingNetwork();
		t.expect(result).toBe(LeaveNetworkResult.OK);

		await networkLeft;
		t.expect(mockController.homeId).not.toBe(oldHomeId);
		t.expect(mockController.ownNodeId).toBe(1);
	},
});

integrationTest("Joining another network with S2 Authenticated", {
	// debug: true,

	controllerCapabilities: {
		noNodesIncluded: true,
	},

	testBody: async (t, driver, nodes, mockController) => {
		let showDSK!: (dsk: string) => void;
		const dskShown = new Promise<string>((resolve) => {
			showDSK = resolve;
		});

		mockController.networkToJoin = {
			homeId: 0xc0ffee00,
			assignedNodeId: 26,
			includingNode: {
				id: 1,
				capabilities: {
					nodeType: NodeType.Controller,
					basicDeviceClass: BasicDeviceClass["Static Controller"],
					genericDeviceClass: 0x02,
					specificDeviceClass: 0x01,
				},
			},
			securityKeys: {
				S2_Authenticated: randomBytes(16),
				S2_Unauthenticated: randomBytes(16),
			},
			// The PIN is the first 5 digits of the DSK
			requestPIN: async () => (await dskShown).slice(0, 5),
		};

		const networkJoined = new Promise<void>((resolve) => {
			driver.controller.once("network joined", () => resolve());
		});

		await driver.controller.beginJoiningNetwork({
			strategy: JoinNetworkStrategy.Default,
			userCallbacks: {
				showDSK,
				done: () => {},
			},
		});
		await networkJoined;

		const includingNode = driver.controller.nodes.get(1)!;
		t.expect(
			includingNode.hasSecurityClass(SecurityClass.S2_Authenticated),
		).toBe(true);
		t.expect(
			includingNode.hasSecurityClass(SecurityClass.S2_Unauthenticated),
		).toBe(true);
		t.expect(
			includingNode.hasSecurityClass(SecurityClass.S2_AccessControl),
		).toBe(false);

		const mockIncludingNode = mockController.nodes.get(1)!;
		t.expect(
			mockIncludingNode.encodingContext.hasSecurityClass(
				26,
				SecurityClass.S2_Authenticated,
			),
		).toBe(true);
	},
});

integrationTest("Joining another network with all security classes", {
	// debug: true,

	controllerCapabilities: {
		noNodesIncluded: true,
	},

	testBody: async (t, driver, nodes, mockController) => {
		let showDSK!: (dsk: string) => void;
		const dskShown = new Promise<string>((resolve) => {
			showDSK = resolve;
		});

		mockController.networkToJoin = {
			homeId: 0xc0ffee00,
			assignedNodeId: 26,
			includingNode: {
				id: 1,
				capabilities: {
					nodeType: NodeType.Controller,
					basicDeviceClass: BasicDeviceClass["Static Controller"],
					genericDeviceClass: 0x02,
					specificDeviceClass: 0x01,
				},
			},
			securityKeys: {
				S2_AccessControl: randomBytes(16),
				S2_Authenticated: randomBytes(16),
				S2_Unauthenticated: randomBytes(16),
				S0_Legacy: randomBytes(16),
			},
			// The PIN is the first 5 digits of the DSK
			requestPIN: async () => (await dskShown).slice(0, 5),
		};

		const networkJoined = new Promise<void>((resolve) => {
			driver.controller.once("network joined", () => resolve());
		});

		await driver.controller.beginJoiningNetwork({
			strategy: JoinNetworkStrategy.Default,
			userCallbacks: {
				showDSK,
				done: () => {},
			},
		});
		await networkJoined;

		const includingNode = driver.controller.nodes.get(1)!;
		t.expect(
			includingNode.hasSecurityClass(SecurityClass.S2_Authenticated),
		).toBe(true);
		t.expect(
			includingNode.hasSecurityClass(SecurityClass.S2_Unauthenticated),
		).toBe(true);
		t.expect(
			includingNode.hasSecurityClass(SecurityClass.S2_AccessControl),
		).toBe(true);
		t.expect(includingNode.hasSecurityClass(SecurityClass.S0_Legacy)).toBe(
			true,
		);

		const mockIncludingNode = mockController.nodes.get(1)!;
		for (const secClass of [
			SecurityClass.S2_AccessControl,
			SecurityClass.S2_Authenticated,
			SecurityClass.S2_Unauthenticated,
			SecurityClass.S0_Legacy,
		]) {
			t.expect(
				mockIncludingNode.encodingContext.hasSecurityClass(
					26,
					secClass,
				),
			).toBe(true);
		}
	},
});

integrationTest(
	"S2 bootstrapping succeeds when switching to the new network cache is slow",
	{
		// debug: true,

		controllerCapabilities: {
			noNodesIncluded: true,
		},

		testBody: async (t, driver, nodes, mockController) => {
			mockController.networkToJoin = {
				homeId: 0xc0ffee00,
				assignedNodeId: 26,
				includingNode: {
					id: 1,
					capabilities: {
						nodeType: NodeType.Controller,
						basicDeviceClass: BasicDeviceClass["Static Controller"],
						genericDeviceClass: 0x02,
						specificDeviceClass: 0x01,
					},
				},
				securityKeys: {
					S2_Unauthenticated: randomBytes(16),
				},
			};

			let includingNodeKnownAtKEXGet: boolean | undefined;
			const kexGetReceived = new Promise<void>((resolve) => {
				const handleBootstrapInitiation =
					driver["handleBootstrapInitiationFromUnknownNode"].bind(
						driver,
					);
				driver["handleBootstrapInitiationFromUnknownNode"] = (cc) => {
					const handled = handleBootstrapInitiation(cc);
					if (handled) {
						includingNodeKnownAtKEXGet =
							driver.controller.nodes.has(1);
						resolve();
					}
					return handled;
				};
			});

			// Simulate a slow filesystem: Open the new databases only after
			// the driver has received KEX Get from the including node
			const initNetworkCache = driver["initNetworkCache"].bind(driver);
			driver["initNetworkCache"] = async (homeId) => {
				await kexGetReceived;
				await initNetworkCache(homeId);
			};

			const networkJoined = new Promise<void>((resolve) => {
				driver.controller.once("network joined", () => resolve());
			});

			await driver.controller.beginJoiningNetwork();
			await networkJoined;

			t.expect(includingNodeKnownAtKEXGet).toBe(false);

			const includingNode = driver.controller.nodes.get(1)!;
			t.expect(
				includingNode.hasSecurityClass(
					SecurityClass.S2_Unauthenticated,
				),
			).toBe(true);

			// The nodes must use the new network's databases
			const securityClasses = includingNode[
				"securityClasses"
			] as unknown as {
				cache: unknown;
			};
			t.expect(securityClasses.cache).toBe(driver.networkCache);
			t.expect(includingNode["_valueDB"]["_db"]).toBe(driver.valueDB);
		},
	},
);
