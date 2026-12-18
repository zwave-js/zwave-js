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

function isVHelperCall(node: TSESTree.CallExpression): boolean {
	return (
		node.callee.type === AST_NODE_TYPES.MemberExpression
		&& !node.callee.computed
		&& node.callee.object.type === AST_NODE_TYPES.Identifier
		&& node.callee.object.name === "V"
		&& node.callee.property.type === AST_NODE_TYPES.Identifier
		&& vHelperMethods.has(node.callee.property.name)
	);
}

export const consistentCCValueDefinitions: OxlintCompatibleRule = {
	createOnce(context) {
		return {
			Program(node) {
				if (context.sourceCode.text.startsWith(valuesFileHeader)) {
					return;
				}
				context.report({
					node,
					loc: { line: 1, column: 0 },
					messageId: "missing-header",
					fix(fixer) {
						return fixer.insertTextBeforeRange(
							[0, 0],
							valuesFileHeader + "\n",
						);
					},
				});
			},
			CallExpression(node) {
				if (!isVHelperCall(node)) return;

				for (const arg of node.arguments) {
					// Direct `as const` on an argument,
					// or `as const` on the expression body of an arrow function argument.
					// Block-body arrow functions are excluded because their return statements
					// are copied verbatim by the codegen.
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
				"Enforces the codegen header in `*CC.values.ts` files and disallows unnecessary `as const` in CC value definitions, since the V helper type parameters are already `const`-annotated",
		},
		type: "suggestion",
		fixable: "code",
		schema: [],
		messages: {
			"no-as-const": "Unnecessary `as const` in CC value definition.",
			"missing-header":
				"`.values.ts` files must start with the comment that says they are not part of the build output.",
		},
	},
	defaultOptions: [],
};
