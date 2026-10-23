import type { Provider, ProviderConfig } from "../model.js";
import { formatSender } from "../model.js";
const origin = (c: ProviderConfig) =>
  c.region === "eu" ? "https://api.eu.mailgun.net" : "https://api.mailgun.net";
const auth = (c: ProviderConfig) => ({
  Authorization: `Basic ${btoa(`api:${c.key}`)}`,
});
export const mailgun: Provider = {
  id: "mailgun",
  label: "Mailgun",
  description: "Domain-scoped sending with US or EU API regions.",
  docs: "https://documentation.mailgun.com/docs/mailgun/user-manual/domains/domains",
  request: (c, m) => {
    const body = new FormData();
    body.set("from", formatSender(c));
    body.set("to", m.to);
    body.set("subject", m.subject);
    body.set("text", m.text);
    if (m.html !== undefined) body.set("html", m.html);
    for (const cc of m.cc ?? []) body.append("cc", cc);
    if (m.replyTo || c.replyTo) body.set("h:Reply-To", m.replyTo || c.replyTo);
    return {
      url: `${origin(c)}/v3/${encodeURIComponent(c.domain)}/messages`,
      init: {
        method: "POST",
        headers: auth(c),
        // Let the official HTTP bridge serialize FormData and its boundary.
        body,
      },
    };
  },
  accepted: (r) => r.status === 200,
  messageId: (_r, b) => b.id,
  check: (c) => ({
    url: `${origin(c)}/v3/domains/${encodeURIComponent(c.domain)}`,
    init: { headers: auth(c) },
  }),
};
