import type { Provider } from "../model.js";
export const brevo: Provider = {
  id: "brevo",
  label: "Brevo",
  description: "Transactional email using a Brevo API v3 key.",
  docs: "https://help.brevo.com/hc/en-us/articles/115000165464",
  request: (c, m) => ({
    url: "https://api.brevo.com/v3/smtp/email",
    init: {
      method: "POST",
      headers: { "api-key": c.key, "Content-Type": "application/json" },
      body: JSON.stringify({
        sender: {
          email: c.senderEmail,
          ...(c.senderName ? { name: c.senderName } : {}),
        },
        to: [{ email: m.to }],
        subject: m.subject,
        textContent: m.text,
        ...(m.html !== undefined ? { htmlContent: m.html } : {}),
        ...(m.cc?.length ? { cc: m.cc.map((email) => ({ email })) } : {}),
        ...(m.replyTo || c.replyTo
          ? { replyTo: { email: m.replyTo || c.replyTo } }
          : {}),
      }),
    },
  }),
  accepted: (r) => r.status === 201,
  messageId: (_r, b) => b.messageId,
  check: (c) => ({
    url: "https://api.brevo.com/v3/account",
    init: { headers: { "api-key": c.key } },
  }),
};
