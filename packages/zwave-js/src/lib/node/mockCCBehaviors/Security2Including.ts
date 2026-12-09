import {
	type CommandClass,
	ECDHProfiles,
	KEXFailType,
	KEXSchemes,
	Security2CC,
	Security2CCKEXFail,
	Security2CCKEXGet,
	Security2CCKEXReport,
	Security2CCKEXSet,
	type Security2CCMessageEncapsulation,
	Security2CCNetworkKeyGet,
	Security2CCNetworkKeyReport,
	Security2CCNetworkKeyVerify,
	Security2CCPublicKeyReport,
	Security2CCTransferEnd,
	Security2Command,
} from "@zwave-js/cc";
import {
	CommandClasses,
	SecurityClass,
	SecurityManager,
	SecurityManager2,
	computePRK,
	deriveSharedECDHSecret,
	deriveTempKeys,
	securityClassOrder,
} from "@zwave-js/core";
import { Bytes, type BytesView } from "@zwave-js/shared";
import {
	type MockController,
	type MockNode,
	type MockNodeBehavior,
	type MockNodeResponse,
	createMockZWaveRequestFrame,
} from "@zwave-js/testing";

import { requestNonce } from "./Security2.js";

const includingNodeStateKey = "Security2_includingNodeState";

interface IncludingNodeState {
	networkKeys: Map<SecurityClass, BytesView>;
	keysToGrant?: SecurityClass[];
	requestPIN?: () => string | Promise<string>;
	kexReport?: Security2CCKEXReport;
	grantedKeys?: SecurityClass[];
	currentKey?: SecurityClass;
	verifiedKeys: Set<SecurityClass>;
}

export interface S2IncludingNodeOptions {
	networkKeys: Map<SecurityClass, BytesView>;
	/** The security classes to grant. Default: all requested classes with a network key */
	keysToGrant?: SecurityClass[];
	/** Returns the PIN of the joining node. Required when an authenticated security class is granted */
	requestPIN?: () => string | Promise<string>;
}

function getIncludingNodeState(self: MockNode): IncludingNodeState | undefined {
	return self.state.get(includingNodeStateKey) as
		| IncludingNodeState
		| undefined;
}

/** Marks only the given key as granted to the joining node, so it is the only one used besides the temporary key */
function grantOnlyKey(
	controller: MockController,
	self: MockNode,
	key: SecurityClass,
): void {
	for (const secClass of securityClassOrder) {
		self.encodingContext.setSecurityClass(
			controller.ownNodeId,
			secClass,
			secClass === key,
		);
	}
}

function getS2SecurityClass(cc: CommandClass): SecurityClass | undefined {
	const encapCC = cc.getEncapsulatingCC(
		CommandClasses["Security 2"],
		Security2Command.MessageEncapsulation,
	) as Security2CCMessageEncapsulation | undefined;
	return encapCC?.securityClass;
}

function abortBootstrapping(
	controller: MockController,
	self: MockNode,
	failType: KEXFailType,
): MockNodeResponse {
	self.state.delete(includingNodeStateKey);
	return {
		action: "sendCC",
		cc: new Security2CCKEXFail({ nodeId: controller.ownNodeId, failType }),
	};
}

async function deriveTempKeysAsIncludingNode(
	controller: MockController,
	self: MockNode,
	state: IncludingNodeState,
	joiningNodePublicKey: BytesView,
): Promise<void> {
	const publicKey = Bytes.from(joiningNodePublicKey);
	const requiresAuthentication = state.grantedKeys!.some(
		(k) =>
			k === SecurityClass.S2_AccessControl
			|| k === SecurityClass.S2_Authenticated,
	);
	if (requiresAuthentication) {
		if (!state.requestPIN) {
			throw new Error(
				"An authenticated security class was granted, but there is no way to get the PIN",
			);
		}
		// With S2 Access Control or S2 Authenticated, the joining node zeroes the first two bytes
		// of its public key. The PIN restores them.
		const pin = await state.requestPIN();
		publicKey.writeUInt16BE(parseInt(pin, 10), 0);
	}

	const sharedSecret = await deriveSharedECDHSecret({
		publicKey,
		privateKey: self.ecdhKeyPair.privateKey,
	});
	const tempKeys = await deriveTempKeys(
		await computePRK(sharedSecret, self.ecdhKeyPair.publicKey, publicKey),
	);

	// The joining node can abort bootstrapping while the user enters the PIN or the keys are derived
	if (getIncludingNodeState(self) !== state) return;

	const sm2 = self.securityManagers.securityManager2!;
	sm2.deleteNonce(controller.ownNodeId);
	sm2.tempKeys.set(controller.ownNodeId, {
		keyCCM: tempKeys.tempKeyCCM,
		personalizationString: tempKeys.tempPersonalizationString,
	});
}

