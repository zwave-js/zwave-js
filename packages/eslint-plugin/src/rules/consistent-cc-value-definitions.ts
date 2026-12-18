import fs from "node:fs";

import { AST_NODE_TYPES, type TSESTree } from "@typescript-eslint/utils";

import type { OxlintCompatibleRule } from "../utils.js";

const vHelperMethods = new Set([
	"staticProperty",
	"staticPropertyWithName",
	"staticPropertyAndKeyWithName",
	"dynamicPropertyWithName",
	"dynamicPropertyAndKeyWithName",
]);

const valuesFileHeader = `// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.
`;

const generatedValuesModule = "./_CCValues.generated.js";

function isAsConstExpression(
	node: TSESTree.Node,
): node is TSESTree.TSAsExpression {
	return (
		node.type === AST_NODE_TYPES.TSAsExpression
		&& node.typeAnnotation.type === AST_NODE_TYPES.TSTypeReference
		&& node.typeAnnotation.typeName.type === AST_NODE_TYPES.Identifier
		&& node.typeAnnotation.typeName.name === "const"
	);
}

/** Returns the method name of a `V.method(...)` call */
function getVMethodName(node: TSESTree.CallExpression): string | undefined {
	const callee = node.callee;
	if (
		callee.type === AST_NODE_TYPES.MemberExpression
		&& !callee.computed
		&& callee.object.type === AST_NODE_TYPES.Identifier
		&& callee.object.name === "V"
		&& callee.property.type === AST_NODE_TYPES.Identifier
	) {
		return callee.property.name;
	}
}

/** Returns the name of the CC values defined in the `.values.ts` file next to the given CC file */
function getDefinedCCValuesName(ccFilename: string): string | undefined {
	const valuesFilename = ccFilename.replace(/\.ts$/, ".values.ts");
	if (!fs.existsSync(valuesFilename)) return;
	return /\b(\w+CCValues)\b[^=;]*=\s*V\.defineCCValues\b/.exec(
		fs.readFileSync(valuesFilename, "utf8"),
	)?.[1];
}

export const consistentCCValueDefinitions: OxlintCompatibleRule = {
	createOnce(context) {
		let isValuesFile = false;
		let ccValuesName: string | undefined;
		let ccValuesImport: TSESTree.ImportDeclaration | undefined;
		let isCCValuesExported = false;

		// Report imports from .values.ts files. They resolve in dev mode,
		// but the build output does not contain them.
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
			before() {
				// Codegen only reads files with this suffix
				isValuesFile = context.filename.endsWith("CC.values.ts");
				ccValuesName = context.filename.endsWith("CC.ts")
					? getDefinedCCValuesName(context.filename)
					: undefined;
				ccValuesImport = undefined;
				isCCValuesExported = false;
			},
			Program(node) {
				if (
					!isValuesFile
					|| context.sourceCode.text.startsWith(valuesFileHeader)
				) {
					return;
				}
				context.report({
					node,
					loc: { line: 1, column: 0 },
					messageId: "missing-values-file-header",
					fix(fixer) {
						return fixer.insertTextBeforeRange(
							[0, 0],
							valuesFileHeader + "\n",
						);
					},
				});
			},
			ImportDeclaration(node) {
				checkModuleSource(node.source);
				if (
					ccValuesName
					&& context.sourceCode.getText(node)
						=== `import { ${ccValuesName} } from "${generatedValuesModule}";`
				) {
					ccValuesImport = node;
				}
			},
			ExportNamedDeclaration(node) {
				checkModuleSource(node.source);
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
					messageId: "missing-ccvalues-re-export",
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
			CallExpression(node) {
				const method = getVMethodName(node);
				if (method === "defineCCValues") {
					if (!isValuesFile) {
						context.report({
							node,
							messageId: "define-outside-values-file",
						});
					}
					return;
				}
				if (!method || !vHelperMethods.has(method)) return;

				for (const arg of node.arguments) {
					// Return statements in block-body arrow functions are left alone,
					// because codegen copies them verbatim
					const candidate =
						arg.type === AST_NODE_TYPES.ArrowFunctionExpression
							? arg.body
							: arg;
					if (!isAsConstExpression(candidate)) continue;
					context.report({
						node: candidate,
						messageId: "no-as-const",
						fix(fixer) {
							return fixer.replaceText(
								candidate,
								context.sourceCode.getText(
									candidate.expression,
								),
							);
						},
					});
				}
			},
		};
	},
	meta: {
		docs: {
			description:
				'Enforces where and how CC values are defined: only in `.values.ts` files that start with the codegen header, never imported but re-exported by the CC file with `import { FooCCValues } from "./_CCValues.generated.js"; export { FooCCValues };`, and without unnecessary `as const`',
		},
		type: "suggestion",
		fixable: "code",
		schema: [],
		messages: {
			"no-as-const": "Unnecessary `as const` in CC value definition.",
			"define-outside-values-file":
				"CC values must be defined in a `<name>CC.values.ts` file. Codegen only reads those files.",
			"no-values-file-import":
				"`.values.ts` files are not part of the build output. Import the CC values from `_CCValues.generated.js` instead.",
			"missing-ccvalues-re-export":
				'The CC values must be imported and re-exported exactly like this: `import { {{name}} } from "./_CCValues.generated.js";` followed by `export { {{name}} };`.',
			"missing-values-file-header":
				"`.values.ts` files must start with the comment that says they are not part of the build output.",
		},
	},
	defaultOptions: [],
};
