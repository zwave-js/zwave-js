import { type CommandClass, MultiChannelCC } from "@zwave-js/cc";
import {
	NotificationCCReport,
	NotificationCCValues,
} from "@zwave-js/cc/NotificationCC";
import { CommandClasses } from "@zwave-js/core";
import { ccCaps, createMockZWaveRequestFrame } from "@zwave-js/testing";
import { wait } from "alcalzone-shared/async";

import { integrationTest } from "../integrationTestSuite.js";

const HOME_SECURITY = 0x07;
const notificationCaps = ccCaps({
	ccId: CommandClasses.Notification,
	version: 8,
	supportsV1Alarm: false,
	notificationTypesAndEvents: {
		[HOME_SECURITY]: [0x03, 0x07, 0x08],
	},
});

integrationTest(
	"An idle Notification Report without event parameters resets only the values of its endpoint",
	{
		// debug: true,

		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				{
					ccId: CommandClasses["Multi Channel"],
					version: 2,
				},
				notificationCaps,
			],
			endpoints: [{ commandClasses: [notificationCaps] }],
		},

		async testBody(t, driver, node, mockController, mockNode) {
			const motion = NotificationCCValues.notificationVariable(
				"Home Security",
				"Motion sensor status",
			);
			const cover = NotificationCCValues.notificationVariable(
				"Home Security",
				"Cover status",
			);
			// The endpoints hold different events of the same variable
			node.valueDB.setValue(motion.endpoint(0), 0x07);
			node.valueDB.setValue(motion.endpoint(1), 0x08);
			for (const endpoint of [0, 1]) {
				node.valueDB.setValue(cover.endpoint(endpoint), 0x03);
			}

			// Endpoint 1 reports idle without event parameters
			let cc: CommandClass = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: HOME_SECURITY,
				notificationEvent: 0x00,
			});
			cc = MultiChannelCC.encapsulate(cc);
			cc.endpointIndex = 1;
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, { ackRequested: false }),
			);
			await wait(100);

			// Endpoint 1 is idle and endpoint 0 keeps its events
			t.expect(node.getValue(motion.endpoint(1))).toBe(0);
			t.expect(node.getValue(cover.endpoint(1))).toBe(0);
			t.expect(node.getValue(motion.endpoint(0))).toBe(0x07);
			t.expect(node.getValue(cover.endpoint(0))).toBe(0x03);
		},
	},
);