// Answer the KEX Report with the granted keys
const grantKeysAsIncludingNode: MockNodeBehavior = {
	handleCC(controller, self, receivedCC) {
		const state = getIncludingNodeState(self);
		if (
			!state
			|| !(receivedCC instanceof Security2CCKEXReport)
			|| receivedCC.echo
		) {
			return;
		}

		const requestedKeys = receivedCC.requestedKeys;
		state.kexReport = receivedCC;
		state.grantedKeys = (state.keysToGrant ?? requestedKeys).filter(
			(k) => requestedKeys.includes(k) && state.networkKeys.has(k),
		);

		const cc = new Security2CCKEXSet({
			nodeId: controller.ownNodeId,
			echo: false,
			selectedKEXScheme: KEXSchemes.KEXScheme1,
			selectedECDHProfile: ECDHProfiles.Curve25519,
			permitCSA: false,
			grantedKeys: state.grantedKeys,
		});
		return { action: "sendCC", cc };
	},
};

// Answer the joining node's public key with the own one
const exchangePublicKeysAsIncludingNode: MockNodeBehavior = {
	handleCC(controller, self, receivedCC) {
		const state = getIncludingNodeState(self);
		if (
			!state?.grantedKeys
			|| !(receivedCC instanceof Security2CCPublicKeyReport)
			|| receivedCC.includingNode
		) {
			return;
		}

		// Send the own public key right away. Until the PIN is entered, the
		// temporary key is unknown and frames from the joining node cannot be decrypted.
		void deriveTempKeysAsIncludingNode(
			controller,
			self,
			state,
			receivedCC.publicKey,
		).catch((e) => console.error(e));

		const cc = new Security2CCPublicKeyReport({
			nodeId: controller.ownNodeId,
			includingNode: true,
			publicKey: self.ecdhKeyPair.publicKey,
		});
		return { action: "sendCC", cc };
	},
};

// Check the echoed KEX Set and echo the KEX Report
const confirmKEXSetEchoAsIncludingNode: MockNodeBehavior = {
	handleCC(controller, self, receivedCC) {
		const state = getIncludingNodeState(self);
		if (
			!state?.kexReport
			|| !state.grantedKeys
			|| !(receivedCC instanceof Security2CCKEXSet)
			|| !receivedCC.echo
		) {
			return;
		}

		// The echo must be encrypted with the temporary key and match the KEX Set that was sent
		const grantedKeys = state.grantedKeys;
		if (
			getS2SecurityClass(receivedCC) !== SecurityClass.Temporary
			|| receivedCC.selectedKEXScheme !== KEXSchemes.KEXScheme1
			|| receivedCC.selectedECDHProfile !== ECDHProfiles.Curve25519
			// The KEX Set never permits client-side authentication
			|| receivedCC.permitCSA
			|| receivedCC._reserved !== 0
			|| receivedCC.grantedKeys.length !== grantedKeys.length
			|| !receivedCC.grantedKeys.every((k) => grantedKeys.includes(k))
		) {
			return abortBootstrapping(
				controller,
				self,
				KEXFailType.WrongSecurityLevel,
			);
		}

		const { kexReport } = state;
		const cc = new Security2CCKEXReport({
			nodeId: controller.ownNodeId,
			echo: true,
			requestCSA: kexReport.requestCSA,
			supportedKEXSchemes: [...kexReport.supportedKEXSchemes],
			supportedECDHProfiles: [...kexReport.supportedECDHProfiles],
			requestedKeys: [...kexReport.requestedKeys],
		});
		return { action: "sendCC", cc };
	},
};

// Send each requested network key
const sendNetworkKeyAsIncludingNode: MockNodeBehavior = {
	handleCC(controller, self, receivedCC) {
		const state = getIncludingNodeState(self);
		if (
			!state?.grantedKeys
			|| !(receivedCC instanceof Security2CCNetworkKeyGet)
		) {
			return;
		}

		if (getS2SecurityClass(receivedCC) !== SecurityClass.Temporary) {
			return abortBootstrapping(
				controller,
				self,
				KEXFailType.WrongSecurityLevel,
			);
		}

		const key = receivedCC.requestedKey;
		if (!state.grantedKeys.includes(key)) {
			return abortBootstrapping(
				controller,
				self,
				KEXFailType.KeyNotGranted,
			);
		}

		// The joining node verifies the key with a frame encrypted with it.
		// Mark the key as granted until the next request, so it is used for decryption.
		state.currentKey = key;
		grantOnlyKey(controller, self, key);

		const cc = new Security2CCNetworkKeyReport({
			nodeId: controller.ownNodeId,
			grantedKey: key,
			networkKey: state.networkKeys.get(key)!,
		});
		return { action: "sendCC", cc };
	},
};

