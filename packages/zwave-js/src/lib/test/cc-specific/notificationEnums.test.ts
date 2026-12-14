import {
	NotificationCCReport,
	NotificationCCValues,
} from "@zwave-js/cc/NotificationCC";
import { CommandClasses, type ValueMetadataNumeric } from "@zwave-js/core";
import { createMockZWaveRequestFrame } from "@zwave-js/testing";
import { wait } from "alcalzone-shared/async";

import { integrationTest } from "../integrationTestSuite.js";

integrationTest.sequential(
	"Notifications with enum event parameters are evaluated correctly",
	{
		// debug: true,

		nodeCapabilities: {
			commandClasses: [
				{
					ccId: CommandClasses.Notification,
					version: 8,
					supportsV1Alarm: false,
					notificationTypesAndEvents: {
						// Water Valve - Valve operation status
						[0x0f]: [0x01],
					},
				},
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const valveOperationStatusId =
				NotificationCCValues.notificationVariable(
					"Water Valve",
					"Valve operation status",
				).id;

			const states = (
				node.getValueMetadata(
					valveOperationStatusId,
				) as ValueMetadataNumeric
			).states;
			t.expect(states).toStrictEqual({
				// For the valve operation status variable, the embedded enum replaces its possible states
				// since there is only one meaningless state, so it doesn't make sense to preserve it
				// This is different from the "Door state" value which has multiple states AND enums
				[0x00]: "Off / Closed",
				[0x01]: "On / Open",
			});

			// Send notifications to the node
			let cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x0f,
				notificationEvent: 0x01,
				eventParameters: Uint8Array.from([0x00]), // Off / Closed
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			// wait a bit for the value to be updated
			await wait(100);

			let value = node.getValue(valveOperationStatusId);
			t.expect(value).toBe(0x00);

			cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x0f,
				notificationEvent: 0x01,
				eventParameters: Uint8Array.from([0x01]), // On / Open
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			await wait(100);

			value = node.getValue(valveOperationStatusId);
			t.expect(value).toBe(0x01);
		},
	},
);

integrationTest.sequential(
	"Notification types with multiple states and optional enums merge/extend states for all of them",
	{
		// debug: true,

		nodeCapabilities: {
			commandClasses: [
				{
					ccId: CommandClasses.Notification,
					version: 8,
					supportsV1Alarm: false,
					notificationTypesAndEvents: {
						// Access Control - Window open and Window closed
						[0x06]: [0x16, 0x17],
					},
				},
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const doorStateValueId = NotificationCCValues.notificationVariable(
				"Access Control",
				"Door state",
			).id;
			const states = (
				node.getValueMetadata(doorStateValueId) as ValueMetadataNumeric
			).states;
			t.expect(states).toStrictEqual({
				[0x16]: "Window/door is open",
				[0x17]: "Window/door is closed",
				// The Door state notification type has an enum for the "open" state
				// We add synthetic values for these (optional!) states in addition to the actual values
				[0x1600]: "Window/door is open in regular position",
				[0x1601]: "Window/door is open in tilt position",
			});

			// Send notifications to the node
			let cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x06,
				notificationEvent: 0x16,
				eventParameters: Uint8Array.from([0x00]), // open in regular position
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			// wait a bit for the value to be updated
			await wait(100);

			let value = node.getValue(doorStateValueId);
			t.expect(value).toBe(0x1600);

			cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x06,
				notificationEvent: 0x16,
				eventParameters: Uint8Array.from([0x01]), // open in tilt position
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			await wait(100);

			value = node.getValue(doorStateValueId);
			t.expect(value).toBe(0x1601);

			cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x06,
				notificationEvent: 0x16, // open
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			await wait(100);

			value = node.getValue(doorStateValueId);
			t.expect(value).toBe(0x16);

			cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x06,
				notificationEvent: 0x17, // closed
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			await wait(100);

			value = node.getValue(doorStateValueId);
			t.expect(value).toBe(0x17);
		},
	},
);

integrationTest.sequential("The 'simple' Door state value works correctly", {
	// debug: true,

	nodeCapabilities: {
		commandClasses: [
			CommandClasses.Version,
			{
				ccId: CommandClasses.Notification,
				isSupported: true,
				version: 8,
				supportsV1Alarm: false,
				notificationTypesAndEvents: {
					// Access Control - Window open and Window closed
					[0x06]: [0x16, 0x17],
				},
			},
		],
	},

	testBody: async (t, driver, node, mockController, mockNode) => {
		const valueIDs = node.getDefinedValueIDs();
		const simpleVID = valueIDs.find(
			(vid) =>
				vid.commandClass === CommandClasses.Notification
				&& vid.propertyKey === "Door state (simple)",
		);
		t.expect(simpleVID).toBeTruthy();

		const meta = node.getValueMetadata(simpleVID!);
		t.expect(meta).toMatchObject({
			ccSpecific: { notificationType: 6 },
			label: "Door state (simple)",
			readable: true,
			states: {
				[0x16]: "Window/door is open",
				[0x17]: "Window/door is closed",
			},
			type: "number",
			writeable: false,
		});

		// Send notifications to the node
		const valueWithEnum = NotificationCCValues.notificationVariable(
			"Access Control",
			"Door state",
		);
		const valueSimple = NotificationCCValues.deprecated_doorStateSimple;

		let cc = new NotificationCCReport({
			nodeId: mockController.ownNodeId,
			notificationType: 0x06,
			notificationEvent: 0x16, // Window/door is open
			eventParameters: Uint8Array.from([0x01]), // ... in tilt position
		});
		await mockNode.sendToController(
			createMockZWaveRequestFrame(cc, {
				ackRequested: false,
			}),
		);
		// wait a bit for the value to be updated
		await wait(100);

		t.expect(node.getValue(valueWithEnum.id)).toBe(0x1601);
		t.expect(node.getValue(valueSimple.id)).toBe(0x16);

		// ===

		cc = new NotificationCCReport({
			nodeId: mockController.ownNodeId,
			notificationType: 0x06,
			notificationEvent: 0x16, // Window/door is open
			eventParameters: Uint8Array.from([0x00]), // ... in regular position
		});
		await mockNode.sendToController(
			createMockZWaveRequestFrame(cc, {
				ackRequested: false,
			}),
		);
		// wait a bit for the value to be updated
		await wait(100);

		t.expect(node.getValue(valueWithEnum.id)).toBe(0x1600);
		t.expect(node.getValue(valueSimple.id)).toBe(0x16);

		// ===

		cc = new NotificationCCReport({
			nodeId: mockController.ownNodeId,
			notificationType: 0x06,
			notificationEvent: 0x16, // Window/door is open
		});
		await mockNode.sendToController(
			createMockZWaveRequestFrame(cc, {
				ackRequested: false,
			}),
		);
		// wait a bit for the value to be updated
		await wait(100);

		t.expect(node.getValue(valueWithEnum.id)).toBe(0x16);
		t.expect(node.getValue(valueSimple.id)).toBe(0x16);

		// ===

		cc = new NotificationCCReport({
			nodeId: mockController.ownNodeId,
			notificationType: 0x06,
			notificationEvent: 0x17, // Window/door is closed
		});
		await mockNode.sendToController(
			createMockZWaveRequestFrame(cc, {
				ackRequested: false,
			}),
		);
		// wait a bit for the value to be updated
		await wait(100);

		t.expect(node.getValue(valueWithEnum.id)).toBe(0x17);
		t.expect(node.getValue(valueSimple.id)).toBe(0x17);
	},
});

integrationTest.sequential(
	"The synthetic 'Opening state' value works correctly",
	{
		// debug: true,

		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				{
					ccId: CommandClasses.Notification,
					isSupported: true,
					version: 8,
					supportsV1Alarm: false,
					notificationTypesAndEvents: {
						// Access Control - Window open and Window closed
						[0x06]: [0x16, 0x17],
					},
				},
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const valueIDs = node.getDefinedValueIDs();
			const openingStateVID = valueIDs.find(
				(vid) =>
					vid.commandClass === CommandClasses.Notification
					&& vid.propertyKey === "Opening state",
			);
			t.expect(openingStateVID).toBeTruthy();

			const getOpeningStateMeta = () =>
				node.getValueMetadata(openingStateVID!) as ValueMetadataNumeric;

			t.expect(getOpeningStateMeta()).toMatchObject({
				ccSpecific: { notificationType: 6 },
				label: "Opening state",
				readable: true,
				states: {
					[0x00]: "Closed",
					[0x01]: "Open",
				},
				type: "number",
				writeable: false,
			});

			let cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x06,
				notificationEvent: 0x16, // Window/door is open
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			await wait(100);

			t.expect(node.getValue(openingStateVID!)).toBe(0x01);
			t.expect(getOpeningStateMeta().states).toStrictEqual({
				[0x00]: "Closed",
				[0x01]: "Open",
			});

			cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x06,
				notificationEvent: 0x16, // Window/door is open
				eventParameters: Uint8Array.from([0x00]), // ... in regular position
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			await wait(100);

			t.expect(node.getValue(openingStateVID!)).toBe(0x01);
			t.expect(getOpeningStateMeta().states).toStrictEqual({
				[0x00]: "Closed",
				[0x01]: "Open",
			});

			cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x06,
				notificationEvent: 0x16, // Window/door is open
				eventParameters: Uint8Array.from([0x01]), // ... in tilt position
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			await wait(100);

			t.expect(node.getValue(openingStateVID!)).toBe(0x02);
			t.expect(getOpeningStateMeta().states).toStrictEqual({
				[0x00]: "Closed",
				[0x01]: "Open",
				[0x02]: "Tilted",
			});

			cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x06,
				notificationEvent: 0x17, // Window/door is closed
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			await wait(100);

			t.expect(node.getValue(openingStateVID!)).toBe(0x00);
			t.expect(getOpeningStateMeta().states).toStrictEqual({
				[0x00]: "Closed",
				[0x01]: "Open",
				[0x02]: "Tilted",
			});

			cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x06,
				notificationEvent: 0x16, // Window/door is open
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			await wait(100);

			t.expect(node.getValue(openingStateVID!)).toBe(0x01);
			t.expect(getOpeningStateMeta().states).toStrictEqual({
				[0x00]: "Closed",
				[0x01]: "Open",
				[0x02]: "Tilted",
			});
		},
	},
);

integrationTest.sequential(
	"The synthetic 'Door tilt state' value works correctly",
	{
		// debug: true,

		nodeCapabilities: {
			commandClasses: [
				CommandClasses.Version,
				{
					ccId: CommandClasses.Notification,
					isSupported: true,
					version: 8,
					supportsV1Alarm: false,
					notificationTypesAndEvents: {
						// Access Control - Window open and Window closed
						[0x06]: [0x16, 0x17],
					},
				},
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const tiltVID = NotificationCCValues.deprecated_doorTiltState.id;

			const hasTiltVID = () =>
				node
					.getDefinedValueIDs()
					.some((vid) =>
						NotificationCCValues.deprecated_doorTiltState.is(vid),
					);
			// Before receiving any notifications with the tilt enum, the synthetic value should not exist
			t.expect(hasTiltVID()).toBe(false);

			// Send a notification to the node where the window is not tilted
			let cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x06,
				notificationEvent: 0x16, // Window/door is open
				eventParameters: Uint8Array.from([0x00]), // ... in regular position
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			// wait a bit for the value to be updated
			await wait(100);

			// The value should still not exist
			t.expect(hasTiltVID()).toBe(false);

			// ===

			// Again with tilt
			cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x06,
				notificationEvent: 0x16, // Window/door is open
				eventParameters: Uint8Array.from([0x01]), // ... in tilt position
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			// wait a bit for the value to be updated
			await wait(100);

			// The value should now exist
			t.expect(hasTiltVID()).toBe(true);
			t.expect(node.getValue(tiltVID)).toBe(0x01);

			// ===

			// Again without tilt
			cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x06,
				notificationEvent: 0x16, // Window/door is open
				eventParameters: Uint8Array.from([0x00]), // ... in regular position
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			// wait a bit for the value to be updated
			await wait(100);

			t.expect(node.getValue(tiltVID)).toBe(0x00);

			// ===

			// Again with tilt to be able to detect changes
			cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x06,
				notificationEvent: 0x16, // Window/door is open
				eventParameters: Uint8Array.from([0x01]), // ... in tilt position
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			// wait a bit for the value to be updated
			await wait(100);

			t.expect(node.getValue(tiltVID)).toBe(0x01);

			// ===

			// And now without the enum
			cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x06,
				notificationEvent: 0x17, // Window/door is closed
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			// wait a bit for the value to be updated
			await wait(100);

			t.expect(node.getValue(tiltVID)).toBe(0x00);

			// ===

			// Again with tilt to be able to detect changes
			cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x06,
				notificationEvent: 0x16, // Window/door is open
				eventParameters: Uint8Array.from([0x01]), // ... in tilt position
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			// wait a bit for the value to be updated
			await wait(100);

			t.expect(node.getValue(tiltVID)).toBe(0x01);

			// ===

			// And again without the enum
			cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x06,
				notificationEvent: 0x16, // Window/door is open
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			// wait a bit for the value to be updated
			await wait(100);

			t.expect(node.getValue(tiltVID)).toBe(0x00);
		},
	},
);

integrationTest.sequential(
	"Notification types with 'replace'-type enums fall back to the default value if the event parameter is not contained in the CC",
	{
		// debug: true,

		nodeCapabilities: {
			commandClasses: [
				{
					ccId: CommandClasses.Notification,
					version: 8,
					supportsV1Alarm: false,
					notificationTypesAndEvents: {
						// Water Alarm - Water pressure alarm status
						[0x05]: [0x07],
					},
				},
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			await node.commandClasses.Notification.getSupportedEvents(0x06);

			const waterPressureAlarmValueId =
				NotificationCCValues.notificationVariable(
					"Water Alarm",
					"Water pressure alarm status",
				).id;
			const states = (
				node.getValueMetadata(
					waterPressureAlarmValueId,
				) as ValueMetadataNumeric
			).states;
			t.expect(states).toStrictEqual({
				[0x00]: "idle",
				[0x01]: "No data",
				[0x02]: "Below low threshold",
				[0x03]: "Above high threshold",
				[0x04]: "Max",
			});

			// Send notifications to the node
			let cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x05,
				notificationEvent: 0x07,
				eventParameters: Uint8Array.from([0x02]), // Below low threshold
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			// wait a bit for the value to be updated
			await wait(100);

			let value = node.getValue(waterPressureAlarmValueId);
			t.expect(value).toBe(0x02);

			// Now send one without an event parameter
			cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x05,
				notificationEvent: 0x07,
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			await wait(100);

			value = node.getValue(waterPressureAlarmValueId);
			t.expect(value).toBe(0x01);

			// cc = new NotificationCCReport({
			// 	nodeId: mockController.ownNodeId,
			// 	notificationType: 0x06,
			// 	notificationEvent: 0x16, // open
			// });
			// await mockNode.sendToController(
			// 	createMockZWaveRequestFrame(cc, {
			// 		ackRequested: false,
			// 	}),
			// );
			// await wait(100);

			// value = node.getValue(waterPressureAlarmValueId);
			// t.is(value, 0x16);

			// cc = new NotificationCCReport({
			// 	nodeId: mockController.ownNodeId,
			// 	notificationType: 0x06,
			// 	notificationEvent: 0x17, // closed
			// });
			// await mockNode.sendToController(
			// 	createMockZWaveRequestFrame(cc, {
			// 		ackRequested: false,
			// 	}),
			// );
			// await wait(100);

			// value = node.getValue(waterPressureAlarmValueId);
			// t.is(value, 0x17);
		},
	},
);

integrationTest.sequential(
	"Notifications with an undefined enum event parameter do not update the value",
	{
		// debug: true,

		nodeCapabilities: {
			commandClasses: [
				{
					ccId: CommandClasses.Notification,
					version: 8,
					supportsV1Alarm: false,
					notificationTypesAndEvents: {
						// Water Valve - Valve operation status
						[0x0f]: [0x01],
					},
				},
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const valveOperationStatusId =
				NotificationCCValues.notificationVariable(
					"Water Valve",
					"Valve operation status",
				).id;

			let cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x0f,
				notificationEvent: 0x01,
				eventParameters: Uint8Array.from([0x00]), // Off / Closed
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			await wait(100);
			t.expect(node.getValue(valveOperationStatusId)).toBe(0x00);

			// The Zooz ZAC36 answers Notification Get with a random byte
			cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x0f,
				notificationEvent: 0x01,
				eventParameters: Uint8Array.from([0xc9]),
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			await wait(100);
			t.expect(node.getValue(valveOperationStatusId)).toBe(0x00);
		},
	},
);

integrationTest.sequential(
	"Door state notifications with an undefined enum event parameter are treated as having none",
	{
		// debug: true,

		nodeCapabilities: {
			commandClasses: [
				{
					ccId: CommandClasses.Notification,
					version: 8,
					supportsV1Alarm: false,
					notificationTypesAndEvents: {
						// Access Control - Window/door is open/closed
						[0x06]: [0x16, 0x17],
					},
				},
			],
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			const doorStateId = NotificationCCValues.notificationVariable(
				"Access Control",
				"Door state",
			).id;
			const openingStateId = NotificationCCValues.openingState.id;

			let cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x06,
				notificationEvent: 0x17, // Window/door is closed
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			await wait(100);
			t.expect(node.getValue(doorStateId)).toBe(0x17);
			t.expect(node.getValue(openingStateId)).toBe(0x00);

			cc = new NotificationCCReport({
				nodeId: mockController.ownNodeId,
				notificationType: 0x06,
				notificationEvent: 0x16, // Window/door is open
				eventParameters: Uint8Array.from([0xff]),
			});
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, {
					ackRequested: false,
				}),
			);
			await wait(100);
			t.expect(node.getValue(doorStateId)).toBe(0x16);
			t.expect(node.getValue(openingStateId)).toBe(0x01);
		},
	},
);
