import type { Provider } from "../model.js";
import { formatSender } from "../model.js";
import { json, object, accepted, unknown } from "./shared.js";
export const smtp2go: Provider = {
  id: "smtp2go",
  label: "SMTP2GO",
  description: "HTTPS API with verified sender domains.",
  docs: "https://developers.smtp2go.com/reference/send-standard-email",
  request: (c, m) =>
    json(
      "https://api.smtp2go.com/v3/email/send",
      { "X-Smtp2go-Api-Key": c.key },
      {
        sender: formatSender(c),
        to: [m.to],
        ...(m.cc?.length ? { cc: m.cc } : {}),
        subject: m.subject,
        text_body: m.text,
        ...(m.html !== undefined ? { html_body: m.html } : {}),
        ...(m.replyTo || c.replyTo
          ? {
              custom_headers: [
                { header: "Reply-To", value: m.replyTo || c.replyTo },
              ],
            }
          : {}),
      },
    ),
  accepted: () => false,
  messageId: () => undefined,
  interpret: (r, b, m) => {
    const data = object(object(b).data);
    return r.status === 200 &&
      data.failed === 0 &&
      data.succeeded === 1 + (m.cc?.length ?? 0) &&
      typeof data.email_id === "string"
      ? accepted(r.status, data.email_id)
      : unknown(r.status);
  },
  check: (c) =>
    json(
      "https://api.smtp2go.com/v3/api_keys/permissions",
      { "X-Smtp2go-Api-Key": c.key },
      {},
    ),
};
