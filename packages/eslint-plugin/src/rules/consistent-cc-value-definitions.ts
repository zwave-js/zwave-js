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

const valuesFileHeader = `// This file is not part of the build output.
// Codegen compiles the definitions below into _CCValues.generated.ts.
`;

// Codegen only reads files with this suffix
function isValuesFile(filename: string): boolean {
	return filename.endsWith("CC.values.ts");
}

const generatedValuesModule = "./_CCValues.generated.js";

/** Returns the name of the CC values defined in the `.values.ts` file next to the given CC file */
function getDefinedCCValuesName(ccFilename: string): string | undefined {
	const valuesFilename = ccFilename.replace(/\.ts$/, ".values.ts");
	if (!fs.existsSync(valuesFilename)) return;
	return /^export const (\w+)\b[^=]*=\s*V\.defineCCValues\b/m.exec(
		fs.readFileSync(valuesFilename, "utf8"),
	)?.[1];
}

function isValuesFileImport(source: string): boolean {
	return /\.values(\.[cm]?[jt]s)?$/.test(source);
}

function isDefineCCValuesCall(node: TSESTree.CallExpression): boolean {
	return (
		node.callee.type === AST_NODE_TYPES.MemberExpression
		&& node.callee.object.type === AST_NODE_TYPES.Identifier
		&& node.callee.object.name === "V"
		&& node.callee.property.type === AST_NODE_TYPES.Identifier
		&& node.callee.property.name === "defineCCValues"
	);
}

/** Checks for `import { name } from "./_CCValues.generated.js";` */
function isCCValuesImport(
	node: TSESTree.ImportDeclaration,
	name: string,
): boolean {
	const spec = node.specifiers[0];
	return (
		node.source.value === generatedValuesModule
		&& node.importKind !== "type"
		&& node.specifiers.length === 1
		&& spec.type === AST_NODE_TYPES.ImportSpecifier
		&& spec.importKind !== "type"
		&& spec.imported.type === AST_NODE_TYPES.Identifier
		&& spec.imported.name === name
		&& spec.local.name === name
	);
}

/** Checks for `export { name };` */
function isCCValuesExport(
	node: TSESTree.ExportNamedDeclaration,
	name: string,
): boolean {
	const spec = node.specifiers[0];
	return (
		!node.source
		&& node.exportKind !== "type"
		&& node.specifiers.length === 1
		&& spec.exportKind !== "type"
		&& spec.local.type === AST_NODE_TYPES.Identifier
		&& spec.local.name === name
		&& spec.exported.type === AST_NODE_TYPES.Identifier
		&& spec.exported.name === name
	);
}

function isVHelperCall(node: TSESTree.CallExpression): boolean {
	return (
		node.callee.type === AST_NODE_TYPES.MemberExpression
		&& node.callee.object.type === AST_NODE_TYPES.Identifier
		&& node.callee.object.name === "V"
		&& node.callee.property.type === AST_NODE_TYPES.Identifier
		&& vHelperMethods.has(node.callee.property.name)
	);
}

export const consistentCCValueDefinitions: OxlintCompatibleRule = {
	createOnce(context) {
		let ccValuesName: string | undefined;
		let ccValuesImport: TSESTree.ImportDeclaration | undefined;
		let hasCCValuesExport = false;

		function checkModuleSource(source: TSESTree.Node | null): void {
			if (
				source?.type === AST_NODE_TYPES.Literal
				&& typeof source.value === "string"
				&& isValuesFileImport(source.value)
			) {
				context.report({
					node: source,
					messageId: "no-values-file-import",
				});
			}
		}

		return {
			before() {
				ccValuesName = undefined;
				ccValuesImport = undefined;
				hasCCValuesExport = false;
			},
			Program(node) {
				if (context.filename.endsWith("CC.ts")) {
					ccValuesName = getDefinedCCValuesName(context.filename);
				}

				if (
					isValuesFile(context.filename)
					&& !context.sourceCode.text.startsWith(valuesFileHeader)
				) {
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
				}
			},
			ImportDeclaration(node) {
				checkModuleSource(node.source);
				if (ccValuesName && isCCValuesImport(node, ccValuesName)) {
					ccValuesImport = node;
				}
			},
			ExportNamedDeclaration(node) {
				checkModuleSource(node.source);
				// The export must directly follow the import
				if (
					ccValuesName
					&& ccValuesImport
					&& isCCValuesExport(node, ccValuesName)
					&& context.sourceCode.text
						.slice(ccValuesImport.range[1], node.range[0])
						.trim() === ""
				) {
					hasCCValuesExport = true;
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
				if (!ccValuesName || hasCCValuesExport) return;

				const name = ccValuesName;
				const importNode = ccValuesImport;
				context.report({
					node: importNode ?? node,
					messageId: "missing-ccvalues-re-export",
					data: { name },
					fix: importNode
						? (fixer) =>
								fixer.insertTextAfter(
									importNode,
									`\nexport { ${name} };`,
								)
						: undefined,
				});
			},
			CallExpression(node) {
				if (isDefineCCValuesCall(node)) {
					if (!isValuesFile(context.filename)) {
						context.report({
							node,
							messageId: "define-outside-values-file",
						});
					}
					return;
				}

				if (!isVHelperCall(node)) return;

				for (const arg of node.arguments) {
					// Direct `as const` on an argument
					if (isAsConstExpression(arg)) {
						context.report({
							node: arg,
							messageId: "no-as-const",
							fix(fixer) {
								return fixer.replaceText(
									arg,
									context.sourceCode.getText(arg.expression),
								);
							},
						});
					}

					// `as const` on the expression body of an arrow function argument.
					// Block-body arrow functions are excluded because their return statements
					// are copied verbatim by the codegen.
					if (
						arg.type === AST_NODE_TYPES.ArrowFunctionExpression
						&& arg.body.type !== AST_NODE_TYPES.BlockStatement
						&& isAsConstExpression(arg.body)
					) {
						const body = arg.body;
						context.report({
							node: body,
							messageId: "no-as-const",
							fix(fixer) {
								return fixer.replaceText(
									body,
									context.sourceCode.getText(body.expression),
								);
							},
						});
					}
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
