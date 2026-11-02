/**
 * The variables of a `@pathServer` URL, from `@server`'s parameters model: a
 * property's default is the variable's, its doc the description, and its
 * type, a string, a string enum or a union of strings, its `enum`.
 */
import {
	getDoc,
	type Model,
	type Operation,
	type Program,
	serializeValueAsJson,
	type Type,
} from '@typespec/compiler';
import { $ } from '@typespec/compiler/typekit';
import { $lib } from './lib';
import type { ServerVariable } from './marks';

/** The values a variable may take, when its type lists them. */
function variableEnum(type: Type): string[] | undefined {
	switch (type.kind) {
		case 'String':
			return [type.value];
		case 'Enum':
			return [...type.members.values()].map((member) =>
				String(member.value ?? member.name),
			);
		case 'Union': {
			const values = [...type.variants.values()].map((variant) =>
				variableEnum(variant.type),
			);
			return values.every((value) => value !== undefined)
				? values.flat()
				: undefined;
		}
		default:
			return undefined;
	}
}

/** Whether a type is a string, as `@server`'s variable must be. */
function isStringType(program: Program, type: Type): boolean {
	switch (type.kind) {
		case 'String':
			return true;
		case 'Scalar':
			return $(program).type.isAssignableTo(
				type,
				$(program).builtin.string,
				type,
			);
		case 'Enum':
			return [...type.members.values()].every(
				(member) =>
					member.value === undefined || typeof member.value === 'string',
			);
		case 'Union':
			return [...type.variants.values()].every((variant) =>
				isStringType(program, variant.type),
			);
		default:
			return false;
	}
}

/** `@server`'s parameters: a property's default is the variable's, its doc the description. */
export function serverVariables(
	program: Program,
	target: Operation,
	parameters: Model,
): Record<string, ServerVariable> {
	const variables: Record<string, ServerVariable> = {};
	for (const [name, property] of parameters.properties) {
		if (!isStringType(program, property.type)) {
			$lib.reportDiagnostic(program, {
				code: 'path-server-invalid-variable',
				format: { operation: target.name, variable: name },
				target: property,
			});
			continue;
		}
		const description = getDoc(program, property);
		const values = variableEnum(property.type);
		variables[name] = {
			default:
				property.defaultValue === undefined
					? ''
					: String(
							serializeValueAsJson(
								program,
								property.defaultValue,
								property.type,
							),
						),
			...(description === undefined ? {} : { description }),
			...(values === undefined ? {} : { enum: values }),
		};
	}
	return variables;
}
