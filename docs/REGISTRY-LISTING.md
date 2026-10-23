# Registry listing preparation

Name: QuixMail
Tagline: Reliable Email Delivery for EmDash
Publisher display name: Webtaculos
Version: 0.1.0
License: MIT
Compatible EmDash: 1.3.1 (exact review target)
Future ecosystem: EmQuix

QuixMail connects EmDash's standard transactional-email pipeline to Resend, Brevo,
SendGrid, Mailgun or Postmark using HTTPS from a genuine sandbox. Follow a native
five-step setup, configure an optional backup, test each provider and inspect private
attempt logs. Clear error categories and conservative fallback help administrators
avoid duplicate authentication emails after uncertain requests.

Free, no QuixMail account. Provider accounts/usage charges still apply. API acceptance
is not delivery confirmation. SMTP sockets, BCC and attachments are not supported by
this release/host contract. Requires a configured sandbox runner and encryption key.

Permissions:

- Email transport registration: selected by the administrator to handle standard
  messages, including sensitive authentication messages.
- Network requests: only the six provider hosts (including Mailgun EU) and Cloudflare
  DNS host listed in the manifest. No unrestricted access.
- Settings/KV/storage: plugin-scoped built-in APIs; encrypted credentials and metadata.

Icon: icon.png (original vector source in assets/icon.svg).
Screenshots: screenshots/ (official renderer previews from local sandbox responses).
Security contact: planned GitHub private advisory URL in SECURITY.md; must be enabled
and confirmed before publication. Publisher DID and repository ownership are pending.
