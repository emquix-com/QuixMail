import type { Provider } from "../model.js";
import { formatSender } from "../model.js";
export const postmark: Provider = {
  id: "postmark",
  label: "Postmark",
  description: "Transactional messages using a Postmark server token.",
  docs: "https://postmarkapp.com/support/article/1000-how-do-i-add-and-verify-a-domain",
  request: (c, m) => ({
    url: "https://api.postmarkapp.com/email",
    init: {
      method: "POST",
      headers: {
        "X-Postmark-Server-Token": c.key,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        From: formatSender(c),
        To: m.to,
        Subject: m.subject,
        TextBody: m.text,
        ...(m.html !== undefined ? { HtmlBody: m.html } : {}),
        ...(m.cc?.length ? { Cc: m.cc.join(",") } : {}),
        ...(m.replyTo || c.replyTo ? { ReplyTo: m.replyTo || c.replyTo } : {}),
        MessageStream: "outbound",
      }),
    },
  }),
  accepted: (r, b) => r.status === 200 && b.ErrorCode === 0,
  messageId: (_r, b) => b.MessageID,
  check: (c) => ({
    url: "https://api.postmarkapp.com/server",
    init: {
      headers: { "X-Postmark-Server-Token": c.key, Accept: "application/json" },
    },
  }),
};
