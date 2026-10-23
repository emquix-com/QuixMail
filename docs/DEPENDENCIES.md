# Dependency and license review

QuixMail's shipped backend has no external runtime imports. It is original TypeScript
bundled from src/; official EmDash and Block Kit imports are type-only and erased.
The registry artifact does not contain node_modules, provider SDKs, React components,
WP Mail SMTP source, or competitor code. The package itself is MIT.

All npm dependencies are development-only: official host/CLI/testing packages,
TypeScript, ESLint, Vitest, Vite, screenshot tooling and their transitive packages.
The exact dependency graph is committed in package-lock.json. Rebuild the license
inventory with `node scripts/dependency-licenses.mjs`. The inventory follows lockfile
package boundaries rather than treating vendored test fixtures as npm dependencies.

The official host's development dependency tree includes GPL WordPress parsing code
and LGPL libvips image-processing binaries, among other licenses. They are not linked
into or redistributed with QuixMail's backend.js. Their own license notices remain
in the installed development packages; do not redistribute the entire node_modules
tree as the MIT plugin. Registry bundle inspection is part of release validation.

Pinned official packages: emdash/blocks 1.3.1, plugin-cli 0.13.4, plugin-test 0.2.10,
sandbox-workerd 0.9.5. Do not widen these without compatibility tests.

Patched development-tool overrides:

- Sharp 0.35.5 for the host/local sandbox image tooling, addressing bundled native
  library advisories in older releases.
- Undici 7.30.1 for Miniflare 4.20260730.0, addressing HTTP-client advisories while
  retaining that tool's major version. Other host versions retain their own ranges.

`docs/npm-audit.json` records the actual final audit result and timestamp context in
VALIDATION.md. A clean audit is evidence about known npm advisories, not proof that
QuixMail or EmDash is free of security defects.
