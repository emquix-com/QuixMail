# Registry listing preparation

Name: QuixMail
Tagline: Reliable Email Delivery for EmDash
Publisher display name: EmQuix (@emquix.com)
Version: 1.0.0
License: MIT
Compatible EmDash: 1.3.1 (exact review target)
Listing content is maintained in docs/registry/.

QuixMail connects EmDash's standard transactional-email pipeline to sixteen HTTPS
providers, including Gmail, Microsoft and Amazon SES, from a genuine sandbox. Follow a native
five-step setup, configure an optional backup, test each provider and inspect private
attempt logs. Clear error categories and conservative fallback help administrators
avoid duplicate authentication emails after uncertain requests.

Free, no QuixMail account. Provider accounts/usage charges still apply. API acceptance
is not delivery confirmation. SMTP sockets, BCC and attachments are not supported by
this release/host contract. Requires a configured sandbox runner and encryption key.

Permissions:

- Email transport registration: selected by the administrator to handle standard
  messages, including sensitive authentication messages.
- Network requests: exact provider API/OAuth hosts, supported regional endpoints
  and the Cloudflare DNS host listed in the manifest. No unrestricted access.
- Settings/KV/storage: plugin-scoped built-in APIs; encrypted credentials and metadata.

The registry uses media/icon.png, media/banner.webp and two gallery screenshots captured with sample data.

[Source](https://github.com/emquix-com/QuixMail) · [Private vulnerability reporting](https://github.com/emquix-com/QuixMail/security/advisories/new)

Providers: Resend, Brevo, SendGrid, Mailgun (US/EU), Postmark, SendLayer, SMTP.com,
Elastic Email, Mailjet, MailerSend, Mandrill, SMTP2GO, SparkPost (US/EU),
Gmail/Google Workspace, Microsoft 365/Outlook and Amazon SES (listed commercial
regions only). Gmail/Microsoft require administrator-owned OAuth apps and initial
refresh-token provisioning. Zoho Mail and generic SMTP are excluded.
