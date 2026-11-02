/**
 * The marks this library writes into the emitted document, which
 * `shared-components.ts` reads and takes off before the text is written. Each
 * rides on the object `@typespec/openapi3` writes for the type it is set on,
 * as `x-nxgt-method` does for `@queryMethod`, so the rewrite never has to
 * infer which service or operation a part of the document came from.
 */

/** On a response header: the component name it is emitted under. */
export const COMPONENT_EXTENSION = 'x-nxgt-component';

/**
 * On an operation: its servers, which belong on its path item. The key ends
 * with the operation's name: operations of a `@sharedRoute` merge into one
 * object, and `@typespec/openapi3` lets the last of two equal keys win.
 */
export const SERVERS_EXTENSION = 'x-nxgt-servers-';

/** On an operation: the component name of each shared reply, by status. Keyed as the servers are. */
export const RESPONSES_EXTENSION = 'x-nxgt-responses-';

/** The keys of an object that carry a mark with this prefix. */
export const marksOf = (object: Record<string, unknown>, prefix: string) =>
	Object.keys(object).filter((key) => key.startsWith(prefix));

/** Whether a key is one of the marks. */
export const isMark = (key: string) =>
	key === COMPONENT_EXTENSION ||
	key.startsWith(SERVERS_EXTENSION) ||
	key.startsWith(RESPONSES_EXTENSION);

export type ServerVariable = {
	default: string;
	description?: string;
	enum?: string[];
};

export type Server = {
	url: string;
	description?: string;
	variables?: Record<string, ServerVariable>;
};
