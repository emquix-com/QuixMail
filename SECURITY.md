# Security policy

QuixMail processes sensitive transactional emails. Never include API keys, message
bodies, reset links, invitation links or personal recipient addresses in public issues.

[Report a vulnerability privately](https://github.com/emquix-com/QuixMail/security/advisories/new) using GitHub private vulnerability reporting. Include your QuixMail and EmDash versions, hosting runtime, impact and sanitized reproduction steps. Use synthetic data.

Supported security-review target: v1.0.0 on EmDash 1.3.1. Rotate exposed
provider credentials immediately. Preserve the complete host encryption-key list
with protected backups; a database backup alone cannot recover secret settings.

See docs/SECURITY-PRIVACY.md for trust boundaries and known limitations.
