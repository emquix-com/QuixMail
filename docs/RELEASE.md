# Release procedure and evidence

This repository prepares **QuixMail 0.1.0** as a local review candidate. It is not yet
production-approved. Do not publish the local `did:web:quixmail.invalid` identity.
The official CLI accepts its syntax for local builds; that is not publisher proof.

## Required before first public release

- Confirm Webtaculos's Atmosphere handle/DID. Replace the review publisher field.
- Source is pushed to the private alexandru-b/QuixMail repository. Before public
  distribution, confirm repository visibility and an operational security contact;
  the planned GitHub advisory URL is not yet confirmed for outside reporters.
- Use a nonproduction provider key stored through EmDash's encrypted settings, a
  verified sender and controlled mailbox. Exercise a core-generated magic link,
  standard Email test, plugin message with CC/text/HTML, invalid credential, rejected
  sender and independent backup. Record sanitized provider IDs and mailbox evidence.
- Verify registry install/update/uninstall on a staging site after explicitly approved
  publication. The current work has validated the bundle and production runtimes,
  not a public registry listing that does not yet exist.
- Run all checks below after metadata changes. Update release-evidence.json only
  when there is actual evidence, never to silence the release gate.

## Commands

```sh
npm ci
npm run check
npm run test:node
npm run test:sandbox
npm run format:check
npm audit
npm run release:check
sha256sum dist/quixmail-0.1.0.tar.gz
tar tzf dist/quixmail-0.1.0.tar.gz
```

`release:check` intentionally reports pending ownership/live-account/registry gates.
No publish step appears in CI. After explicit approval and successful gates, sign in
with `npx emdash-plugin login <publisher-handle>`, confirm `whoami`, rebuild and
review the archive, then use the official `emdash-plugin publish`. Publication is
an external action and has not been executed here. Because registry installation
requires a registry release, stage that verification as part of an explicitly
approved first-release rollout before announcing general availability.

## Test boundaries

Unit/provider fixtures validate payloads and conservative outcomes. Node integration
uses real EmDashRuntime + SQLite + production workerd, production plugin-route
permission/CSRF checks, encrypted setting writes, core magic-link generation,
transport selection and the standard Settings → Email test route. HTTP responses
and public-DNS answers are deterministic fixtures; no message leaves the test host.

Official @emdash-cms/plugin-test runs the production Cloudflare runner/PluginBridge
with local D1 and Worker Loader: admin rendering, route authorization, settings
restart persistence, HTTP serialization, logs and pagination. It is not a deployed
Cloudflare test; no deployment credential was available. Local runner tests do not
replace the live provider account gate.

Screenshot capture uses real sandbox admin responses in the official BlockRenderer.
The small `dev/ui` shell is a development-only preview, not a plugin frontend or a
claim that the full EmDash browser/session workflow has been certified. Full browser
registry installation remains a release gate.
