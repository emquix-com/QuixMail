# Security policy

QuixMail processes sensitive transactional emails. Never include API keys, message
bodies, reset links, invitation links or personal recipient addresses in public issues.

Planned private reporting channel:
https://github.com/alexandru-b/QuixMail/security/advisories/new

The repository currently exists as a private repository. The publisher must enable
an appropriate private reporting channel and confirm access for outside reporters
before a public release. Until then, this is a local review candidate;
share findings privately with the project owner through the channel that supplied
this source. Do not assume the planned URL currently accepts reports.

Supported security-review target: v0.1.0 candidate on EmDash 1.3.1. Rotate exposed
provider credentials immediately. Preserve the complete host encryption-key list
with protected backups; a database backup alone cannot recover secret settings.

See docs/SECURITY-PRIVACY.md for trust boundaries and known limitations.
