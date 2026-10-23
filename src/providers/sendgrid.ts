import type { Provider } from "../model.js";
export const sendgrid: Provider = {
  id: "sendgrid",
  label: "SendGrid",
  description: "Twilio SendGrid Mail Send API with a scoped API key.",
  docs: "https://www.twilio.com/docs/sendgrid/ui/sending-email/sender-verification",
  request: (c, m) => ({
    url: "https://api.sendgrid.com/v3/mail/send",
    init: {
      method: "POST",
      headers: {
        Authorization: `Bearer ${c.key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: {
          email: c.senderEmail,
          ...(c.senderName ? { name: c.senderName } : {}),
        },
        personalizations: [
          {
            to: [{ email: m.to }],
            ...(m.cc?.length ? { cc: m.cc.map((email) => ({ email })) } : {}),
          },
        ],
        subject: m.subject,
        content: [
          { type: "text/plain", value: m.text },
          ...(m.html !== undefined
            ? [{ type: "text/html", value: m.html }]
            : []),
        ],
        ...(m.replyTo || c.replyTo
          ? { reply_to: { email: m.replyTo || c.replyTo } }
          : {}),
      }),
    },
  }),
  accepted: (r) => r.status === 202,
  messageId: (r) => r.headers.get("x-message-id"),
  check: (c) => ({
    url: "https://api.sendgrid.com/v3/scopes",
    init: { headers: { Authorization: `Bearer ${c.key}` } },
  }),
};
