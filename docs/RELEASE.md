# Release procedure and evidence

QuixMail 1.0.0 targets @emquix.com/quixmail. The active CLI identity matches the QuixForms publisher DID. Verify it again before submission.

## Before submission

- Public repository [emquix-com/QuixMail](https://github.com/emquix-com/QuixMail). The GitHub API confirmed private vulnerability reporting and the public security page displayed the reporting action.
- Run the local checks. The release owner approved deferring live provider checks until after publication. The full evidence report will show deferred checks until verified.

## Follow-up verification

Live delivery testing was deferred by the project owner. Keep its evidence flag false until complete. Registry installation is checked after publication.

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
sha256sum dist/quixmail-1.0.0.tar.gz
tar tzf dist/quixmail-1.0.0.tar.gz
```

`release:check` reports missing evidence across both stages.
No publish step appears in CI. After explicit approval and pre-submission checks, sign in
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
establish live provider delivery.

Screenshot capture uses real sandbox admin responses in the official BlockRenderer.
The small `dev/ui` shell is a development-only preview, not a plugin frontend or a
claim that the full EmDash browser/session workflow has been certified. Full browser
registry installation remains a release gate.
