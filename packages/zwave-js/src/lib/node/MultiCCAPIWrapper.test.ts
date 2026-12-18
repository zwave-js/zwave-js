import type { CCAPI, SetValueImplementationHooks } from "@zwave-js/cc";
import { CommandClasses } from "@zwave-js/core";
import { test, vi } from "vitest";

import { createMultiCCAPIWrapper } from "./MultiCCAPIWrapper.js";

function createFakeAPI(
	hooks: SetValueImplementationHooks | undefined,
	hasHooks: boolean = true,
): CCAPI {
	return {
		ccId: CommandClasses["Binary Switch"],
		setValueHooks: hasHooks ? () => hooks : undefined,
	} as unknown as CCAPI;
}

test("setValueHooks is undefined when the API has no hooks", (t) => {
	const wrapper = createMultiCCAPIWrapper([
		createFakeAPI(undefined, false),
		createFakeAPI(undefined, false),
	]);
	t.expect(wrapper.setValueHooks).toBeUndefined();
});

test("setValueHooks returns undefined when no instance returns hooks", (t) => {
	const wrapper = createMultiCCAPIWrapper([
		createFakeAPI(undefined),
		createFakeAPI(undefined),
	]);
	t.expect(wrapper.setValueHooks!({ property: "foo" }, 1)).toBeUndefined();
});

test("setValueHooks calls the hooks of every instance", async (t) => {
	const hooks = [1, 2].map((): Required<SetValueImplementationHooks> => ({
		supervisionDelayedUpdates: true,
		supervisionOnSuccess: vi.fn(),
		supervisionOnFailure: vi.fn(),
		isSplitStateTargetValue: true,
		optimisticallyUpdateRelatedValues: vi.fn(),
		forceVerifyChanges: vi.fn(() => false),
		verifyChanges: vi.fn(),
	}));
	hooks[1].forceVerifyChanges = vi.fn(() => true);

	const wrapper = createMultiCCAPIWrapper(hooks.map((h) => createFakeAPI(h)));
	const merged = wrapper.setValueHooks!({ property: "targetValue" }, true)!;

	t.expect(merged.supervisionDelayedUpdates).toBe(true);
	t.expect(merged.isSplitStateTargetValue).toBe(true);
	t.expect(merged.forceVerifyChanges!()).toBe(true);

	await merged.supervisionOnSuccess!();
	await merged.supervisionOnFailure!();
	merged.optimisticallyUpdateRelatedValues!(true);
	await merged.verifyChanges!();

	for (const h of hooks) {
		t.expect(h.supervisionOnSuccess).toHaveBeenCalledOnce();
		t.expect(h.supervisionOnFailure).toHaveBeenCalledOnce();
		t.expect(h.optimisticallyUpdateRelatedValues).toHaveBeenCalledWith(
			true,
		);
		t.expect(h.verifyChanges).toHaveBeenCalledOnce();
	}
});

test("setValueHooks skips instances that return no hooks", async (t) => {
	const verifyChanges = vi.fn();
	const wrapper = createMultiCCAPIWrapper([
		createFakeAPI(undefined),
		createFakeAPI({ verifyChanges }),
	]);
	const merged = wrapper.setValueHooks!({ property: "targetValue" }, true)!;

	t.expect(merged.supervisionDelayedUpdates).toBeUndefined();
	await merged.verifyChanges!();
	t.expect(verifyChanges).toHaveBeenCalledOnce();
});
