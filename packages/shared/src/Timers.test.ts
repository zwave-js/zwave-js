import sinon from "sinon";
import { afterEach, beforeEach, describe, test, vi } from "vitest";

import { setTimer } from "./Timers.js";

/** Makes `setTimeout` return a plain number, like it does in browsers */
function stubNumericTimerHandles(): void {
	const setTimeoutWithHandle = globalThis.setTimeout;
	const clearTimeoutWithHandle = globalThis.clearTimeout;
	const handles = new Map<number, NodeJS.Timeout>();
	let nextId = 1;

	vi.stubGlobal(
		"setTimeout",
		(
			callback: (...args: any[]) => void,
			delay?: number,
			...args: any[]
		) => {
			const id = nextId++;
			handles.set(id, setTimeoutWithHandle(callback, delay, ...args));
			return id;
		},
	);
	vi.stubGlobal("clearTimeout", (id: number) => {
		clearTimeoutWithHandle(handles.get(id));
		handles.delete(id);
	});
}

describe.each([
	{ handles: "Node.js timeout objects", numeric: false },
	{ handles: "numeric timeout handles", numeric: true },
])("Timer with $handles", ({ numeric }) => {
	beforeEach(() => {
		vi.useFakeTimers();
		if (numeric) stubNumericTimerHandles();
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.useRealTimers();
	});

	test("refresh() restarts the timeout", () => {
		const spy = sinon.stub();
		const timer = setTimer(spy, 100, "arg");

		vi.advanceTimersByTime(60);
		timer.refresh();
		vi.advanceTimersByTime(60);
		sinon.assert.notCalled(spy);

		vi.advanceTimersByTime(40);
		sinon.assert.calledOnceWithExactly(spy, "arg");
	});

	test("clear() after refresh() cancels the timeout", () => {
		const spy = sinon.stub();
		const timer = setTimer(spy, 100);

		vi.advanceTimersByTime(60);
		timer.refresh();
		timer.clear();
		vi.advanceTimersByTime(200);
		sinon.assert.notCalled(spy);
	});

	test("refresh() can be called repeatedly and the callback is only called once", () => {
		const spy = sinon.stub();
		const timer = setTimer(spy, 100);

		for (let i = 0; i < 3; i++) {
			vi.advanceTimersByTime(60);
			timer.refresh();
		}
		vi.advanceTimersByTime(60);
		sinon.assert.notCalled(spy);

		vi.advanceTimersByTime(200);
		sinon.assert.calledOnce(spy);
	});
});
