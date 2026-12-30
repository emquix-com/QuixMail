# Changelog

## 1.0.0

Original sandboxed email transport with sixteen HTTPS provider adapters, native Block
Kit setup, independent backup configuration, safe rejection-only fallback,
encrypted secret settings, private indexed metadata logs, bounded retention,
administrator-only rate-limited tests, and conservative DNS observations.

Added activity charts, indexed provider and domain filters, attempt details,
provider setup guidance and sender-specific diagnostic links. Provider responses
were simulated. Live testing is deferred.

Provider expansion: SendLayer, SMTP.com, Elastic Email, Mailjet, MailerSend,
Mandrill, SMTP2GO, SparkPost, Gmail, Microsoft and SES. Added Web Crypto SigV4,
Unicode MIME generation, OAuth token refresh with encrypted CAS rotation, and
conservative partial-recipient handling. Zoho excluded pending a compatible API.
