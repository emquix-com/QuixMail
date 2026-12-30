# QuixMail

**Reliable Email Delivery for EmDash** · EmQuix · MIT · v1.0.0

A free, genuinely sandboxed email transport for EmDash. Configure it entirely with
native Block Kit admin pages. No QuixMail account, companion server, native package,
SMTP sockets or licensing service is required. Provider accounts and their sending
charges still apply.

![QuixMail](https://raw.githubusercontent.com/emquix-com/QuixMail/main/media/banner.webp)

[Source](https://github.com/emquix-com/QuixMail) · [Report a vulnerability privately](https://github.com/emquix-com/QuixMail/security/advisories/new)

**Publisher** — @emquix.com/quixmail

Provider responses were simulated in local tests. Live sending and inbox receipt have not been verified. Confirm your setup with a controlled mailbox before routing authentication emails through QuixMail.

## What it does

- Sixteen HTTPS integrations: Resend, Brevo, SendGrid, Mailgun, Postmark, SendLayer,
  SMTP.com, Elastic Email, Mailjet, MailerSend, Mandrill, SMTP2GO, SparkPost,
  Gmail/Google Workspace, Microsoft 365/Outlook and Amazon SES.
- Standard EmDash email pipeline, including authentication, recovery, invitations
  and plugin/contact-form messages routed through that pipeline.
- Sender name/address, default Reply-To, text, HTML and visible CC recipients.
- Five-step setup; independent primary/backup credentials and direct test messages.
- Conservative backup delivery after explicit rejection; **no retry or failover
  after ambiguous timeouts, network errors or server failures**.
- Encrypted API credentials using EmDash secret settings.
- Activity charts for 24 hours, 7 days and 30 days, limited by retention.
- Filter by provider, time, status and recipient domain. Open Details for troubleshooting steps.
- Private, indexed, paginated attempt metadata; seven-day default retention.
- Basic SPF, DKIM and DMARC observations over HTTPS DNS, with honest limitations.

“Accepted” means the provider accepted the API request for processing. It does not
mean delivered to an inbox. QuixMail does not fabricate delivery or health metrics.

## Requirements and setup

Verified API target: **EmDash 1.3.1**, with a configured genuine sandbox runner,
persistent database and `EMDASH_ENCRYPTION_KEY`. Node runtime tests use
`@emdash-cms/sandbox-workerd` 0.9.5. Local Cloudflare sandbox tests use the official
`@emdash-cms/plugin-test` 0.2.10 harness. Other EmDash versions are not yet certified.

To configure QuixMail from the EmDash registry:

1. Install QuixMail from the official EmDash registry and review its permissions.
2. Open QuixMail → Setup & providers; choose a provider and enter its API credential.
3. Configure a verified sender, then send a direct provider test.
4. Open **Settings → Email**, select **QuixMail**, and send EmDash's standard test.
5. Check your mailbox and provider activity before enabling authentication emails.

The sandbox API cannot read or change EmDash's active transport selection. The
wizard explains the selection step; it never claims activation from a saved setting.

[Installation](docs/INSTALLATION.md) · [Configuration](docs/CONFIGURATION.md) ·
[Provider guides](docs/PROVIDERS.md) · [Troubleshooting](docs/TROUBLESHOOTING.md) ·
[Privacy and security](docs/SECURITY-PRIVACY.md) · [Technical assessment](docs/TECHNICAL-ASSESSMENT.md)

## Development

```sh
npm ci
npm run check
npm run test:node
npm run test:sandbox
npm run release:check
```

The last command reports outstanding release evidence, including deferred live testing. Unit/network fixtures are not substitutes for a real email account.

`npm run bundle` uses the official pinned `emdash-plugin` CLI and creates
`dist/quixmail-1.0.0.tar.gz`.
There are no runtime npm dependencies in the bundled plugin. EmDash, its UI renderer
and all build/test packages are development dependencies only.

Gmail and Microsoft use your own OAuth app and administrator-provisioned refresh
token. SES uses AWS API credentials and Web Crypto signing, not SMTP credentials.
See [provider setup](docs/PROVIDERS.md). Zoho Mail is excluded because its documented
send API does not expose the complete EmDash message contract.

The current contract has no BCC, attachments, arbitrary headers or stable message
identifier; QuixMail does not claim those features. Zoho Mail, delivery webhooks,
durable queues and analytics are deferred. See [roadmap](docs/ROADMAP.md).

Screenshots are official Block Kit renderer previews captured from real sandbox
responses with deterministic test data. They are not evidence of live delivery.
The `dev/` renderer harness is excluded from the registry bundle.

## License

The full notice is included here because the official registry bundle contains this
README, while the source repository also supplies LICENSE.

MIT License

Copyright (c) 2026 Webtaculos

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
