import type { ProviderId, ProviderConfig } from "../src/model.js";
import { config, context } from "./helpers.js";
export const message = {
  to: "to@example.com",
  cc: ["cc@example.com", "other@example.com"],
  replyTo: "reply@example.com",
  subject: "Hello",
  text: "Plain",
  html: "<p>HTML</p>",
};
export const providerConfig = (provider: ProviderId): ProviderConfig => ({
  ...config,
  provider,
  key: "fake-key",
  secret: "fake-secret",
  slot: "primary",
  clientId: "client-id",
  tenant: "common",
  sesRegion: "us-east-1",
  channel: "transactional",
});
export const endpoints: Record<ProviderId, string> = {
  resend: "https://api.resend.com/emails",
  brevo: "https://api.brevo.com/v3/smtp/email",
  sendgrid: "https://api.sendgrid.com/v3/mail/send",
  mailgun: "https://api.mailgun.net/v3/mg.example.com/messages",
  postmark: "https://api.postmarkapp.com/email",
  sendlayer: "https://console.sendlayer.com/api/v1/email",
  smtpcom: "https://api.smtp.com/v4/messages",
  elastic: "https://api.elasticemail.com/v4/emails/transactional",
  mailjet: "https://api.mailjet.com/v3.1/send",
  mailersend: "https://api.mailersend.com/v1/email",
  mandrill: "https://mandrillapp.com/api/1.4/messages/send",
  smtp2go: "https://api.smtp2go.com/v3/email/send",
  sparkpost: "https://api.sparkpost.com/api/v1/transmissions",
  gmail: "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
  microsoft: "https://graph.microsoft.com/v1.0/me/sendMail",
  ses: "https://email.us-east-1.amazonaws.com/v2/email/outbound-emails",
};
export function success(
  provider: ProviderId,
  recipients = [message.to, ...message.cc],
): { status: number; body: unknown } {
  const bodies: Record<ProviderId, unknown> = {
    resend: { id: "abc" },
    brevo: { messageId: "abc" },
    sendgrid: null,
    mailgun: { id: "abc" },
    postmark: { ErrorCode: 0, MessageID: "abc" },
    sendlayer: { MessageID: "abc" },
    smtpcom: { status: "success", data: { msg_id: "abc" } },
    elastic: { TransactionID: "transaction", MessageID: "abc" },
    mailjet: {
      Messages: [
        {
          Status: "success",
          To: [{ Email: recipients[0], MessageUUID: "abc" }],
          Cc: recipients
            .slice(1)
            .map((Email) => ({ Email, MessageUUID: "cc-id" })),
        },
      ],
    },
    mailersend: null,
    mandrill: recipients.map((email) => ({
      email,
      status: "sent",
      _id: "abc",
    })),
    smtp2go: {
      data: { succeeded: recipients.length, failed: 0, email_id: "abc" },
    },
    sparkpost: {
      results: {
        total_accepted_recipients: recipients.length,
        total_rejected_recipients: 0,
        id: "abc",
      },
    },
    gmail: { id: "abc" },
    microsoft: null,
    ses: { MessageId: "abc" },
  };
  return {
    status:
      provider === "brevo"
        ? 201
        : ["sendgrid", "mailersend", "microsoft"].includes(provider)
          ? 202
          : 200,
    body: bodies[provider],
  };
}
export function providerHarness(c: ProviderConfig) {
  const h = context();
  const delivery = h.fetch;
  h.settings.set(`primary_${c.provider}_key`, c.key);
  h.ctx.http!.fetch = async (url, init) =>
    String(url).includes("/token")
      ? new Response(
          JSON.stringify({
            access_token: "access-token",
            token_type: "Bearer",
          }),
        )
      : delivery(url, init);
  return h;
}
export function readablePayload(provider: ProviderId, body: string): string {
  let mime: string | undefined;
  if (provider === "gmail")
    mime = Buffer.from(JSON.parse(body).raw, "base64url").toString();
  if (provider === "microsoft") mime = Buffer.from(body, "base64").toString();
  if (provider === "sparkpost") mime = JSON.parse(body).content.email_rfc822;
  if (!mime) return body;
  return mime
    .replace(/=\?UTF-8\?B\?([^?]+)\?=/g, (_all, value) =>
      Buffer.from(value, "base64").toString(),
    )
    .replace(
      /Content-Transfer-Encoding: base64\r\n\r\n([a-zA-Z0-9+/=\r\n]+)/g,
      (_all, value) => Buffer.from(value, "base64").toString(),
    );
}