// Check that the joining node uses the new key, then confirm it
const confirmNetworkKeyAsIncludingNode: MockNodeBehavior = {
	async handleCC(controller, self, receivedCC) {
		const state = getIncludingNodeState(self);
		if (
			state?.currentKey == undefined
			|| !(receivedCC instanceof Security2CCNetworkKeyVerify)
		) {
			return;
		}

		const key = state.currentKey;
		state.currentKey = undefined;
		if (getS2SecurityClass(receivedCC) !== key) {
			return abortBootstrapping(controller, self, KEXFailType.NoVerify);
		}
		state.verifiedKeys.add(key);

		// Transfer End must use the temporary key again, which needs a new SPAN
		const sm2 = self.securityManagers.securityManager2!;
		sm2.deleteNonce(controller.ownNodeId);
		await requestNonce(controller, self);

		const cc = Security2CC.encapsulate(
			new Security2CCTransferEnd({
				nodeId: controller.ownNodeId,
				keyVerified: true,
				keyRequestComplete: false,
			}),
			self.id,
			self.securityManagers,
		);
		return { action: "sendCC", cc };
	},
};

// Finish bootstrapping after the joining node has received all keys
const completeBootstrappingAsIncludingNode: MockNodeBehavior = {
	handleCC(controller, self, receivedCC) {
		const state = getIncludingNodeState(self);
		if (
			!state?.grantedKeys
			|| !(receivedCC instanceof Security2CCTransferEnd)
		) {
			return;
		}

		if (getS2SecurityClass(receivedCC) !== SecurityClass.Temporary) {
			return abortBootstrapping(
				controller,
				self,
				KEXFailType.WrongSecurityLevel,
			);
		}
		// The joining node must have received and verified every granted key
		if (
			!receivedCC.keyRequestComplete
			|| receivedCC.keyVerified
			|| !state.grantedKeys.every((k) => state.verifiedKeys.has(k))
		) {
			return abortBootstrapping(controller, self, KEXFailType.NoVerify);
		}

		// Communicate with the joining node using the granted keys from now on
		for (const secClass of securityClassOrder) {
			self.encodingContext.setSecurityClass(
				controller.ownNodeId,
				secClass,
				state.grantedKeys.includes(secClass),
			);
		}
		const sm2 = self.securityManagers.securityManager2!;
		sm2.tempKeys.delete(controller.ownNodeId);
		sm2.deleteNonce(controller.ownNodeId);
		self.state.delete(includingNodeStateKey);

		return { action: "stop" };
	},
};

// Stop bootstrapping when the joining node aborts it
const handleKEXFailAsIncludingNode: MockNodeBehavior = {
	handleCC(controller, self, receivedCC) {
		if (
			!getIncludingNodeState(self)
			|| !(receivedCC instanceof Security2CCKEXFail)
		) {
			return;
		}
		self.state.delete(includingNodeStateKey);
		return { action: "stop" };
	},
};

/** Sets up a mock node to include the controller with S2 and act as the including controller */
export async function setUpS2IncludingNode(
	self: MockNode,
	options: S2IncludingNodeOptions,
): Promise<void> {
	const sm2 = await SecurityManager2.create();
	for (const [secClass, key] of options.networkKeys) {
		await sm2.setKey(secClass, key);
	}
	// The including node has every key of the new network and no others
	for (const secClass of securityClassOrder) {
		self.encodingContext.setSecurityClass(
			self.id,
			secClass,
			options.networkKeys.has(secClass),
		);
	}
	const s0Key = options.networkKeys.get(SecurityClass.S0_Legacy);
	self.securityManagers = {
		...self.securityManagers,
		securityManager2: sm2,
		securityManager: s0Key
			? new SecurityManager({
					ownNodeId: self.id,
					networkKey: s0Key,
					// Use a high nonce timeout to allow debugging tests more easily
					nonceTimeout: 100000,
				})
			: undefined,
	};

	self.state.set(includingNodeStateKey, {
		networkKeys: options.networkKeys,
		keysToGrant: options.keysToGrant,
		requestPIN: options.requestPIN,
		verifiedKeys: new Set(),
	} satisfies IncludingNodeState);

	self.defineBehavior(
		grantKeysAsIncludingNode,
		exchangePublicKeysAsIncludingNode,
		confirmKEXSetEchoAsIncludingNode,
		sendNetworkKeyAsIncludingNode,
		confirmNetworkKeyAsIncludingNode,
		completeBootstrappingAsIncludingNode,
		handleKEXFailAsIncludingNode,
	);
}

/** Starts S2 bootstrapping of the controller. Call only after {@link setUpS2IncludingNode} */
export async function startS2BootstrappingAsIncludingNode(
	controller: MockController,
	self: MockNode,
): Promise<void> {
	await self.sendToController(
		createMockZWaveRequestFrame(
			new Security2CCKEXGet({ nodeId: controller.ownNodeId }),
		),
	);
}
