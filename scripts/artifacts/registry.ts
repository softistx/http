/**
 * Whether npm's registry knows the package. A network failure answers no.
 * A private @softistx package is on GitHub Packages, not npm, so it always
 * answers no here: an optional private peer is deliberately left out of the
 * probe install.
 */
export async function onRegistry(name: string): Promise<boolean> {
	const res = await fetch(
		`https://registry.npmjs.org/${name.replace('/', '%2F')}`,
		{ method: 'HEAD' },
	).catch(() => null);
	return res?.ok ?? false;
}
