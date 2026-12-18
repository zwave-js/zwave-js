import { ConfigurationCC, ConfigurationCCValues } from "@zwave-js/cc";
import { refreshConfigParamMetadataFromConfigFile } from "@zwave-js/cc/ConfigurationCC";
import { ValueMetadata } from "@zwave-js/core";
import { createTestingHost } from "@zwave-js/host";
import { test } from "vitest";

const nodeId = 2;
const parameter = 4;

function setup() {
	const host = createTestingHost();
	const valueDB = host.getValueDB(nodeId);
	for (const endpoint of [0, 1]) {
		valueDB.setMetadata(
			ConfigurationCCValues.paramInformation(parameter).endpoint(
				endpoint,
			),
			{ ...ValueMetadata.Number, isFromConfig: true },
		);
	}
	const hasParamInfo = (endpoint: number) =>
		valueDB.hasMetadata(
			ConfigurationCCValues.paramInformation(parameter).endpoint(
				endpoint,
			),
		);
	return { host, hasParamInfo };
}

test("deserializeParamInformationFromConfig() clears only the param information of the CC's endpoint", (t) => {
	const { host, hasParamInfo } = setup();
	// Load an empty param list from the config into the CC of endpoint 1
	new ConfigurationCC({
		nodeId,
		endpointIndex: 1,
	}).deserializeParamInformationFromConfig(host, new Map() as any);

	// Only endpoint 1 loses its param information
	t.expect(hasParamInfo(0)).toBe(true);
	t.expect(hasParamInfo(1)).toBe(false);
});

test("refreshConfigParamMetadataFromConfigFile() removes only stale params of the given endpoint", (t) => {
	// The testing host has no device config, so every param from a config file is stale
	const { host, hasParamInfo } = setup();
	refreshConfigParamMetadataFromConfigFile(host, nodeId, 1);

	// Only endpoint 1 loses its param information
	t.expect(hasParamInfo(0)).toBe(true);
	t.expect(hasParamInfo(1)).toBe(false);
});
