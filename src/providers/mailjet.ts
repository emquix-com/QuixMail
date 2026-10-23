import type { Provider } from "../model.js";
import { json, object, accepted, unknown, rejection } from "./shared.js";
const auth = (key: string, secret: string | undefined) => ({
  Authorization: `Basic ${btoa(`${key}:${secret ?? ""}`)}`,
});
export const mailjet: Provider = {
  id: "mailjet",
  label: "Mailjet",
  description: "Send API v3.1 with an API key and secret.",
  docs: "https://dev.mailjet.com/email/guides/send-api-v31/",
  request: (c, m) =>
    json("https://api.mailjet.com/v3.1/send", auth(c.key, c.secret), {
      Messages: [
        {
          From: { Email: c.senderEmail, Name: c.senderName },
          To: [{ Email: m.to }],
          ...(m.cc?.length ? { Cc: m.cc.map((Email) => ({ Email })) } : {}),
          ...(m.replyTo || c.replyTo
            ? { ReplyTo: { Email: m.replyTo || c.replyTo } }
            : {}),
          Subject: m.subject,
          TextPart: m.text,
          ...(m.html !== undefined ? { HTMLPart: m.html } : {}),
          TrackOpens: "disabled",
          TrackClicks: "disabled",
        },
      ],
    }),
  accepted: () => false,
  messageId: () => undefined,
  interpret: (r, b, message) => {
    const messages = object(b).Messages;
    if (r.status !== 200 || !Array.isArray(messages) || messages.length !== 1)
      return unknown(r.status);
    const m = object(messages[0]);
    if (m.Status === "error")
      return rejection(
        r.status,
        /sender|from.*verif/i.test(JSON.stringify(m.Errors)),
      );
    if (m.Status !== "success") return unknown(r.status);
    const to = Array.isArray(m.To) ? m.To.map(object) : [];
    const cc = Array.isArray(m.Cc) ? m.Cc.map(object) : [];
    if (
      to.length !== 1 ||
      to[0]?.Email !== message.to ||
      cc.length !== (message.cc?.length ?? 0) ||
      (!message.cc?.every((email) => cc.some((row) => row.Email === email)) &&
        cc.length > 0)
    )
      return unknown(r.status);
    return typeof to[0]?.MessageUUID === "string"
      ? accepted(r.status, to[0].MessageUUID)
      : unknown(r.status);
  },
  check: (c) => ({
    url: "https://api.mailjet.com/v3/REST/sender?Limit=1",
    init: { headers: auth(c.key, c.secret) },
  }),
};
