# Installation

## Site prerequisites

Use EmDash 1.3.1 with a configured sandbox runner and persistent database. On Node,
EmDash's official workerd runner must be installed and healthy. On Cloudflare,
configure the official Worker Loader runner as described in EmDash's deployment
instructions. QuixMail does not disable isolation or install a native companion.
The site owner configures the runner once; normal registry installation then needs
no site source changes.

Configure `EMDASH_ENCRYPTION_KEY` on the host. Generate it with the pinned EmDash
CLI (`emdash secrets generate`) and follow the host's secret-management guide.
The format is `emdash_enc_v1_` plus 43 base64url characters, not an arbitrary
password or raw hexadecimal key. Back up the complete comma-separated rotation
key list in a secret manager separately from the database.

## Registry installation (after approved publication)

Open Plugins → registry, find QuixMail by Webtaculos, review permissions, install
and enable. Open QuixMail → Setup & providers, finish the wizard, then select
QuixMail in Settings → Email. Use the standard Email test action and inspect the
actual mailbox. A direct QuixMail test does not change transport selection.

No public registry entry exists from this work. The `did:web:quixmail.invalid`
identity is explicitly reserved for local review and must be replaced. Installing
that identity into production would create a different namespace from the eventual
published plugin; do not store production credentials under it.

## Local review

`npm ci && npm run check` builds with the official CLI. `npm run test:node`
starts a real EmDash runtime with SQLite, encrypted settings, the production
workerd runner, auth email generation and the production admin dispatcher.
`npm run test:sandbox` runs the official Cloudflare sandbox harness with local D1
and Worker Loader. Both use deterministic provider responses, not real sending.

The registry archive is `dist/quixmail-0.1.0.tar.gz`; inspect it with
`tar tzf dist/quixmail-0.1.0.tar.gz`. Never publish until docs/RELEASE.md gates pass.
