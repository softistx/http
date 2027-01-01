# Releasing

## Releasing

Changesets, with independent versions. `bun changeset` describes a change.
Merging to `develop` opens a "Version packages" PR (`release.yml`, which
publishes nothing). **Merging that PR publishes nothing either: a tag does.**

- **A change under `packages/` needs a changeset.** CI runs
  `changeset:status`, except on `changeset-release/develop`.
- **Every package is public on npmjs and nowhere else** (owner, 2026-11-19):
  `publishConfig` is `{ "registry": "https://registry.npmjs.org", "access":
  "public" }`, with the changeset config's `access` `public`. Never
  npm.softistx.com, never GitHub Packages, never two registries (dual
  publishing once gave one version different bytes per registry).
- **`publish.yml` is the one workflow that publishes**, with the org secret
  `NPM_TOKEN` (no `environment:`, no repository secret). From an up-to-date
  `develop`, after merging the Version PR, run `bunx changeset tag`, then
  start one run in any of three ways: push one tag
  (`git push origin <pkg>@<ver>`), `gh release create <tag> --verify-tag`, or
  `gh workflow run publish.yml --ref develop`. One run publishes every
  version npmjs lacks; push the remaining tags one per push, since GitHub
  fires nothing when more than 3 tags are pushed at once. A tag pushed by
  `GITHUB_TOKEN` triggers nothing, and only a commit on develop publishes
  (the run refuses any other). The run builds, runs `verify:artifacts`, then
  `scripts/publish.ts`, and its `close-issues` job closes the issues the
  published versions fixed.
- **`bun publish`, not `changeset publish`.** `scripts/publish.ts` (with
  `scripts/publish/*`) packs each package once into a temp directory, publishes
  that one tarball in dependency order, and skips a version already on npmjs
  (`isPublished`: a 404 means not published, any other failure throws). An
  E409 "previously staged" counts as published. After a publish the tarball's
  sha512 is compared with npmjs's `dist.integrity` (a difference warns). The
  token is read only from `$NPM_TOKEN`, through a throwaway bunfig; nothing
  is written to disk or `~/.npmrc`. `PUBLISH_DRY_RUN=1` adds `--dry-run`.
  It writes `published` and `published-packages` to `$GITHUB_OUTPUT`, and the
  `git-tag` events of `$CHANGESETS_OUTPUT` for a manual run. There is no
  npm token on the laptop: publishing is for CI.

  A transient npmjs failure ("Failed to save packument", a 5xx or 429 status,
  a dropped or refused connection) is retried: 3 attempts in all, waits of
  10 s and 30 s (`scripts/publish/retry.ts`). The registry is asked again
  before each retry and once after the last attempt, so a publish that landed
  counts as published. A 401, 403, 404 or 409 is never retried.
- **No registry configuration is committed**: every `@softistx` and `@nxgt`
  dependency installs from npmjs (no `bunfig.toml`, no `.npmrc`, no install
  token). Apps keep their own `@softistx` route to npm.softistx.com, which
  proxies npmjs, until every app is switched at once.
  A job that installs versions `bun.lock` does not hold passes
  `save-cache: 'false'` to `setup`.
  Workflows run on `${{ fromJSON(vars.CI_RUNNER_LIBS || '"ubuntu-latest"') }}`.
  After a first publish, check each version with
  `npm view <name> version --registry https://registry.npmjs.org`.
- **The release PR needs the repository's switch.** Settings → Actions →
  General → Workflow permissions: *Read and write*, plus *Allow GitHub Actions
  to create and approve pull requests*. The organisation's switch does not
  propagate to the repository. To check it:
  `gh api /repos/softistx/http/actions/permissions/workflow`.
- **Siblings are depended on by `workspace:^`, never `workspace:*`.** The star
  publishes an exact pin, and the consumer ends up with two copies.
- **`typescript` is a peer, `^6.0.3 || ^7.0.0`, in every package.** It
  matches alxia's, which an alxia app installs beside the generator; nxgt-core
  and nxgt-data still say `^6.0.3`. Do not change it in one package alone:
  `scripts/newest-peers.ts` fails on two ranges of different majors.
- **Every package is published, public on npmjs** (`publishConfig`
  `{ registry: "https://registry.npmjs.org", access: "public" }`). Never `"private": true` in a manifest,
  not even for a package that is not ready: `changeset:status` and
  `verify:artifacts` already keep a half-finished package from shipping.
- **Every package is MIT**, `"license": "MIT"`, with `LICENSE` in its `files`
  and a copy of the root `LICENSE` in its directory. A new package copies it.
