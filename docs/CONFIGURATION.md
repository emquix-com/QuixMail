# Configuration

1. **Choose provider.** The primary handles standard EmDash messages. Configure an
   optional backup separately; it may use another account and sender.
2. **API access.** Enter the credential from the provider guide. Mailgun also needs
   its exact sending domain and US/EU region. Endpoints cannot be customized.
   Blank secret fields preserve credentials. “Clear saved credential” deliberately
   deletes only the selected slot/provider credential. Switching provider preserves
   each provider's own key, never reuses another provider's credential.
3. **Sender.** Use a plain address on your verified domain; enter a sender name and
   optional default Reply-To. Message-specific Reply-To takes precedence. CC and
   both text/HTML bodies are preserved; unsupported inputs fail before sending.
4. **Test.** Send a real, clearly labeled test directly through the chosen slot.
   Direct tests do not fail over. Tests and API-access checks share one request per
   minute across administrators using plugin-scoped CAS. DNS checks have a separate
   one-minute limit. Failed test submissions consume the throttle slot too.
5. **Activate.** Choose QuixMail in Settings → Email and test there. Host selection
   is not exposed by the sandbox API. “Last pipeline invocation” is historical,
   never a claim about the current selection.

Provider API read checks do not prove send permission or sender verification.
Send-only keys may legitimately fail a read check. Never broaden key permissions
merely to make a read check green; use a direct test.

Logs retain timestamp, recipient domain/count, source ID, provider/slot, result,
error category, HTTP code, provider ID and fallback/final outcome. Bodies, subjects,
full recipient addresses and secrets are excluded. Retention defaults to 7 days,
can be 0–30, and 0 disables new logs. Cleanup runs hourly if host cron is operating
and during sends. Manual clear deletes up to 1,000 records per action; repeat until
empty. Large backlogs expire over successive bounded cleanup runs. This is not an
exact deletion-time SLA. The 5,000-record cap is soft under concurrent sends.

QuixMail intentionally rejects oversized messages (250,000 text characters,
500,000 HTML characters, 998 subject characters, at most 49 CC addresses) and
invalid addresses/control characters. Internationalized local parts and display-name
recipient syntax are not accepted in v1.0.0; use plain ASCII addresses. Unicode
sender display names are supported and serialized as JSON/form data.

## Additional credential types

Mailjet requires an API key and secret. SMTP.com requires the sender channel name.
SparkPost has a US/EU selector. SES requires an AWS access key ID, secret key, region
and optionally a session token. Gmail/Microsoft require your own OAuth application's
client ID/secret and refresh token; Microsoft also requires a tenant. Blank secret
inputs preserve saved values; Clear saved credential removes the selected provider's
entire credential set. Credentials for a different provider remain available when
switching back. The full consent and IAM setup instructions are in PROVIDERS.md.

## Activity and troubleshooting

The dashboard counts individual attempts, including tests and automatic backups. Its acceptance percentage divides accepted attempts by all retained attempts in the selected window, including unknown outcomes. Logging must be enabled. Time windows are rolling and limited by retention and the record cap.

In Logs, combine time, provider, exact recipient domain and outcome filters. Open Details to compare the attempt with the final result and match primary and backup records by group ID. Review provider activity before resending an uncertain attempt. Diagnostics starts with your primary sender domain and only queries DNS when you submit the form.
