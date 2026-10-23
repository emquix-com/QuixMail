import type { Provider } from "../model.js";
import { formatSender } from "../model.js";
export const resend: Provider = {
  id: "resend",
  label: "Resend",
  description: "A focused transactional email API with domain verification.",
  docs: "https://resend.com/docs/dashboard/domains/introduction",
  request: (c, m, id) => ({
    url: "https://api.resend.com/emails",
    init: {
      method: "POST",
      headers: {
        Authorization: `Bearer ${c.key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": id,
      },
      body: JSON.stringify({
        from: formatSender(c),
        to: [m.to],
        subject: m.subject,
        text: m.text,
        ...(m.html !== undefined ? { html: m.html } : {}),
        ...(m.cc?.length ? { cc: m.cc } : {}),
        ...(m.replyTo || c.replyTo ? { reply_to: m.replyTo || c.replyTo } : {}),
      }),
    },
  }),
  accepted: (r) => r.status === 200 || r.status === 201,
  messageId: (_r, b) => b.id,
  check: (c) => ({
    url: "https://api.resend.com/domains",
    init: { headers: { Authorization: `Bearer ${c.key}` } },
  }),
};
