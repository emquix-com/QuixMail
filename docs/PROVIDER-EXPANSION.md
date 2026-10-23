# Provider expansion verification — 2026-10-23

Scope: the remaining providers in WP Mail SMTP's official WordPress listing,
implemented independently from provider API documentation. No competitor code,
SDK, OAuth service, SMTP transport or licensing dependency is included.

The original five-provider checkpoint was pushed to the private repository
alexandru-b/QuixMail at 3a7dae01438deab5c8364b11e2ab3f63ffca23ab before expansion.
The candidate remains version 0.1.0 (unreleased); no registry publication is implied.

## Verified API contracts

| Provider      | Primary reference and verification                                                                                                                                                                                                                                                                                                                                                  |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SendLayer     | [OpenAPI email endpoint](https://developers.sendlayer.com/api-reference/endpoint/email): Bearer authentication; `PlainContent` plus `HTMLContent`, CC/ReplyTo arrays, MessageID response.                                                                                                                                                                                           |
| SMTP.com      | [Official v4 OpenAPI specification](https://www.smtp.com/wp-content/uploads/2020/11/smtp-smtp-public_api_overview-4.0.0-resolved-2.json): sender channel, originator/reply_to, recipient lists, MIME body parts; JSend success and data.msg_id.                                                                                                                                     |
| Elastic Email | [REST v4](https://elasticemail.com/developers/api-documentation/rest-api): transactional recipients To/CC, Content.Body PlainText/HTML, X-ElasticEmail-ApiKey, TransactionID/MessageID.                                                                                                                                                                                             |
| Mailjet       | [Send API v3.1](https://dev.mailjet.com/email/guides/send-api-v31/): Basic key/secret, one message with TextPart/HTMLPart/ReplyTo/Cc, per-message Status and recipient results.                                                                                                                                                                                                     |
| MailerSend    | [Email API](https://developers.mailersend.com/api/v1/email.html): Bearer key, text/html/cc/reply_to, HTTP 202 and x-message-id.                                                                                                                                                                                                                                                     |
| Mandrill      | [Current API 1.4 send contract](https://mailchimp.com/developer/transactional/api/messages/send.md): key in JSON, typed To/CC recipients and Reply-To header, array of per-recipient statuses; content logging/tracking explicitly disabled.                                                                                                                                        |
| SMTP2GO       | [Send endpoint](https://developers.smtp2go.com/reference/send-standard-email) and [guide](https://developers.smtp2go.com/docs/send-an-email): X-Smtp2go-Api-Key, text_body/html_body/cc/custom_headers, succeeded/failed counts. [Key permissions](https://developers.smtp2go.com/reference/view-api-key-permissions) is the non-sending access check.                              |
| SparkPost     | [Transmissions](https://developers.sparkpost.com/api/transmissions/) and [recipient structure](https://developers.sparkpost.com/api/recipient-lists/): raw RFC822 content, separate envelope recipients, US/EU hosts, accepted/rejected counts and per-attempt idempotency.                                                                                                         |
| Gmail         | [Send API](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send): base64url MIME; OAuth Bearer with gmail.send. [Offline access](https://developers.google.com/identity/protocols/oauth2/web-server#offline) supplies refresh tokens.                                                                                                            |
| Microsoft     | [Graph sendMail](https://learn.microsoft.com/en-us/graph/api/user-sendmail): base64 MIME with text/plain, delegated Mail.Send, HTTP 202 without a message ID. [OAuth flow](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow) defines offline_access and refresh-token rotation.                                                                   |
| SES           | [SES v2 SendEmail](https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_SendEmail.html), [SigV4](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_sigv-create-signed-request.html), [regional endpoints](https://docs.aws.amazon.com/general/latest/gr/ses.html): Web Crypto SHA-256/HMAC, IAM credentials, optional signed session token, To/Cc/ReplyTo/Text/Html. |

The SIGv4 suite includes a frozen key-derivation vector calculated independently
with Python HMAC (AWS example inputs: date 20120215, us-east-1, iam, example secret;
expected key f4780e2d9f65fa895f9c67b32ce1baf0b0d8a43505a000a1a9e090d414db404d).
An independent Node crypto oracle verifies complete SES signatures, including the
actual headers and serialized body emitted by the Cloudflare sandbox. Node workerd
also exercises SES through the selected core email pipeline. This is not a live AWS
account acceptance test.

## Deliberate exclusions and limits

Zoho Mail's [documented send API](https://www.zoho.com/mail/help/api/post-send-an-email.html)
and attachment variant expose one body with a selected html/plaintext format and no
documented Reply-To field. The official API index did not establish a compatible
MIME-send endpoint. It is excluded pending a verified complete contract; HTTPS alone
is insufficient. Generic Other SMTP requires sockets and is excluded.

Gmail/Microsoft initial consent is administrator-provisioned, using an app owned by
the site operator. QuixMail refreshes and securely persists rotated credentials but
has no one-click hosted callback. Microsoft uses delegated accounts, not app-only
Graph access. SES supports only explicit commercial regions listed in the manifest;
there are no wildcard hosts, arbitrary endpoints or automatic role assumption.

Provider responses remain deterministic fixtures in automated tests. No real
provider credentials were available. All providers require a live-account acceptance
and mailbox check before they can be certified against that account's policies.

Elastic Email's official generated SDK enum and authentication definitions were also
checked: [BodyContentType.js](https://github.com/ElasticEmail/elasticemail-js/blob/master/src/model/BodyContentType.js)
(blob 03baa12fa9f4b65adea8411720ea4b14ac308cf4) confirms PlainText; ApiClient.js
confirms X-ElasticEmail-ApiKey. No SDK implementation was copied or bundled.
