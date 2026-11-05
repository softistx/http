/** The library's definition: its name, diagnostics and state keys. */
import { createTypeSpecLibrary, paramMessage } from '@typespec/compiler';

export const $lib = createTypeSpecLibrary({
	name: '@softistx/typespec',
	diagnostics: {
		'duplicate-operation-id': {
			severity: 'error',
			messages: {
				default: paramMessage`Two operations are named ${'id'}: an OpenAPI operation id must be unique.`,
			},
		},
		'resource-name-on-namespace': {
			severity: 'error',
			messages: {
				default:
					"`singular` and `plural` name an interface's resource: a namespace has none. Put them on the interface.",
			},
		},
		'verb-method-mismatch': {
			severity: 'warning',
			messages: {
				default: paramMessage`${'operation'} is sent with ${'method'}, where its verb ${'verb'} is sent with ${'expected'}. Give it that method, or a name that is not a verb.`,
			},
		},
		'query-method-not-post': {
			severity: 'error',
			messages: {
				default: paramMessage`${'operation'} is marked @queryMethod and sent with ${'method'}: @queryMethod marks a @post, which @softistx/typespec writes as a QUERY in OpenAPI 3.2. Make it a @post.`,
			},
		},
		'query-method-needs-openapi-3.2': {
			severity: 'error',
			messages: {
				default: paramMessage`${'operation'} is marked @queryMethod: only OpenAPI 3.2 has a QUERY operation, and openapi-versions asks for ${'version'}. Emit 3.2 only, or take off @queryMethod.`,
			},
		},
		'query-method-needs-nxgt-emitter': {
			severity: 'error',
			messages: {
				default: paramMessage`${'operation'} is marked @queryMethod: emit with @softistx/typespec, which writes it as a QUERY; @typespec/openapi3 would write a POST.`,
			},
		},
		'shared-component-conflict': {
			severity: 'error',
			messages: {
				default: paramMessage`Two shared ${'kind'} named ${'name'} differ: a component is emitted once. Give each its own name, or make them the same.`,
			},
		},
		'path-server-conflict': {
			severity: 'error',
			messages: {
				default: paramMessage`Two @pathServer of ${'path'} give the server ${'url'} a description or variables that differ. Give the path one definition of it.`,
			},
		},
		'path-server-missing-variable': {
			severity: 'error',
			messages: {
				default: paramMessage`The server URL ${'url'} of ${'operation'} has {${'variable'}}, which is not a property of its parameters. Add the variable, or take the braces out.`,
			},
		},
		'path-server-invalid-variable': {
			severity: 'error',
			messages: {
				default: paramMessage`The variable ${'variable'} of the @pathServer of ${'operation'} is not a string, a string enum or a union of strings: an OpenAPI server variable is a string.`,
			},
		},
		'shared-header-misplaced': {
			severity: 'error',
			messages: {
				default: paramMessage`${'name'} is marked @sharedHeader outside a response header: it applies to a @header of a reply only, not to a request header or a body property.`,
			},
		},
		'shared-response-merged': {
			severity: 'error',
			messages: {
				default: paramMessage`Operations sharing the route ${'verb'} ${'path'} reply ${'status'} with different responses, one of them a @sharedResponse: @sharedRoute merges them into one reply, which cannot be a component. Give them the same shared response, or none.`,
			},
		},
		'invalid-component-name': {
			severity: 'error',
			messages: {
				default: paramMessage`${'name'} is not a name OpenAPI allows for a component: use letters, digits, '.', '_' and '-'.`,
			},
		},
		'shared-needs-nxgt-emitter': {
			severity: 'error',
			messages: {
				default: paramMessage`${'target'} is marked ${'decorator'}: emit with @softistx/typespec, which writes it; @typespec/openapi3 would write it inline or drop it.`,
			},
		},
		'openapi3-missing': {
			severity: 'error',
			messages: {
				default:
					'The emitter @softistx/typespec runs @typespec/openapi3, which is not installed: add it beside @softistx/typespec.',
			},
		},
		'duplicate-status-reply': {
			severity: 'error',
			messages: {
				default: paramMessage`${'operation'} declares a reply without a body and one with a body of status ${'status'}: the emitter merges them into one, and the reply without a body is lost. Declare the one the route sends.`,
			},
		},
		'merged-status-reply': {
			severity: 'warning',
			messages: {
				default: paramMessage`${'operation'} declares two replies with a body of status ${'status'}: the emitter merges their bodies under the first one's description. Declare the one the route sends.`,
			},
		},
	},
	// `@typespec/openapi3` returns before writing anything on a dry run.
	capabilities: { dryRun: true },
	state: {
		queryMethod: {
			description: 'The operations marked with @queryMethod',
		},
		sharedResponses: {
			description:
				'The models marked with @sharedResponse, to their component name',
		},
		sharedHeaders: {
			description: 'The properties marked with @sharedHeader',
		},
		pathServers: {
			description: 'The operations marked with @pathServer, to their servers',
		},
		operationIds: {
			description: 'The interfaces and namespaces marked with @operationIds',
		},
		operationIdsOptions: {
			description:
				"Each marked interface's or namespace's @operationIds options",
		},
	},
});
