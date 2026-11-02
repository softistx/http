/**
 * An emitted OpenAPI document read from its text and written back as
 * `@typespec/openapi3` writes it, for the rewrites of this emitter. The
 * format is the text's: YAML whatever the file is named, unless `file-type`
 * says JSON. Line endings stay as written: `new-line: crlf` reaches here
 * already applied.
 */
import { parse, stringify } from 'yaml';

export type Document = Record<string, unknown>;

/**
 * The text with `rewrite` applied to its document, and left as it was when
 * `rewrite` says nothing changed.
 */
export function rewriteDocument(
	content: string,
	rewrite: (document: Document) => boolean,
): string {
	const json = content.trimStart().startsWith('{');
	const document = (json ? JSON.parse(content) : parse(content)) as unknown;
	if (typeof document !== 'object' || document === null) return content;
	if (!rewrite(document as Document)) return content;
	const text = json
		? `${JSON.stringify(document, null, 2)}\n`
		: // `@typespec/openapi3`'s own options, so the rest of the text is unchanged.
			stringify(document, {
				singleQuote: true,
				aliasDuplicateObjects: false,
				lineWidth: 0,
				compat: 'yaml-1.1',
			});
	return content.includes('\r\n') ? text.replace(/\n/g, '\r\n') : text;
}
