# Contributing

Use Node.js 24 and `npm ci`. Read AGENTS.md and docs/TECHNICAL-ASSESSMENT.md.
Keep changes small and document behavior, compatibility, permissions and tests.

Run `npm run check`, `npm run test:node`, and `npm run test:sandbox`. The latter
start real local workerd processes and require loopback socket access. Do not
replace them with native handler tests. Provider fixtures must not use real secrets.

Each provider needs payload/authentication, acceptance, rejection, rate limit,
timeout and ambiguous-outcome tests. Any failover change needs duplicate-prevention
review. Do not add body/subject logging, arbitrary endpoint configuration, or public
email routes. Document new dependencies and licenses in docs/DEPENDENCIES.md.

No competitor source has been copied into this MIT implementation. Do not import
GPL code or proprietary UI assets. Report security issues privately as described
in SECURITY.md. Publication requires explicit maintainer approval.
