import {
	MultiChannelCCCapabilityGet,
	MultiChannelCCCapabilityReport,
	Security2CCCommandsSupportedGet,
	Security2CCCommandsSupportedReport,
} from "@zwave-js/cc";
import { CommandClasses, SecurityClass } from "@zwave-js/core";
import type { MockNode, MockNodeBehavior } from "@zwave-js/testing";

import { integrationTest } from "../integrationTestSuite.js";

const rootCapabilities = {
	commandClasses: [
		CommandClasses.Version,
		CommandClasses["Z-Wave Plus Info"],
		CommandClasses["Security 2"],
		{
			ccId: CommandClasses["Multi Channel"],
			version: 4,
			secure: true,
		},
	],
	securityClasses: new Set([SecurityClass.S2_AccessControl]),
};

function getQueryCountKey(endpointIndex: number): string {
	return `commandsSupportedGetCount_${endpointIndex}`;
}

function getQueryCount(mockNode: MockNode, endpointIndex: number): number {
	return (
		(mockNode.state.get(getQueryCountKey(endpointIndex)) as
			| number
			| undefined) ?? 0
	);
}

/** Answers S2 Commands Supported queries to endpoints, starting with the given attempt */
function respondToEndpointQueryFromAttempt(
	firstAnswered: number,
): MockNodeBehavior {
	return {
		handleCC(controller, self, receivedCC) {
			if (
				!(receivedCC instanceof Security2CCCommandsSupportedGet)
				|| receivedCC.endpointIndex === 0
			) {
				return;
			}

			const attempt = getQueryCount(self, receivedCC.endpointIndex) + 1;
			self.state.set(getQueryCountKey(receivedCC.endpointIndex), attempt);
			if (attempt < firstAnswered) return { action: "stop" };

			const endpoint = self.endpoints.get(receivedCC.endpointIndex)!;
			const cc = new Security2CCCommandsSupportedReport({
				nodeId: controller.ownNodeId,
				supportedCCs: [...endpoint.implementedCCs]
					.filter(([, info]) => info.secure)
					.map(([ccId]) => ccId),
			});
			return { action: "sendCC", cc };
		},
	};
}

// Securely supported CCs only appear in the S2 Commands Supported Report
const hideSecureCCsInCapabilityReport: MockNodeBehavior = {
	handleCC(controller, self, receivedCC) {
		if (receivedCC instanceof MultiChannelCCCapabilityGet) {
			const endpoint = self.endpoints.get(receivedCC.requestedEndpoint)!;
			const cc = new MultiChannelCCCapabilityReport({
				nodeId: controller.ownNodeId,
				endpointIndex: endpoint.index,
				genericDeviceClass: endpoint.capabilities.genericDeviceClass,
				specificDeviceClass: endpoint.capabilities.specificDeviceClass,
				isDynamic: false,
				wasRemoved: false,
				supportedCCs: [...endpoint.implementedCCs]
					.filter(([, info]) => !info.secure)
					.map(([ccId]) => ccId),
			});
			return { action: "sendCC", cc };
		}
	},
};

// These tests count query attempts, so they must not overlap with others
integrationTest.sequential(
	"The S2 Commands Supported query is retried for endpoints that list Security S2",
	{
		// debug: true,

		nodeCapabilities: {
			...rootCapabilities,
			// Endpoints with different device classes would be ignored
			endpoints: [
				{
					genericDeviceClass: 0x10,
					specificDeviceClass: 0x01,
					commandClasses: [
						CommandClasses["Z-Wave Plus Info"],
						CommandClasses["Security 2"],
						{
							ccId: CommandClasses["Binary Switch"],
							secure: true,
						},
					],
				},
				{
					genericDeviceClass: 0x10,
					specificDeviceClass: 0x01,
					commandClasses: [
						CommandClasses["Z-Wave Plus Info"],
						CommandClasses["Security 2"],
						{
							ccId: CommandClasses["Binary Switch"],
							secure: true,
						},
					],
				},
			],
		},

		customSetup: async (_driver, _controller, mockNode) => {
			mockNode.defineBehavior(
				hideSecureCCsInCapabilityReport,
				respondToEndpointQueryFromAttempt(2),
			);
		},

		testBody: async (t, _driver, node, _mockController, mockNode) => {
			const endpoint = node.getEndpointOrThrow(1);
			t.expect(endpoint.supportsCC(CommandClasses["Binary Switch"])).toBe(
				true,
			);
			t.expect(endpoint.isCCSecure(CommandClasses["Binary Switch"])).toBe(
				true,
			);
			t.expect(endpoint.supportsCC(CommandClasses.Basic)).toBe(false);
			t.expect(getQueryCount(mockNode, 1)).toBe(2);
		},
	},
);

integrationTest.sequential(
	"The S2 Commands Supported query is sent only once to endpoints that do not list Security S2",
	{
		// debug: true,

		nodeCapabilities: {
			...rootCapabilities,
			// Endpoints with different device classes would be ignored
			endpoints: [
				{
					genericDeviceClass: 0x10,
					specificDeviceClass: 0x01,
					commandClasses: [CommandClasses["Z-Wave Plus Info"]],
				},
				{
					genericDeviceClass: 0x10,
					specificDeviceClass: 0x01,
					commandClasses: [CommandClasses["Z-Wave Plus Info"]],
				},
			],
		},

		customSetup: async (_driver, _controller, mockNode) => {
			mockNode.defineBehavior(
				respondToEndpointQueryFromAttempt(Number.POSITIVE_INFINITY),
			);
		},

		testBody: async (t, _driver, node, _mockController, mockNode) => {
			t.expect(getQueryCount(mockNode, 1)).toBe(1);
			t.expect(
				node
					.getEndpointOrThrow(1)
					.isCCSecure(CommandClasses["Z-Wave Plus Info"]),
			).toBe(true);
		},
	},
);
