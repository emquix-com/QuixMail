# Technical verification — 2026-10-22

Reference checkout: emdash-cms/emdash `15557d1ee7c41a8efb3906fc3b58e68086f8fb7d`.
Pinned published packages: emdash 1.3.1, blocks 1.3.1, plugin-cli 0.13.4,
plugin-test 0.2.10, sandbox-workerd 0.9.5. Compatibility is deliberately limited to
EmDash 1.3.1 until another version is tested.

## Confirmed contracts

- `packages/core/src/plugins/email.ts`: EmailPipeline selects one exclusive
  `email:deliver` provider. System messages bypass beforeSend/afterSend, but reach
  the transport. Recursion is guarded. Success is void; errors propagate.
- `plugins/types.ts:1179`: message is {to, cc?, replyTo?, subject, text, html?};
  event includes source. No sender, BCC, attachments, headers, stable request ID,
  or delivery receipt. Sender is transport configuration.
- `astro/routes/api/settings/email.ts`: core settings endpoint requires
  settings:manage and tests through the real pipeline. Selection lives in host
  options, unavailable to plugin-scoped settings. A plugin cannot truthfully
  declare itself currently selected. Last invocation is only historical evidence.
- `plugin-types.ts`: SandboxedPlugin exports hooks and routes. Exclusive registration
  requires hooks.email-transport:register. Use a private admin route with explicit
  settings:manage permission, POST only. Block Kit is host-rendered JSON with
  validated interactions, built-in CSRF headers, size limits and safe link targets.
- `plugins/context.ts`, `http-wire.ts`, workerd wrapper and Cloudflare bridge-http:
  ctx.http.fetch gates hosts and buffers up to 8 MiB. Redirects must be disabled for
  credential-bearing provider requests. AbortSignal is not transported: a local
  deadline cannot promise cancellation. No raw socket/native fallback is acceptable.
- `config/secrets.ts`, settings context and tests: declared secret fields use
  AES-GCM with plugin/key-bound AAD, fingerprinted EMDASH_ENCRYPTION_KEY key lists,
  fail-closed missing keys, masked host admin responses. settings.delete clears;
  blank masked input must preserve. Back up encryption keys separately.
- Storage collections are manifest-declared, plugin-scoped JSON documents with
  indexed query fields, cursor pagination, count and deleteMany. KV and settings
  support revision CAS, suitable for race-safe test throttling. Cron is scoped.
- Official CLI probes default export, builds self-contained plugin.mjs and manifest,
  bundles backend.js; validation rejects Node imports and trust-contract mismatch.
  Bundle caps: 256 KiB total, 128 KiB/file, 20 files. Registry publication requires
  an Atmosphere publisher identity, security contact, and signed-in account.

## Reference review / originality

Read official source and docs under docs/src/content/docs/plugins/creating-plugins
(settings, storage, block-kit, API routes, hooks, CLI, testing, publishing) and
plugins overview, choosing-a-format, your-first-plugin, capabilities, hook reference,
and email guide. Source types/tests take precedence over examples.
Read masonjames/emdash-smtp marketplace plugin, shared delivery/providers/storage/admin
and tests. It already advertises 16 HTTP providers plus trusted-only SMTP/sendmail,
OAuth refresh flows, settings and logs. QuixMail does not copy this implementation.
WP Mail SMTP feature reference and public MailCatcherTrait show mail interception,
provider dispatch and logging patterns; its GPL code is not included or translated.
Public feature references: https://wpmailsmtp.com/features/ and
https://wordpress.org/plugins/wp-mail-smtp/ .

## Product decisions and release constraints

Sixteen HTTPS providers (expanded 2026-10-23; see PROVIDER-EXPANSION.md), conservative failover, metadata-only logs, native Block Kit.
All network exceptions and 5xx responses are ambiguous; no fallback. A recognized
4xx rejection (except timeout/conflict categories) may use an independently configured
backup. No automatic retry queue. Resend and SparkPost get per-attempt idempotency keys;
upstream has no stable message ID, so cross-invocation deduplication cannot be promised.
Zoho Mail, webhooks, SMTP sockets, delivery analytics and durable retries are deferred.
No external QuixMail service, account, licensing, or paid controls.
Real account acceptance and inbox inspection require provider credentials. None were
configured in this environment. Registry installation cannot be proved before an
approved publication with real ownership metadata. Local artifacts are review builds.
