import {
	Protocols,
	SecurityClass,
	ZWaveErrorCodes,
	assertZWaveError,
} from "@zwave-js/core";
import { MockController } from "@zwave-js/testing";
import { test as baseTest, vi } from "vitest";

import { createDefaultMockControllerBehaviors } from "../../Testing.js";
import type { Driver } from "../driver/Driver.js";
import { createAndStartTestingDriver } from "../driver/DriverMock.js";

import {
	InclusionState,
	InclusionStrategy,
	ProvisioningEntryStatus,
} from "./Inclusion.js";

interface LocalTestContext {
	context: {
		driver: Driver;
		controller: MockController;
	};
}

const dsk = "11111-22222-12345-54321-65535-00001-11111-22222";

const test = baseTest.extend<LocalTestContext>({
	context: [
		async ({}, use) => {
			const context = {} as LocalTestContext["context"];

			const { driver } = await createAndStartTestingDriver({
				loadConfiguration: false,
				skipNodeInterview: true,
				// Only S2 Unauthenticated is configured, Long Range has no keys
				securityKeys: {
					S2_Unauthenticated: new Uint8Array(16).fill(0x01),
				},
				async beforeStartup(mockPort, serial) {
					context.controller = await MockController.create({
						mockPort,
						serial,
					});
					context.controller.defineBehavior(
						...createDefaultMockControllerBehaviors(),
					);
				},
			});
			context.driver = driver;
			// Enabling SmartStart listening mode does not complete with the mock controller
			vi.spyOn(
				driver.controller as any,
				"autoProvisionSmartStart",
			).mockImplementation(() => {});

			await use(context);

			driver.removeAllListeners();
			await driver.destroy();
		},
		{ auto: true },
	],
});

test("provisionSmartStartNode() accepts entries whose security classes all have a key", ({
	context,
	expect,
}) => {
	const { driver } = context;
	driver.controller.provisionSmartStartNode({
		dsk,
		securityClasses: [SecurityClass.S2_Unauthenticated],
	});
	expect(driver.controller.getProvisioningEntry(dsk)).toBeDefined();
});

test("provisionSmartStartNode() throws for security classes without a key and keeps the list unchanged", ({
	context,
	expect,
}) => {
	const { driver } = context;
	assertZWaveError(
		expect,
		() =>
			driver.controller.provisionSmartStartNode({
				dsk,
				securityClasses: [
					SecurityClass.S2_Authenticated,
					SecurityClass.S2_Unauthenticated,
					SecurityClass.S0_Legacy,
				],
			}),
		{
			errorCode: ZWaveErrorCodes.Argument_Invalid,
			messageMatches: "S2_Authenticated, S0_Legacy",
		},
	);
	expect(driver.controller.getProvisioningEntry(dsk)).toBeUndefined();
});

test("provisionSmartStartNode() skips the check for inactive entries, but not when they are activated again", ({
	context,
	expect,
}) => {
	const { driver } = context;
	const entry = {
		dsk,
		status: ProvisioningEntryStatus.Inactive,
		securityClasses: [SecurityClass.S2_Authenticated],
	};
	driver.controller.provisionSmartStartNode(entry);
	expect(driver.controller.getProvisioningEntry(dsk)).toBeDefined();

	assertZWaveError(
		expect,
		() =>
			driver.controller.provisionSmartStartNode({
				...entry,
				status: ProvisioningEntryStatus.Active,
			}),
		{ errorCode: ZWaveErrorCodes.Argument_Invalid },
	);
	expect(driver.controller.getProvisioningEntry(dsk)?.status).toBe(
		ProvisioningEntryStatus.Inactive,
	);
});

test("A rejected update of an entry returned by getProvisioningEntry() keeps the stored entry unchanged", ({
	context,
	expect,
}) => {
	const { driver } = context;
	driver.controller.provisionSmartStartNode({
		dsk,
		securityClasses: [SecurityClass.S2_Unauthenticated],
	});

	const entry = driver.controller.getProvisioningEntry(dsk)!;
	entry.securityClasses.push(SecurityClass.S2_AccessControl);
	assertZWaveError(
		expect,
		() => driver.controller.provisionSmartStartNode(entry),
		{ errorCode: ZWaveErrorCodes.Argument_Invalid },
	);
	expect(
		driver.controller.getProvisioningEntry(dsk)?.securityClasses,
	).toStrictEqual([SecurityClass.S2_Unauthenticated]);
});

test("Entries returned by getProvisioningEntries() do not share the protocol list with the stored entry", ({
	context,
	expect,
}) => {
	const { driver } = context;
	driver.controller.provisionSmartStartNode({
		dsk,
		supportedProtocols: [Protocols.ZWave],
		securityClasses: [SecurityClass.S2_Unauthenticated],
	});

	const [entry] = driver.controller.getProvisioningEntries();
	(entry.supportedProtocols as Protocols[]).unshift(Protocols.ZWaveLongRange);
	expect(
		driver.controller.getProvisioningEntry(dsk)?.supportedProtocols,
	).toStrictEqual([Protocols.ZWave]);
});

test("provisionSmartStartNode() checks Long Range entries only for the security classes Long Range supports", ({
	context,
	expect,
}) => {
	const { driver } = context;
	// S2 Unauthenticated is discarded when including via Long Range
	driver.controller.provisionSmartStartNode({
		dsk,
		protocol: Protocols.ZWaveLongRange,
		securityClasses: [SecurityClass.S2_Unauthenticated],
	});

	assertZWaveError(
		expect,
		() =>
			driver.controller.provisionSmartStartNode({
				dsk,
				supportedProtocols: [Protocols.ZWaveLongRange],
				securityClasses: [SecurityClass.S2_Authenticated],
			}),
		{
			errorCode: ZWaveErrorCodes.Argument_Invalid,
			messageMatches: "Security S2 is not set up for Z-Wave Long Range",
		},
	);
});

test("beginInclusion() throws for a provisioning entry without keys and does not start the inclusion", async ({
	context,
	expect,
}) => {
	const { driver } = context;
	await expect(
		driver.controller.beginInclusion({
			strategy: InclusionStrategy.Security_S2,
			provisioning: {
				dsk,
				securityClasses: [SecurityClass.S2_AccessControl],
			},
		}),
	).rejects.toMatchObject({ code: ZWaveErrorCodes.Argument_Invalid });
	expect(driver.controller.inclusionState).toBe(InclusionState.Idle);
});

test("replaceFailedNode() throws for a provisioning entry without keys and does not start the replacement", async ({
	context,
	expect,
}) => {
	const { driver } = context;
	await expect(
		driver.controller.replaceFailedNode(driver.controller.ownNodeId!, {
			strategy: InclusionStrategy.Security_S2,
			provisioning: {
				dsk,
				securityClasses: [SecurityClass.S2_AccessControl],
			},
		}),
	).rejects.toMatchObject({ code: ZWaveErrorCodes.Argument_Invalid });
	expect(driver.controller.inclusionState).toBe(InclusionState.Idle);
});

test("A stored active entry with unusable security classes can be disabled", ({
	context,
	expect,
}) => {
	const { driver } = context;
	// Entries like this could be stored by older versions
	const entry = {
		dsk,
		securityClasses: [SecurityClass.S2_AccessControl, SecurityClass.None],
	};
	(driver.controller as any).provisioningList = [entry];

	driver.controller.provisionSmartStartNode({
		...entry,
		status: ProvisioningEntryStatus.Inactive,
	});
	expect(driver.controller.getProvisioningEntry(dsk)?.status).toBe(
		ProvisioningEntryStatus.Inactive,
	);
});
