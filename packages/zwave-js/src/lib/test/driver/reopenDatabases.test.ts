import fs from "node:fs/promises";
import path from "node:path";

import { test } from "vitest";

import type { Driver } from "../../driver/Driver.js";
import { createAndStartTestingDriver } from "../../driver/DriverMock.js";

// The database initialization is private, but this test is about what it does
// to the database files, not about who calls it.
type DriverInternals = {
	initNetworkCache(homeId: number): Promise<void>;
	initValueDBs(homeId: number): Promise<void>;
	closeDatabases(): Promise<void>;
};

const homeId = 0xd741652d;

function lockFile(cacheDir: string, name: string): string {
	return path.join(cacheDir, `${homeId.toString(16)}.${name}.lock`);
}

function fileExists(file: string): Promise<boolean> {
	return fs.stat(file).then(
		() => true,
		() => false,
	);
}

test.sequential(
	"re-initializing the databases of a running driver releases the previous lock files",
	async (t) => {
		const { driver } = await createAndStartTestingDriver({
			loadConfiguration: false,
			skipControllerIdentification: true,
			skipNodeInterview: true,
		});
		t.onTestFinished(async () => {
			driver.removeAllListeners();
			await driver.destroy();
		});

		const internals = driver as unknown as DriverInternals;

		const openDatabases = async (): Promise<void> => {
			await internals.initNetworkCache(homeId);
			await internals.initValueDBs(homeId);
		};

		// The databases are not opened when the controller identification is
		// skipped, so open them manually
		await openDatabases();
		t.expect(await fileExists(lockFile(driver.cacheDir, "jsonl"))).toBe(true);
		t.expect(await fileExists(lockFile(driver.cacheDir, "values.jsonl")))
			.toBe(true);
		t.expect(await fileExists(lockFile(driver.cacheDir, "metadata.jsonl")))
			.toBe(true);

		// A second init, as it happens when the controller is re-initialized,
		// must not lock the database files against the instances that are still
		// open. Otherwise it fails with `Failed to lock DB file` and leaves the
		// previously opened instances unreachable, but holding their lock.
		await t.expect(openDatabases()).resolves.toBeUndefined();

		// Closing the databases must release the locks, so a later init in the
		// same process (or a restarted application) can open them again
		await internals.closeDatabases();
		t.expect(await fileExists(lockFile(driver.cacheDir, "jsonl"))).toBe(false);
		t.expect(await fileExists(lockFile(driver.cacheDir, "values.jsonl")))
			.toBe(false);
		t.expect(await fileExists(lockFile(driver.cacheDir, "metadata.jsonl")))
			.toBe(false);
	},
);
