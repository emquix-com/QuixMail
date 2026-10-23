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
SparkPost also receives per-attempt idempotency keys; other integrations have no
idempotency promise in this implementation.

SPF/DKIM/DMARC: copy exact values from the provider. Supply the actual DKIM selector
in Diagnostics; it is never guessed. A TXT observation cannot evaluate recursive SPF
includes, lookup limits, envelope sender, cryptographic DKIM signatures or DMARC
alignment. DNS propagation and provider verification are separate checks.

API references were checked against Resend, Twilio SendGrid and Mailgun official
HTTPS documentation, and official Brevo/Postmark SDK request/response types where
the documentation servers returned HTTP errors. No SDK is included at runtime.

## Additional API integrations

| Provider                 | Credentials and setup                                                                                                                                | Sending API                                                                                                                                                      |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SendLayer                | Verify a sender domain; create a Bearer API key.                                                                                                     | [POST /api/v1/email](https://developers.sendlayer.com/api-reference/endpoint/email), `console.sendlayer.com`                                                     |
| SMTP.com                 | API key and the exact sender **channel name** from your account; verify sender/domain.                                                               | [POST /v4/messages](https://www.smtp.com/resources/api-documentation/), `api.smtp.com`                                                                           |
| Elastic Email            | API key with `SendHttp`; use a verified sender. QuixMail uses transactional recipients, preserving visible CC.                                       | [POST /v4/emails/transactional](https://elasticemail.com/developers/api-documentation/rest-api), `api.elasticemail.com`                                          |
| Mailjet                  | API key **and secret key**; validate the sender/domain for that key.                                                                                 | [POST /v3.1/send](https://dev.mailjet.com/email/guides/send-api-v31/), `api.mailjet.com`                                                                         |
| MailerSend               | API token with email sending permission; verify the domain and account.                                                                              | [POST /v1/email](https://developers.mailersend.com/api/v1/email.html), `api.mailersend.com`                                                                      |
| Mandrill                 | Mailchimp Transactional API key and verified SPF/DKIM domain; paid account eligibility applies.                                                      | [POST /api/1.4/messages/send](https://mailchimp.com/developer/transactional/api/messages/send), `mandrillapp.com`                                                |
| SMTP2GO                  | API key permitted to use `/email/send`; verify sender domain/address.                                                                                | [POST /v3/email/send](https://developers.smtp2go.com/reference/send-standard-email), `api.smtp2go.com`                                                           |
| SparkPost                | API key with Transmissions permission; choose US/EU and verify sender domain.                                                                        | [POST /api/v1/transmissions](https://developers.sparkpost.com/api/transmissions/), `api.sparkpost.com` or `api.eu.sparkpost.com`                                 |
| Gmail / Google Workspace | Your own OAuth app client ID/secret and an offline refresh token with `gmail.send`.                                                                  | [POST /gmail/v1/users/me/messages/send](https://developers.google.com/workspace/gmail/api/guides/sending), `gmail.googleapis.com`                                |
| Microsoft 365 / Outlook  | Your own OAuth application, client secret, tenant and delegated `Mail.Send` consent with `offline_access`.                                           | [POST /v1.0/me/sendMail](https://learn.microsoft.com/en-us/graph/api/user-sendmail), `graph.microsoft.com`                                                       |
| Amazon SES               | IAM access key ID and secret key, optional session token; choose the region where your identity is verified. These are **not SES SMTP credentials**. | [POST /v2/email/outbound-emails](https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_SendEmail.html), exact regional `email.{region}.amazonaws.com` hosts |

Read checks for these providers use SendLayer events (one record), SMTP.com channels,
Elastic domains, Mailjet senders, MailerSend domains, Mandrill ping, SMTP2GO key
permissions, SparkPost domains and SES account metadata. Responses are never stored
or shown raw. A restricted sending credential can legitimately fail a read check.
Gmail/Microsoft checks perform only a token exchange and do not request mailbox read
permission. A successful exchange does not prove sender permission.

## Gmail: administrator-owned OAuth

1. In Google Cloud, enable the Gmail API and configure an OAuth consent screen.
   Add the sender as a test user if the consent screen is still in Testing.
2. Create an OAuth **Web application** client. Use a callback under your control;
   Google's OAuth 2.0 Playground can be used with **your own OAuth credentials**
   and its documented redirect URI `https://developers.google.com/oauthplayground`.
3. Request `https://www.googleapis.com/auth/gmail.send` with offline access and
   consent, then exchange the authorization code for a refresh token. Follow
   [Google's offline-access guide](https://developers.google.com/identity/protocols/oauth2/web-server#offline).
4. Enter the client ID, client secret and refresh token in QuixMail's API access
   step. They must belong to the same app and consenting mailbox. Set the sender
   to that mailbox or an authorized send-as alias.
5. Check OAuth token exchange, send a test, then select QuixMail in EmDash.

Google apps in Testing can issue refresh tokens that expire after seven days;
production app verification and Workspace admin approval may be required. QuixMail
cannot bypass Google's consent, verification, quota or account policies.

## Microsoft: delegated Graph consent

1. Register an application in Microsoft Entra ID with the intended supported account
   types and a **Web** redirect URI under your control. Create a client secret.
2. Grant delegated Microsoft Graph `Mail.Send`. Request `offline_access` during
   authorization. Use a tenant UUID for a single organization; `common`,
   `organizations` or `consumers` must match your app's supported account types.
3. Complete Microsoft's [authorization-code flow](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow)
   using your own trusted administrator tooling/callback. Exchange the code on the
   same tenant for a refresh token. Use PKCE as recommended by Microsoft. Do not
   paste a client secret or refresh token into an untrusted online generator.
4. Enter client ID, client secret, refresh token and tenant in QuixMail. The sender
   must be the consenting mailbox or have the necessary send-as permissions.
5. Check the token exchange and test sending. QuixMail uses delegated `/me/sendMail`,
   not application-wide access or the client-credentials flow.

There is no one-click hosted OAuth service or consent callback in this plugin.
Initial token provisioning uses the provider's flow; all ongoing plugin configuration
and encrypted storage are in EmDash. Tokens refresh at send time; rotated refresh
values are saved encrypted without overwriting concurrent administrator changes.
Revoked consent or expired secrets requires reauthorization. Clearing credentials
removes the stored refresh token and client secret; revoke consent at the provider too.

## SES signing and regional requirements

Grant `ses:SendEmail` for the verified identity and region; optionally grant
`ses:GetAccount` for the read-only access check. Prefer the narrowest IAM policy
supported by your account. Do not use root credentials. Configure production access
if needed: SES sandbox accounts normally restrict recipients to verified addresses.

QuixMail signs requests with Web Crypto SHA-256/HMAC SigV4 inside the sandbox.
It uses fixed regional hosts, includes optional session tokens in the signature,
and keeps signed requests out of logs. Temporary session credentials expire and
must be replaced by the administrator; there is no IAM role assumption service.
The region selector/manifest lists supported commercial endpoints. China, GovCloud,
custom endpoints and regions outside that list are excluded. A bad host clock can
cause signature errors. Both sender identity and sending quota are region-specific.

## Recipient outcomes and exclusions

Mandrill and Mailjet message-level errors are inspected even when HTTP is 200.
SMTP2GO/SparkPost accepted/rejected counts must cover every requested recipient.
Any partial or unrecognizable result is **Delivery outcome unknown** and never
triggers retry or backup. Inspect the provider dashboard before resending.
Resend and SparkPost receive unique per-attempt idempotency keys; this does not
provide cross-invocation deduplication without an EmDash message identifier.

**Zoho Mail is not offered.** Its documented
[send-email endpoint](https://www.zoho.com/mail/help/api/post-send-an-email.html)
has one `content` with either `html` or `plaintext` and no documented Reply-To field.
The attachment variant has the same limitation. No supported raw-MIME send endpoint
was verified. QuixMail will not silently drop the text alternative or Reply-To, or
use undocumented fields. A compatible official API and acceptance tests are required
before adding it. Generic “Other SMTP” uses sockets and is also excluded.

No new provider has been validated with a real account in this environment. Automated
fixtures and real sandbox serialization establish implementation behavior, not
provider account eligibility or actual inbox receipt.
