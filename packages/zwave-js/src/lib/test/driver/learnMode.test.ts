import { BasicDeviceClass, NodeType } from "@zwave-js/core";

import {
	JoinNetworkResult,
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
