import type { Provider } from "../model.js";
import { json, object, accepted, unknown } from "./shared.js";
import { mime } from "./mime.js";
const origin = (region: string) =>
  region === "eu"
    ? "https://api.eu.sparkpost.com"
    : "https://api.sparkpost.com";
export const sparkpost: Provider = {
  id: "sparkpost",
  label: "SparkPost",
  description: "US/EU transmissions with preserved MIME and visible CC.",
  docs: "https://developers.sparkpost.com/api/transmissions/",
  request: (c, m, id) =>
    json(
      `${origin(c.region)}/api/v1/transmissions`,
      { Authorization: c.key, "Idempotency-Key": id },
      {
        options: {
          transactional: true,
          open_tracking: false,
          click_tracking: false,
        },
        recipients: [m.to, ...(m.cc ?? [])].map((email) => ({
          address: { email, header_to: m.to },
        })),
        content: { email_rfc822: mime(c, m, id) },
      },
    ),
  accepted: () => false,
  messageId: () => undefined,
  interpret: (r, b, m) => {
    const results = object(object(b).results);
    return r.status === 200 &&
      results.total_rejected_recipients === 0 &&
      results.total_accepted_recipients === 1 + (m.cc?.length ?? 0) &&
      typeof results.id === "string"
      ? accepted(r.status, results.id)
      : unknown(r.status);
  },
  check: (c) => ({
    url: `${origin(c.region)}/api/v1/sending-domains`,
    init: { headers: { Authorization: c.key } },
  }),
};
