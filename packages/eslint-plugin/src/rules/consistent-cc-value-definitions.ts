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

/** Returns the names of the CC values defined in the `.values.ts` file next to the given CC file */
function getDefinedCCValuesNames(ccFilename: string): string[] {
	const valuesFilename = ccFilename.replace(/\.ts$/, ".values.ts");
	if (!fs.existsSync(valuesFilename)) return [];
	const text = fs.readFileSync(valuesFilename, "utf8");
	return [
		...text.matchAll(/^export const (\w+)\b[^=]*=\s*V\.defineCCValues\b/gm),
	].map((m) => m[1]);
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
		function checkImportSource(
			source: TSESTree.Node | null | undefined,
		): void {
			if (source?.type === AST_NODE_TYPES.TSLiteralType) {
				source = source.literal;
			}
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

		// State for checking that a CC file re-exports the values of its .values.ts file.
		// `importsFromGenerated` maps local names of value imports to the imported names.
		let expectedReExports: string[] = [];
		const importsFromGenerated = new Map<
			string,
			{ imported: string; declaration: TSESTree.ImportDeclaration }
		>();
		const reExported = new Set<string>();
		const localExports = new Map<string, string>();

		return {
			Program(node) {
				expectedReExports = [];
				importsFromGenerated.clear();
				reExported.clear();
				localExports.clear();

				if (!isValuesFile(context.filename)) {
					if (context.filename.endsWith("CC.ts")) {
						expectedReExports = getDefinedCCValuesNames(
							context.filename,
						);
					}
					return;
				}

				if (context.sourceCode.text.startsWith(valuesFileHeader)) {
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
				checkImportSource(node.source);
				if (
					node.source.value !== generatedValuesModule
					|| node.importKind === "type"
				) {
					return;
				}
				for (const spec of node.specifiers) {
					if (
						spec.type !== AST_NODE_TYPES.ImportSpecifier
						|| spec.importKind === "type"
						|| spec.imported.type !== AST_NODE_TYPES.Identifier
					) {
						continue;
					}
					importsFromGenerated.set(spec.local.name, {
						imported: spec.imported.name,
						declaration: node,
					});
				}
			},
			ExportNamedDeclaration(node) {
				checkImportSource(node.source);
				if (node.exportKind === "type") return;
				for (const spec of node.specifiers) {
					if (
						spec.exportKind === "type"
						|| spec.exported.type !== AST_NODE_TYPES.Identifier
						|| spec.local.type !== AST_NODE_TYPES.Identifier
					) {
						continue;
					}
					if (node.source?.value === generatedValuesModule) {
						if (spec.local.name === spec.exported.name) {
							reExported.add(spec.exported.name);
						}
					} else if (!node.source) {
						localExports.set(spec.exported.name, spec.local.name);
					}
				}
			},
			TSImportEqualsDeclaration(node) {
				if (
					node.moduleReference.type
					=== AST_NODE_TYPES.TSExternalModuleReference
				) {
					checkImportSource(node.moduleReference.expression);
				}
			},
			TSImportType(node) {
				checkImportSource(node.source ?? node.argument);
			},
			ExportAllDeclaration(node) {
				checkImportSource(node.source);
			},
			ImportExpression(node) {
				checkImportSource(node.source);
			},
			"Program:exit"(node) {
				for (const name of expectedReExports) {
					const exportedLocal = localExports.get(name);
					if (
						reExported.has(name)
						|| (exportedLocal != undefined
							&& importsFromGenerated.get(exportedLocal)?.imported
								=== name)
					) {
						continue;
					}

					const localImport = importsFromGenerated.get(name);
					const existingImport =
						localImport?.imported === name
							? localImport.declaration
							: undefined;
					const lastImport = node.body.findLast(
						(stmt) =>
							stmt.type === AST_NODE_TYPES.ImportDeclaration,
					);
					context.report({
						node: existingImport ?? lastImport ?? node,
						messageId: "missing-ccvalues-re-export",
						data: { name },
						// Adding an import would duplicate the local name
						fix:
							localImport && !existingImport
								? undefined
								: (fixer) => {
										if (existingImport) {
											return fixer.insertTextAfter(
												existingImport,
												`\nexport { ${name} };`,
											);
										}
										const text = `import { ${name} } from "${generatedValuesModule}";\nexport { ${name} };`;
										return lastImport
											? fixer.insertTextAfter(
													lastImport,
													"\n" + text,
												)
											: fixer.insertTextBeforeRange(
													[0, 0],
													text + "\n",
												);
									},
					});
				}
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
				"Enforces where and how CC values are defined: only in `.values.ts` files that start with the codegen header, never imported but re-exported by the CC file from `_CCValues.generated.js`, and without unnecessary `as const`",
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
				"The CC values `{{name}}` must be re-exported from `_CCValues.generated.js`.",
			"missing-values-file-header":
				"`.values.ts` files must start with the comment that says they are not part of the build output.",
		},
	},
	defaultOptions: [],
};
