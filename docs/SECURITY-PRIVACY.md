# Security and privacy model

QuixMail runs in the official sandbox. Runtime source uses no Node APIs, environment
variables, direct global fetch, native companion, custom browser JavaScript, or TCP
SMTP. The bundle only declares `hooks.email-transport:register` and
`network:request`. No content, user-directory, interceptor or arbitrary email-send
capability is requested. Direct tests use the same transport adapters from a private
administrator route; they are not an alternate public email system.

## Credential handling

Ten manifest fields cover primary/backup keys for five providers, each `type: secret`.
EmDash encrypts them with AES-GCM and authenticated plugin/field identity. The host
resolves EMDASH_ENCRYPTION_KEY and rejects missing/malformed keys on writes. QuixMail
never returns plaintext: the UI only receives `has_value`. Empty fields preserve
credentials; explicit clear deletes them. No requests, auth headers, raw provider
errors, signed requests or derived credentials are logged.

The plugin must briefly receive decrypted credentials to authorize its HTTPS
request. The selected provider necessarily receives them. Back up the host encryption
key list separately and revoke provider keys if database/key backups are compromised.

## Network boundaries

Only api.resend.com, api.brevo.com, api.sendgrid.com, api.mailgun.net,
api.eu.mailgun.net, api.postmarkapp.com and cloudflare-dns.com are allowlisted.
Endpoints are constructed internally with fixed HTTPS origins. Domain input cannot
change a hostname. Credential-bearing requests use manual redirect mode. Redirect
responses are unknown outcomes, never followed by QuixMail. Host SSRF/allowlist
checks remain enabled in both production runner tests.

Standalone workerd on Node enforces host capabilities and wall-clock deadlines,
but the current EmDash runner cannot enforce per-plugin CPU/memory quotas. Those
limits require the Cloudflare platform. Direct global fetch is routed to the local
bridge (and rejected without its authentication), rather than reaching the internet.

DNS diagnostics send only the entered domain/selector to Cloudflare's public HTTPS
DNS resolver. Sending sends the message and recipient data to the configured email
provider. QuixMail has no telemetry or Webtaculos/EmQuix backend. Provider retention,
tracking and data locations are governed by your provider account settings.

## Administration

The single route is private, POST-only, declares settings:manage, and requires a
host-attested user. EmDash's production dispatcher checks permission and
X-EmDash-Request CSRF headers before dispatch. QuixMail validates interaction type,
action, enums, string bounds, addresses, selectors, retention and page cursors.
Test/API-access checks use a plugin-scoped CAS throttle; no per-process counter can
be bypassed by another isolate. The UI has no public email relay or bulk-send action.

## Attempt semantics

Each send writes a conservative unknown record before submission. The final update
records explicit acceptance/rejection. A killed invocation can leave the unknown
record. The eight-second local deadline cannot cancel an already-submitted provider
request: AbortSignal is not carried through the current HTTP bridge. Exceptions,
408/409, redirects, unexpected success formats and 5xx never trigger fallback.
Recognized HTTP 400/401/403/422/429 rejections may use one configured backup.

No automatic retry queue exists. Resend uses a per-attempt idempotency key, but
separate upstream invocations have no shared stable ID. Duplicate prevention is
conservative within an invocation, not a universal exactly-once guarantee. Provider
API behavior and host termination cannot make that guarantee possible.

Logs are private, indexed and bounded by retention/cleanup batches. They exclude
bodies, subjects, recipient local parts and CC addresses. Stored provider IDs and
recipient domains may still be personal/operational data; restrict administrator
access. Host logs and provider logs are separate and may contain more data.
If metadata finalization fails after acceptance, QuixMail does not throw and risk a
caller retry. Disabling logs intentionally removes write-ahead audit persistence.

## Release limitations

Real sending credentials were unavailable. No live provider/inbox or public registry
installation was performed. Local Cloudflare Worker Loader tests are not a deployed
Cloudflare account test. Upstream acceptance APIs cannot prove inbox placement.
See RELEASE.md for evidence and blocking checks. Development-only dependency audit
results and overrides are documented in DEPENDENCIES.md.
