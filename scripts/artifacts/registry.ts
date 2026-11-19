/**
 * Whether npm's registry knows the package. A network failure answers no.
 * `@softistx/zod`, an optional peer, is not on npmjs yet (it is only on
 * npm.softistx.com), so it answers no here and is left out of the probe
 * install. Temporary, until softistx/nxgt-zod#28 publishes it publicly on npmjs.
 */
export async function onRegistry(name: string): Promise<boolean> {
	const res = await fetch(
		`https://registry.npmjs.org/${name.replace('/', '%2F')}`,
		{ method: 'HEAD' },
	).catch(() => null);
	return res?.ok ?? false;
}
