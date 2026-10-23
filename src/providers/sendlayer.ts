import type { Provider } from "../model.js";
import { json } from "./shared.js";
export const sendlayer: Provider = {
  id: "sendlayer",
  label: "SendLayer",
  description: "Transactional sending through a verified domain.",
  docs: "https://developers.sendlayer.com/api-reference/endpoint/email",
  request: (c, m) =>
    json(
      "https://console.sendlayer.com/api/v1/email",
      { Authorization: `Bearer ${c.key}` },
      {
        From: { name: c.senderName, email: c.senderEmail },
        To: [{ email: m.to }],
        ...(m.cc?.length ? { CC: m.cc.map((email) => ({ email })) } : {}),
        ...(m.replyTo || c.replyTo
          ? { ReplyTo: [{ email: m.replyTo || c.replyTo }] }
          : {}),
        Subject: m.subject,
        ContentType: m.html !== undefined ? "HTML" : "Text",
        PlainContent: m.text,
        ...(m.html !== undefined ? { HTMLContent: m.html } : {}),
      },
    ),
  accepted: (r, b) => r.status === 200 && typeof b.MessageID === "string",
  messageId: (_r, b) => b.MessageID,
  check: (c) => ({
    url: "https://console.sendlayer.com/api/v1/events?RetrieveCount=1",
    init: { headers: { Authorization: `Bearer ${c.key}` } },
  }),
};
