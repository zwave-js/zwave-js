import fs from "node:fs";

import { AST_NODE_TYPES, type TSESTree } from "@typescript-eslint/utils";

import type { OxlintCompatibleRule } from "../utils.js";

const generatedValuesModule = "./_CCValues.generated.js";

/** Returns the name of the CC values defined in the `.values.ts` file next to the given CC file */
function getDefinedCCValuesName(ccFilename: string): string | undefined {
	const valuesFilename = ccFilename.replace(/\.ts$/, ".values.ts");
	if (!fs.existsSync(valuesFilename)) return;
	return /\b(\w+CCValues)\b[^=;]*=\s*V\.defineCCValues\b/.exec(
		fs.readFileSync(valuesFilename, "utf8"),
	)?.[1];
}

export const consistentCCValuesReExport: OxlintCompatibleRule = {
	createOnce(context) {
		let ccValuesName: string | undefined;
		let ccValuesImport: TSESTree.ImportDeclaration | undefined;
		let isCCValuesExported = false;

		return {
			before() {
				ccValuesName = getDefinedCCValuesName(context.filename);
				ccValuesImport = undefined;
				isCCValuesExported = false;
			},
			ImportDeclaration(node) {
				if (
					ccValuesName
					&& context.sourceCode.getText(node)
						=== `import { ${ccValuesName} } from "${generatedValuesModule}";`
				) {
					ccValuesImport = node;
				}
			},
			ExportNamedDeclaration(node) {
				if (
					node.specifiers.some(
						(spec) =>
							spec.exported.type === AST_NODE_TYPES.Identifier
							&& spec.exported.name === ccValuesName,
					)
				) {
					isCCValuesExported = true;
				}
			},
			CallExpression(node) {
				// Codegen only reads the definitions in .values.ts files
				if (
					node.callee.type === AST_NODE_TYPES.MemberExpression
					&& !node.callee.computed
					&& node.callee.object.type === AST_NODE_TYPES.Identifier
					&& node.callee.object.name === "V"
					&& node.callee.property.type === AST_NODE_TYPES.Identifier
					&& node.callee.property.name === "defineCCValues"
				) {
					context.report({
						node,
						messageId: "define-in-cc-file",
					});
				}
			},
			"Program:exit"(node) {
				if (!ccValuesName) return;

				// The export must directly follow the import
				const expectedExport = `\nexport { ${ccValuesName} };`;
				const importNode = ccValuesImport;
				if (
					importNode
					&& context.sourceCode.text.startsWith(
						expectedExport,
						importNode.range[1],
					)
				) {
					return;
				}

				context.report({
					node: importNode ?? node,
					messageId: "missing-re-export",
					data: { name: ccValuesName },
					fix:
						importNode && !isCCValuesExported
							? (fixer) =>
									fixer.insertTextAfter(
										importNode,
										expectedExport,
									)
							: undefined,
				});
			},
		};
	},
	meta: {
		docs: {
			description:
				'Requires CC files to re-export their CC values with `import { FooCCValues } from "./_CCValues.generated.js"; export { FooCCValues };` and to define them in a separate `.values.ts` file',
		},
		type: "problem",
		fixable: "code",
		schema: [],
		messages: {
			"define-in-cc-file":
				"CC values must be defined in a `<name>CC.values.ts` file. Codegen only reads those files.",
			"missing-re-export":
				'The CC values must be imported and re-exported exactly like this: `import { {{name}} } from "./_CCValues.generated.js";` followed by `export { {{name}} };`.',
		},
	},
	defaultOptions: [],
};
