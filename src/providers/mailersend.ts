import type { Provider } from "../model.js";
import { json } from "./shared.js";
export const mailersend: Provider = {
  id: "mailersend",
  label: "MailerSend",
  description: "Scoped API tokens for transactional email.",
  docs: "https://developers.mailersend.com/api/v1/email.html",
  request: (c, m) =>
    json(
      "https://api.mailersend.com/v1/email",
      { Authorization: `Bearer ${c.key}` },
      {
        from: { email: c.senderEmail, name: c.senderName },
        to: [{ email: m.to }],
        ...(m.cc?.length ? { cc: m.cc.map((email) => ({ email })) } : {}),
        ...(m.replyTo || c.replyTo
          ? { reply_to: { email: m.replyTo || c.replyTo } }
          : {}),
        subject: m.subject,
        text: m.text,
        ...(m.html !== undefined ? { html: m.html } : {}),
        settings: {
          track_clicks: false,
          track_opens: false,
          track_content: false,
        },
      },
    ),
  accepted: (r) => r.status === 202,
  messageId: (r) => r.headers.get("x-message-id"),
  check: (c) => ({
    url: "https://api.mailersend.com/v1/domains?limit=1",
    init: { headers: { Authorization: `Bearer ${c.key}` } },
  }),
};
