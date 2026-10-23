# Troubleshooting

| Symptom                                            | Action                                                                                                                                                                                                                  |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Not configured / incomplete                        | Select a provider, save a credential and verified sender. Backup requires its own complete configuration.                                                                                                               |
| Action could not complete while saving a secret    | Check the host's EMDASH_ENCRYPTION_KEY format/availability and database. Plugin inputs are masked; the manifest secret declaration is what enables encryption.                                                          |
| Test accepted but site mail uses another transport | Select QuixMail in Settings → Email, then use that page's test. Direct provider tests bypass transport selection deliberately.                                                                                          |
| Authentication rejected                            | Check API key/token, account status, permissions and provider region. Use a Server token for Postmark.                                                                                                                  |
| Invalid sender                                     | Verify the sending domain/address with the provider. Check Mailgun domain/region and sender restrictions.                                                                                                               |
| Rate limited                                       | Review provider quota/account limits. QuixMail may use a configured backup after this explicit rejection. It never loops retries.                                                                                       |
| Delivery outcome unknown                           | The request may have been accepted. Inspect provider activity before manually resending. Network errors, timeouts, unexpected redirects, conflicts and 5xx never trigger fallback.                                      |
| No HTTP request reached provider                   | Check manifest grants/hosts, site egress and DNS policy, runner health and account region. Node's host SSRF checks also need public DNS resolution. A generic network exception cannot safely establish non-submission. |
| Accepted but no inbox message                      | Inspect provider events, spam folder, recipient spelling, sender verification and account restrictions. QuixMail does not receive delivery webhooks in v0.1.0.                                                          |
| Please wait one minute                             | QuixMail tests/access checks are globally throttled per plugin, using atomic CAS. Wait; do not repeatedly resend an unknown attempt.                                                                                    |
| Unknown log left after host restart                | The write-ahead record survived an interrupted attempt. It does not establish whether the provider accepted it. Check provider activity.                                                                                |
| Old records remain                                 | Check host cron health; bounded cleanup handles 1,000/hour and one expired batch during sends. Use manual clear repeatedly.                                                                                             |

Do not paste raw provider responses, secrets or magic links into a public issue.
The host itself may log recipient addresses when its email pipeline reports an error;
apply the site's own log access and retention policy independently of QuixMail.

If a provider is accepted but metadata persistence fails, QuixMail returns success
and issues a generic host warning. This avoids duplicate sends. Logs are therefore
useful evidence, not a guaranteed accounting ledger under database failure.

OAuth: if token exchange fails, verify app/client/tenant alignment, offline consent,
refresh-token expiry/revocation and client-secret expiry. No email is submitted after
failed token exchange. Google Testing apps can have seven-day refresh-token expiry.
Microsoft requires delegated Mail.Send for the consenting mailbox. Reauthorize in
the provider's tooling, then update QuixMail's encrypted fields.

SES: use IAM API credentials rather than SMTP credentials. Verify the selected
region, sender identity, ses:SendEmail policy, sandbox recipient restrictions,
temporary session-token expiry and the host clock. A read-check denial may only
mean ses:GetAccount is not granted.

Partial recipient acceptance: QuixMail records an unknown outcome and stops. Consult
provider activity to identify accepted recipients; do not resend the full message
blindly. Provider limits and consent behavior are documented in PROVIDERS.md.
