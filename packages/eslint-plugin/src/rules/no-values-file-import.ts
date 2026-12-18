import { AST_NODE_TYPES, type TSESTree } from "@typescript-eslint/utils";

import type { OxlintCompatibleRule } from "../utils.js";

export const noValuesFileImport: OxlintCompatibleRule = {
	createOnce(context) {
		// Imports from .values.ts files resolve in dev mode,
		// but the build output does not contain them
		function checkModuleSource(source: TSESTree.Node | null): void {
			if (
				source?.type === AST_NODE_TYPES.Literal
				&& typeof source.value === "string"
				&& /\.values(\.[cm]?[jt]s)?$/.test(source.value)
			) {
				context.report({
					node: source,
					messageId: "no-values-file-import",
				});
			}
		}

		return {
			ImportDeclaration(node) {
				checkModuleSource(node.source);
			},
			ExportNamedDeclaration(node) {
				checkModuleSource(node.source);
			},
			ExportAllDeclaration(node) {
				checkModuleSource(node.source);
			},
			TSImportEqualsDeclaration(node) {
				if (
					node.moduleReference.type
					=== AST_NODE_TYPES.TSExternalModuleReference
				) {
					checkModuleSource(node.moduleReference.expression);
				}
			},
		};
	},
	meta: {
		docs: {
			description:
				"Disallows imports from `.values.ts` files, which are not part of the build output",
		},
		type: "problem",
		schema: [],
		messages: {
			"no-values-file-import":
				"`.values.ts` files are not part of the build output. Import the CC values from `_CCValues.generated.js` instead.",
		},
	},
	defaultOptions: [],
};
