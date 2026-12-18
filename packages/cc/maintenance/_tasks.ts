// oxlint-disable prefer-set-has
import { projectRoot } from "@zwave-js/maintenance";
import { runCodegen } from "@zwave-js/maintenance/runCodegen";
import {
	createValidateArgsTransformer,
	generateValidateArgsFiles,
} from "@zwave-js/transformers/validateArgs";
import c from "ansi-colors";

import { generateCCAPIInterfaceFile } from "./generateCCAPIInterface.js";
import { generateCCExportsFile } from "./generateCCExports.js";
import { generateCCValueDefinitionsFile } from "./generateCCValueDefinitions.js";

const argv = process.argv.slice(2);

const codegen = async () => {
	// Phase 1: Generate auxiliary files in src/ from CC implementations
	await runCodegen({
		packageDir: projectRoot,
		srcDir: "src",
		outDir: "src",
		tsConfigPath: "tsconfig.json",
		cleanOutDir: false,
		unchangedFileHandling: "ignore",
		generateAuxiliaryFiles: [
			generateCCAPIInterfaceFile,
			generateCCExportsFile,
			generateCCValueDefinitionsFile,
		],
	});

	// Phase 2: Pre-process source files for compilation
	await runCodegen({
		packageDir: projectRoot,
		srcDir: "src",
		outDir: "src_gen",
		tsConfigPath: "tsconfig.json",
		getTransformers: (_filePath, content) => {
			// validateArgs transformer for files importing @zwave-js/transformers
			if (content.includes('from "@zwave-js/transformers"')) {
				return [createValidateArgsTransformer()];
			}
		},
		generateAuxiliaryFiles: [generateValidateArgsFiles],
		unchangedFileHandling: "symlink",
	});
};

(async () => {
	if (argv.includes("codegen")) {
		await codegen();
	}
})().catch((e) => {
	console.error(c.red(e.stack));
	console.error(" ");
	process.exit(1);
});
