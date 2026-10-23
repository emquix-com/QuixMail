# QuixMail 0.1.0 validation record

Review date: 2026-10-23 UTC. Environment: Linux, Node 24.19.0.
Compatibility target: EmDash 1.3.1, sandbox-workerd 0.9.5,
plugin-test 0.2.10, plugin-cli 0.13.4. See TECHNICAL-ASSESSMENT.md for
source revision, contracts and architecture decisions.

## Executed checks

366 automated tests in total. Provider expansion details and references are in
PROVIDER-EXPANSION.md. Gmail/Microsoft use administrator-provisioned OAuth apps.

- TypeScript strict checking and ESLint: passed.
- Unit/provider/security suite: 326 tests passed.
- Node EmDashRuntime + SQLite + genuine workerd: 12 tests passed.
  Includes core-generated magic links, selected transport, plugin CC/HTML,
  standard Email settings tests, encrypted secret persistence, missing encryption
  key, private route permission/CSRF, blocked arbitrary hosts/global outbound
  access, and plugin settings/storage isolation.
- Official Cloudflare harness: 28 tests passed using local D1 and Worker Loader.
  Includes all sixteen provider payloads across the production HTTP bridge,
  Mailgun multipart serialization, SES signature verification, encrypted OAuth
  rotation/restart, multi-credential Block Kit forms, permissions/CSRF and logs.
- Official manifest validation, build and bundle validation: passed.
- npm audit: zero known vulnerabilities; full result in npm-audit.json.
- License inventory: 938 unique package versions, development-only; no missing
  package-license declarations. No runtime npm imports in backend.js.
- Native Block Kit renderer previews: four Chromium screenshots reviewed. These
  show actual sandbox responses and deterministic fixtures, not live inbox results.

The final formatting check and archive checksum are recorded with the release
artifact. CI repeats types, lint, unit, Node/workerd, Cloudflare, formatting and audit.
There is no CI publishing job.

## What the evidence does not establish

Provider responses in automated tests are fixtures. Public-DNS answers in the Node
integration test are fixtures, while host SSRF and allowlist checks remain enabled.
No real provider credential or mailbox was available, so no actual email acceptance
or inbox arrival is claimed. A successful HTTP response only means acceptance.

The official Cloudflare runner was tested locally, not deployed to a Cloudflare
account. No full EmDash browser/session installation or registry install/update/
uninstall was performed. The development renderer is not a substitute for that test.

The repository is now accessible and private. The original checkpoint was pushed
with authorization and its GitHub Actions run passed. The provider expansion is
recorded separately; source history records the exact revision. The reserved did:web:quixmail.invalid identity is deliberately
not publishable ownership evidence. Security contact activation is unconfirmed.
`npm run release:check` intentionally fails until the four release-evidence gates
and real publisher metadata are confirmed. No registry release has been published.

## Security and functional boundaries

No bodies, subjects, magic links, local recipient parts or credentials enter plugin
logs. Accepted attempts clear their initial write-ahead unknown error category.
Ambiguous network/timeout/5xx outcomes never trigger automatic retry or failover.
Cross-invocation deduplication is unavailable without an upstream stable message ID.
Node workerd lacks per-plugin CPU/memory quotas; see SECURITY-PRIVACY.md.

The plugin cannot inspect/change host transport selection. Administrators must
confirm it in Settings → Email. DNS checks are observations, not full SPF evaluation
or provider verification. Zoho Mail, SMTP sockets, BCC, attachments, custom headers, delivery
webhooks, queues, analytics and Pro services are excluded from this release.

Follow RELEASE.md for live-account evidence, registry rollout and approval steps.
