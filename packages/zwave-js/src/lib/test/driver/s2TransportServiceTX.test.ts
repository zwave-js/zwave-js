import path from "node:path";

import {
	CommandClass,
	ConfigurationCCBulkSet,
	Security2CC,
	Security2CCMessageEncapsulation,
	SupervisionCCGet,
	SupervisionCCReport,
	SupervisionCommand,
	TransportServiceCCFirstSegment,
	TransportServiceCCSegmentComplete,
	TransportServiceCCSubsequentSegment,
} from "@zwave-js/cc";
import {
	CommandClasses,
	SecurityClass,
	SupervisionStatus,
} from "@zwave-js/core";
import {
	type MockNodeBehavior,
	MockZWaveFrameType,
	type MockZWaveRequestFrame,
	createMockZWaveRequestFrame,
} from "@zwave-js/testing";
import { wait } from "alcalzone-shared/async";

import { integrationTest } from "../integrationTestSuite.js";

integrationTest(
	"Unencrypted Transport Service replies from S2 nodes complete the TX session",
	{
		// Repro for https://github.com/zwave-js/zwave-js/discussions/9624
		// debug: true,

		provisioningDirectory: path.join(
			__dirname,
			"fixtures/s2TransportService",
		),

		nodeCapabilities: {
			securityClasses: new Set([SecurityClass.S2_Authenticated]),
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

			// Reassemble the datagram, confirm it with an unencrypted Segment Complete
			// and answer the encapsulated Supervision Get with an S2 encrypted report
			let datagram: Uint8Array | undefined;
			const handleTransportService: MockNodeBehavior = {
				async handleCC(controller, self, receivedCC) {
					if (
						!(receivedCC instanceof TransportServiceCCFirstSegment)
						&& !(
							receivedCC
							instanceof TransportServiceCCSubsequentSegment
						)
					) {
						return;
					}

					const offset =
						receivedCC instanceof TransportServiceCCFirstSegment
							? 0
							: receivedCC.datagramOffset;
					if (offset === 0) {
						datagram = new Uint8Array(receivedCC.datagramSize);
					}
					datagram!.set(receivedCC.partialDatagram, offset);
					if (
						offset + receivedCC.partialDatagram.length
						< receivedCC.datagramSize
					) {
						return { action: "stop" };
					}

					await self.sendToController(
						createMockZWaveRequestFrame(
							new TransportServiceCCSegmentComplete({
								nodeId: controller.ownNodeId,
								sessionId: receivedCC.sessionId,
							}),
							{ ackRequested: false },
						),
					);

					const command = await CommandClass.parse(datagram!, {
						sourceNodeId: controller.ownNodeId,
						__internalIsMockNode: true,
						...self.encodingContext,
						...self.securityManagers,
						frameType: "singlecast",
					});
					if (
						command instanceof Security2CCMessageEncapsulation
						&& command.encapsulated instanceof SupervisionCCGet
					) {
						const report = Security2CC.encapsulate(
							new SupervisionCCReport({
								nodeId: controller.ownNodeId,
								sessionId: command.encapsulated.sessionId,
								moreUpdatesFollow: false,
								status: SupervisionStatus.Success,
							}),
							self.id,
							self.securityManagers,
						);
						await wait(20);
						await self.sendToController(
							createMockZWaveRequestFrame(report),
						);
					}
					return { action: "stop" };
				},
			};

			mockNode.defineBehavior(
				respondToSupervisionGet,
				handleTransportService,
			);
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			// Synchronize the SPAN first
			await node.commandClasses.Basic.set(1);

			// Large enough to need Transport Service when S2 encrypted
			const parameters = Array.from({ length: 20 }, (_, i) => i + 1);
			const cc = new ConfigurationCCBulkSet({
				nodeId: node.id,
				parameters,
				valueSize: 4,
				values: parameters.map((p) => p * 1000),
			});

			mockNode.clearReceivedControllerFrames();
			const result = await driver.sendCommand(cc, {
				maxSendAttempts: 1,
			});
			t.expect(result).toMatchObject({
				status: SupervisionStatus.Success,
			});

			// The Segment Complete must be accepted, so the last segment is sent only once
			const lastSegments = mockNode.receivedControllerFrames.filter(
				(f): f is MockZWaveRequestFrame =>
					f.type === MockZWaveFrameType.Request
					&& f.payload instanceof TransportServiceCCSubsequentSegment
					&& f.payload.datagramOffset
						+ f.payload.partialDatagram.length
						=== f.payload.datagramSize,
			);
			t.expect(lastSegments.length).toBe(1);
		},
	},
);
