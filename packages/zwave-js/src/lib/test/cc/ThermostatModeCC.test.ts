import {
	CommandClass,
	ThermostatMode,
	ThermostatModeCCSupportedReport,
	ThermostatModeCommand,
} from "@zwave-js/cc";
import { CommandClasses } from "@zwave-js/core";
import { test } from "vitest";

test("the SupportedReport command should ignore reserved bits", async (t) => {
	const cc = (await CommandClass.parse(
		Uint8Array.from([
			CommandClasses["Thermostat Mode"],
			ThermostatModeCommand.SupportedReport,
			0b0000_0010, // Heat
			0b0100_0000, // reserved mode 14
			0xff, // reserved modes 16 to 23
			0xff, // reserved modes 24 to 30, Manufacturer specific
		]),
		{ sourceNodeId: 2 } as any,
	)) as ThermostatModeCCSupportedReport;
	t.expect(cc.constructor).toBe(ThermostatModeCCSupportedReport);
	t.expect(cc.supportedModes).toStrictEqual([
		ThermostatMode.Heat,
		ThermostatMode["Manufacturer specific"],
	]);
});
