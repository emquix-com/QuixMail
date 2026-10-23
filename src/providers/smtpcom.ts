import type { Provider } from "../model.js";
import { json, object } from "./shared.js";
export const smtpcom: Provider = {
  id: "smtpcom",
  label: "SMTP.com",
  description: "API delivery through your configured sender channel.",
  docs: "https://www.smtp.com/resources/api-documentation/",
  request: (c, m) =>
    json(
      "https://api.smtp.com/v4/messages",
      { Authorization: `Bearer ${c.key}` },
      {
        channel: c.channel,
        recipients: {
          to: [{ address: m.to }],
          ...(m.cc?.length ? { cc: m.cc.map((address) => ({ address })) } : {}),
        },
        originator: {
          from: { address: c.senderEmail, name: c.senderName },
          ...(m.replyTo || c.replyTo
            ? { reply_to: { address: m.replyTo || c.replyTo } }
            : {}),
        },
        subject: m.subject,
        body: {
          parts: [
            { type: "text/plain", charset: "UTF-8", content: m.text },
            ...(m.html !== undefined
              ? [{ type: "text/html", charset: "UTF-8", content: m.html }]
              : []),
          ],
        },
      },
    ),
  accepted: (r, b) =>
    r.status === 200 &&
    b.status === "success" &&
    typeof object(b.data).msg_id === "string",
  messageId: (_r, b) => object(b.data).msg_id,
  check: (c) => ({
    url: "https://api.smtp.com/v4/channels/",
    init: { headers: { Authorization: `Bearer ${c.key}` } },
  }),
};
