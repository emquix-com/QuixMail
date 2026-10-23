# Provider setup

All providers receive recipients, CC, sender, Reply-To, subject and message bodies.
QuixMail only handles transactional email. Provider accounts, compliance reviews,
quotas and charges remain between the site operator and the provider.

| Provider | Credential / endpoint                                                                                            | Setup and verification                                                                                                                                                                                       |
| -------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Resend   | Bearer API key; `api.resend.com/emails`                                                                          | Add and verify a domain, authorize sending from it, create a sending key. https://resend.com/docs/dashboard/domains/introduction                                                                             |
| Brevo    | v3 API key in `api-key`; `api.brevo.com/v3/smtp/email`                                                           | Enable transactional sending, verify the sender/domain, create an API key. https://developers.brevo.com/docs/send-a-transactional-email                                                                      |
| SendGrid | Bearer key with Mail Send permission; `api.sendgrid.com/v3/mail/send`                                            | Complete Sender Authentication or approved Single Sender verification. https://www.twilio.com/docs/sendgrid/ui/sending-email/sender-verification                                                             |
| Mailgun  | API key via Basic authentication (`api:key`); `api.mailgun.net` or `api.eu.mailgun.net`, `/v3/{domain}/messages` | Select the account's domain region, copy its DNS records and verify them. Sandbox domains have authorized-recipient restrictions. https://documentation.mailgun.com/docs/mailgun/user-manual/domains/domains |
| Postmark | **Server** API token in `X-Postmark-Server-Token`; `api.postmarkapp.com/email`                                   | Verify sender signature/domain, enable account sending, use the default `outbound` transactional stream. An Account token is not a Server token. https://postmarkapp.com/developer/api/email-api             |

For each provider: configure the sender first, send to a controlled mailbox, inspect
the provider activity ID and confirm receipt. Test authentication failures with a
separate nonproduction credential, never by disrupting production email.

Read-only checks use Resend domains, Brevo account, SendGrid scopes, Mailgun domain,
and Postmark server endpoints. They report access only; they do not parse provider
verification into a verified-domain claim. Sender/domain status is confirmed in the
provider dashboard. A restricted sending key may lack read permission.

Resend requests include a random attempt idempotency key (documented provider TTL:
24 hours). QuixMail does not retry timed-out requests and cannot deduplicate separate
EmDash invocations because the upstream message contract has no stable request ID.
Other providers have no idempotency promise in this implementation.

SPF/DKIM/DMARC: copy exact values from the provider. Supply the actual DKIM selector
in Diagnostics; it is never guessed. A TXT observation cannot evaluate recursive SPF
includes, lookup limits, envelope sender, cryptographic DKIM signatures or DMARC
alignment. DNS propagation and provider verification are separate checks.

API references were checked against Resend, Twilio SendGrid and Mailgun official
HTTPS documentation, and official Brevo/Postmark SDK request/response types where
the documentation servers returned HTTP errors. No SDK is included at runtime.
