import {
	ECDHProfiles,
	KEXSchemes,
	Security2CC,
	Security2CCKEXReport,
	type Security2CCMessageEncapsulation,
} from "@zwave-js/cc";
import {
	CommandClasses,
	SecurityClass,
	deriveTempKeys,
	securityClassOrder,
} from "@zwave-js/core";
import { createMockZWaveRequestFrame } from "@zwave-js/testing";

import { integrationTest } from "../integrationTestSuite.js";

integrationTest(
	"Frames encrypted with the temporary key are decoded even if all security classes of the sender are cached as not granted",
	{
		// debug: true,

		nodeCapabilities: {
			commandClasses: [CommandClasses["Security 2"]],
			securityClasses: new Set([SecurityClass.S2_Unauthenticated]),
		},

		additionalDriverOptions: {
			testingHooks: {
				skipNodeInterview: true,
			},
		},

		testBody: async (t, driver, node, mockController, mockNode) => {
			// A previous failed bootstrap leaves every security class of the peer marked as not granted
			for (const secClass of securityClassOrder) {
				node.setSecurityClass(secClass, false);
			}
			t.expect(node.getHighestSecurityClass()).toBe(SecurityClass.None);

			const tempKeys = await deriveTempKeys(
				new Uint8Array(16).fill(0xaa),
			);
			const tempNetworkKeys = {
				keyCCM: tempKeys.tempKeyCCM,
				personalizationString: tempKeys.tempPersonalizationString,
			};
			const smDriver = driver.securityManager2!;
			const smNode = mockNode.securityManagers.securityManager2!;
			smDriver.tempKeys.set(mockNode.id, tempNetworkKeys);
			smNode.tempKeys.set(mockController.ownNodeId, tempNetworkKeys);

			// Simulate the nonce exchange
			const receiverEI = await smDriver.generateNonce(mockNode.id);
			smNode.storeRemoteEI(mockController.ownNodeId, receiverEI);

			const received = driver.waitForCommand<Security2CCKEXReport>(
				(cc) => cc instanceof Security2CCKEXReport,
				1000,
			);

			const kexReport = new Security2CCKEXReport({
				nodeId: mockController.ownNodeId,
				echo: true,
				requestCSA: false,
				supportedKEXSchemes: [KEXSchemes.KEXScheme1],
				supportedECDHProfiles: [ECDHProfiles.Curve25519],
				requestedKeys: [SecurityClass.S2_Unauthenticated],
			});
			const cc = Security2CC.encapsulate(
				kexReport,
				mockNode.id,
				mockNode.securityManagers,
			);
			await mockNode.sendToController(
				createMockZWaveRequestFrame(cc, { ackRequested: false }),
			);

			const report = await received;
			t.expect(report.echo).toBe(true);
			const encap = report.getEncapsulatingCC(
				CommandClasses["Security 2"],
			) as Security2CCMessageEncapsulation | undefined;
			t.expect(encap?.securityClass).toBe(SecurityClass.Temporary);
		},
	},
);
