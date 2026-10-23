import type { Provider } from "../model.js";
import { json, object, accepted, unknown, rejection } from "./shared.js";
export const mandrill: Provider = {
  id: "mandrill",
  label: "Mandrill",
  description: "Mailchimp Transactional API; a paid account is required.",
  docs: "https://mailchimp.com/developer/transactional/api/messages/send",
  request: (c, m) =>
    json(
      "https://mandrillapp.com/api/1.4/messages/send",
      {},
      {
        key: c.key,
        async: false,
        message: {
          from_email: c.senderEmail,
          from_name: c.senderName,
          to: [
            { email: m.to, type: "to" },
            ...(m.cc ?? []).map((email) => ({ email, type: "cc" })),
          ],
          subject: m.subject,
          text: m.text,
          ...(m.html !== undefined ? { html: m.html } : {}),
          ...(m.replyTo || c.replyTo
            ? { headers: { "Reply-To": m.replyTo || c.replyTo } }
            : {}),
          preserve_recipients: true,
          track_opens: false,
          track_clicks: false,
          view_content_link: false,
          auto_text: false,
          auto_html: false,
        },
      },
    ),
  accepted: () => false,
  messageId: () => undefined,
  interpret: (r, b, m) => {
    if (
      r.status !== 200 ||
      !Array.isArray(b) ||
      b.length !== 1 + (m.cc?.length ?? 0)
    )
      return unknown(r.status);
    const rows = b.map(object);
    const expected = [m.to, ...(m.cc ?? [])];
    if (!expected.every((email) => rows.some((row) => row.email === email)))
      return unknown(r.status);
    if (
      rows.every((x) =>
        ["sent", "queued", "scheduled"].includes(String(x.status)),
      )
    )
      return accepted(r.status, rows[0]?._id);
    if (rows.every((x) => ["rejected", "invalid"].includes(String(x.status))))
      return rejection(
        r.status,
        rows.some((x) => x.reject_reason === "unsigned"),
      );
    return unknown(r.status);
  },
  check: (c) =>
    json("https://mandrillapp.com/api/1.4/users/ping", {}, { key: c.key }),
};
