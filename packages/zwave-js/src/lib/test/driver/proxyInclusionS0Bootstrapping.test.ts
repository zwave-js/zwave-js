import {
	InclusionControllerCCComplete,
	InclusionControllerCCInitiate,
	InclusionControllerStatus,
	InclusionControllerStep,
} from "@zwave-js/cc";
import { CommandClasses, SecurityClass } from "@zwave-js/core";
import {
	type MockNodeBehavior,
	createMockZWaveRequestFrame,
} from "@zwave-js/testing";
import { wait } from "alcalzone-shared/async";

import { SecurityBootstrapFailure } from "../../controller/Inclusion.js";
import type { ZWaveNode } from "../../node/Node.js";
import { integrationTest } from "../integrationTestSuiteMulti.js";

interface TestCase {
	name: string;
	/** The step and status of each Complete command sent by the inclusion controller */
	responses: [step: number, status: number][];
	expected: SecurityBootstrapFailure | undefined;
}

const testCases: TestCase[] = [
	{
		name: "succeeds when the inclusion controller reports success",
		responses: [
			[InclusionControllerStep.S0Inclusion, InclusionControllerStatus.OK],
		],
		expected: undefined,
	},
	{
		name: "fails immediately when the inclusion controller reports a failure",
		responses: [
			[
				InclusionControllerStep.S0Inclusion,
				InclusionControllerStatus.Failed,
			],
		],
		expected: SecurityBootstrapFailure.Unknown,
	},
	{
		name: "fails immediately when the status is reserved",
		responses: [
			// 0x05 is the lowest reserved status
			[InclusionControllerStep.S0Inclusion, 0x05],
		],
		expected: SecurityBootstrapFailure.Unknown,
	},
	{
		name: "fails immediately when the step is reserved",
		responses: [
			// 0x04 is the lowest reserved step
			[0x04, InclusionControllerStatus.OK],
		],
		expected: SecurityBootstrapFailure.Unknown,
	},
	{
		name: "ignores the completion of a different step",
		responses: [
			[
				InclusionControllerStep.ProxyInclusion,
				InclusionControllerStatus.Failed,
			],
			[InclusionControllerStep.S0Inclusion, InclusionControllerStatus.OK],
		],
		expected: undefined,
	},
];

for (const { name, responses, expected } of testCases) {
	integrationTest(`S0 bootstrapping by an inclusion controller ${name}`, {
		nodeCapabilities: [
			{
				id: 2,
				capabilities: {
					commandClasses: [
						CommandClasses["Inclusion Controller"],
						CommandClasses.Version,
					],
				},
			},
		],

		async customSetup(driver, mockController, [mockInclusionController]) {
			const respondToInitiate: MockNodeBehavior = {
				handleCC(controller, self, receivedCC) {
					if (
						!(receivedCC instanceof InclusionControllerCCInitiate)
					) {
						return;
					}

					void (async () => {
						for (const [step, status] of responses) {
							// The driver only waits for the response after sending the command
							await wait(100);
							await self.sendToController(
								createMockZWaveRequestFrame(
									new InclusionControllerCCComplete({
										nodeId: controller.ownNodeId,
										step,
										status,
									}),
									{ ackRequested: false },
								),
							);
						}
					})();
					return { action: "ok" };
				},
			};
			mockInclusionController.defineBehavior(respondToInitiate);
		},

		async testBody(t, driver, [inclusionController]) {
			const newNode = {
				id: 3,
				deviceClass: { generic: { requiresSecurity: true } },
				supportsCC: (cc: CommandClasses) =>
					cc === CommandClasses.Security,
				securityClasses: new Map<SecurityClass, boolean>(),
			};

			const result = await driver.controller["proxyBootstrap"](
				newNode as unknown as ZWaveNode,
				inclusionController,
			);

			t.expect(result).toBe(expected);
			t.expect(newNode.securityClasses.get(SecurityClass.S0_Legacy)).toBe(
				expected === undefined,
			);
		},
	});
}
