import type { Provider } from "../model.js";
import { formatSender } from "../model.js";
import { json } from "./shared.js";
export const elastic: Provider = {
  id: "elastic",
  label: "Elastic Email",
  description: "Transactional Email API v4 with visible CC.",
  docs: "https://elasticemail.com/developers/api-documentation/rest-api",
  request: (c, m) =>
    json(
      "https://api.elasticemail.com/v4/emails/transactional",
      { "X-ElasticEmail-ApiKey": c.key },
      {
        Recipients: { To: [m.to], ...(m.cc?.length ? { CC: m.cc } : {}) },
        Content: {
          From: formatSender(c),
          ...(m.replyTo || c.replyTo
            ? { ReplyTo: m.replyTo || c.replyTo }
            : {}),
          Subject: m.subject,
          Body: [
            { ContentType: "PlainText", Content: m.text, Charset: "UTF-8" },
            ...(m.html !== undefined
              ? [{ ContentType: "HTML", Content: m.html, Charset: "UTF-8" }]
              : []),
          ],
        },
        Options: { TrackOpens: false, TrackClicks: false },
      },
    ),
  accepted: (r, b) => r.status === 200 && typeof b.TransactionID === "string",
  messageId: (_r, b) => b.MessageID ?? b.TransactionID,
  check: (c) => ({
    url: "https://api.elasticemail.com/v4/domains",
    init: { headers: { "X-ElasticEmail-ApiKey": c.key } },
  }),
};
