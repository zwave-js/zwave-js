import path from "node:path";

import {
	BinarySwitchCCReport,
	BinarySwitchCCValues,
	CommandClass,
	InvalidCC,
	Security2CC,
	Security2CCMessageEncapsulation,
	Security2CCNonceReport,
	SupervisionCC,
	SupervisionCCReport,
	SupervisionCommand,
} from "@zwave-js/cc";
import {
	CommandClasses,
	SecurityClass,
	SupervisionStatus,
} from "@zwave-js/core";
import { MessageHeaders } from "@zwave-js/serial";
import { isSendDataSinglecast } from "@zwave-js/serial/serialapi";
import {
	type MockControllerBehavior,
	MockZWaveFrameType,
	type MockZWaveRequestFrame,
	type MockNodeBehavior,
	createMockZWaveRequestFrame,
} from "@zwave-js/testing";
import { wait } from "alcalzone-shared/async";

import { integrationTest } from "../integrationTestSuite.js";

integrationTest.sequential(
	"S2 Collisions: the previous SPAN stays valid after the transmit, even if serial collisions delayed it",
	{
		// debug: true,

		// We need the cache to skip the CC interviews and mark S2 as supported
		provisioningDirectory: path.join(
			__dirname,
			"fixtures/s2CollisionsSupervised",
		),

		nodeCapabilities: {
			securityClasses: new Set([SecurityClass.S2_Unauthenticated]),
		},

		customSetup: async (driver, mockController, mockNode) => {
			const respondToSupervisionGet: MockNodeBehavior = {
				handleCC(controller, self, receivedCC) {
					if (
						receivedCC.isEncapsulatedWith(
							CommandClasses.Supervision,
							SupervisionCommand.Get,
						)
					) {
						return { action: "ok" };
					}
				},
			};
			mockNode.defineBehavior(respondToSupervisionGet);
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			// Sync the SPAN first
			await node.commandClasses["Binary Switch"].set(true);

			driver.driverLog.print("---------------");
			driver.driverLog.print("START COLLISION");
			driver.driverLog.print("---------------");

			let crossedFrame: CommandClass | undefined;
			let cansLeft = 2;

			// The first two attempts to send the command fail with a CAN. Before that, the node
			// encrypts its own supervised command with the SPAN the driver just used.
			const respondWithCAN: MockControllerBehavior = {
				async onHostMessage(controller, msg) {
					if (
						cansLeft <= 0
						|| !isSendDataSinglecast(msg)
						|| msg.getNodeId() !== mockNode.id
					) {
						return false;
					}

					if (!crossedFrame) {
						let nodeToHost: CommandClass = new BinarySwitchCCReport(
							{
								nodeId: mockController.ownNodeId,
								currentValue: false,
							},
						);
						nodeToHost = SupervisionCC.encapsulate(
							nodeToHost,
							driver.getNextSupervisionSessionId(
								mockController.ownNodeId,
							),
							false,
						);
						nodeToHost = Security2CC.encapsulate(
							nodeToHost,
							mockNode.id,
							mockNode.securityManagers,
						);
						const raw = await nodeToHost.serialize(
							mockNode.encodingContext,
						);
						crossedFrame = new CommandClass({
							nodeId: mockController.ownNodeId,
							ccId: CommandClasses["Security 2"],
							ccCommand: raw[1],
							payload: raw.subarray(2),
						});
					}

					cansLeft--;
					controller.mockPort.emitData(
						Uint8Array.from([MessageHeaders.CAN]),
					);
					if (cansLeft === 0) controller.autoAckHostMessages = true;
					return true;
				},
			};
			mockController.defineBehavior(respondWithCAN);

			// The node cannot decode the controller's command, because it already used that SPAN.
			// Its own command was in flight before, so it arrives at the controller first,
			// 400 ms after the successful transmission.
			let sentCrossedFrame = false;
			const sendCrossedFrameFirst: MockNodeBehavior = {
				async handleCC(controller, self, receivedCC) {
					if (
						receivedCC instanceof InvalidCC
						&& crossedFrame
						&& !sentCrossedFrame
					) {
						sentCrossedFrame = true;
						await wait(400);
						await self.sendToController(
							createMockZWaveRequestFrame(crossedFrame, {
								ackRequested: true,
							}),
						);
					}
					// Let the default behavior answer with a Nonce Report
					return undefined;
				},
			};
			mockNode.defineBehavior(sendCrossedFrameFirst);

			const reportConfirmation = mockNode.expectControllerFrame(
				(f): f is MockZWaveRequestFrame =>
					f.type === MockZWaveFrameType.Request
					&& f.payload instanceof Security2CCMessageEncapsulation
					&& f.payload.encapsulated instanceof SupervisionCCReport
					&& f.payload.encapsulated.status
						=== SupervisionStatus.Success,
				{ timeout: 2000 },
			);

			mockController.autoAckHostMessages = false;
			const turnOff = node.commandClasses["Binary Switch"].set(false);

			const [turnOffResult, confirmationResult] = await Promise.all([
				turnOff,
				reportConfirmation,
			]);

			t.expect(sentCrossedFrame).toBe(true);
			// The driver decoded the node's command and confirmed it
			t.expect(confirmationResult).toBeDefined();
			t.expect(node.getValue(BinarySwitchCCValues.currentValue.id)).toBe(
				false,
			);
			// ...and did not need to resynchronize
			mockNode.assertReceivedControllerFrame(
				(f) =>
					f.type === MockZWaveFrameType.Request
					&& f.payload instanceof Security2CCNonceReport,
				{
					noMatch: true,
					errorMessage:
						"The driver should not have sent a Nonce Report",
				},
			);
			// The command that collided is still delivered
			t.expect(turnOffResult).toStrictEqual({
				status: SupervisionStatus.Success,
			});
		},
	},
);
