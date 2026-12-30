# Roadmap

## Post-launch priorities

1. Complete real-account compatibility checks for every provider; preserve sanitized
   acceptance evidence and request/response fixtures without messages or credentials.
2. Exercise approved registry install/update/uninstall against a staging site and
   deployed Cloudflare environment; expand exact EmDash compatibility after tests.
3. Provider-confirmed domain verification with the least additional read permissions.
4. Optional per-source routing only after the upstream message contract has stable
   identifiers and explicit duplication semantics.
5. Internationalized addresses, richer validation, accessibility testing and localization.
6. Expand SES region coverage after endpoint verification; investigate a Zoho Mail
   API preserving both bodies and Reply-To. Add guided OAuth consent only with a
   verified sandbox-compatible callback and state/CSRF design.

## Optional QuixMail Pro (future, not shipped)

Delivery webhooks, bounce/complaint ingestion, suppression lists, analytics based on
real events, durable queues with idempotency, alerts, agency monitoring and optional
EmQuix integration. Slack/Teams delivery would require new credentials/capabilities.
No disabled Pro controls, advertisements, licensing checks or account requirement
are included in Free.

Provider adapters, routing, normalized outcomes, metadata logging and admin UI are
separate modules. Future features must preserve the unknown-outcome rule and scoped
storage. Do not infer consent to centralize message metadata from plugin installation.
