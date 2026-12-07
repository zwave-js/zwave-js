import { defaultExclude, defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		// Expose gc() so tests can check that objects get garbage collected
		execArgv: ["--expose-gc"],
		exclude: [
			...defaultExclude,
			"build/**",
			".vscode/extensions/**",
			// Transformer tests require dependencies to be compiled
			// and cannot use the @@dev condition..
			"packages/transformers/**",
		],
	},
	ssr: {
		resolve: {
			conditions: ["@@dev"],
		},
	},
});
