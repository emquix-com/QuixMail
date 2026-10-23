import type { Provider, ProviderConfig } from "../model.js";
import { formatSender } from "../model.js";
import { signV4 } from "./sigv4.js";
async function signed(
  c: ProviderConfig,
  path: string,
  method: string,
  payload?: unknown,
) {
  const url = `https://email.${c.sesRegion}.amazonaws.com${path}`;
  const body = payload ? JSON.stringify(payload) : "";
  return {
    url,
    init: {
      method,
      headers: await signV4({
        url,
        method,
        body,
        key: c.key,
        secret: c.secret!,
        region: c.sesRegion!,
        service: "ses",
        sessionToken: c.sessionToken,
      }),
      ...(payload ? { body } : {}),
    },
  };
}
export const ses: Provider = {
  id: "ses",
  label: "Amazon SES",
  description:
    "SES v2 HTTPS API with Web Crypto SigV4; region-scoped IAM credentials.",
  docs: "https://docs.aws.amazon.com/ses/latest/APIReference-V2/API_SendEmail.html",
  request: (c, m) =>
    signed(c, "/v2/email/outbound-emails", "POST", {
      FromEmailAddress: formatSender(c),
      Destination: {
        ToAddresses: [m.to],
        ...(m.cc?.length ? { CcAddresses: m.cc } : {}),
      },
      ...(m.replyTo || c.replyTo
        ? { ReplyToAddresses: [m.replyTo || c.replyTo] }
        : {}),
      Content: {
        Simple: {
          Subject: { Data: m.subject, Charset: "UTF-8" },
          Body: {
            Text: { Data: m.text, Charset: "UTF-8" },
            ...(m.html !== undefined
              ? { Html: { Data: m.html, Charset: "UTF-8" } }
              : {}),
          },
        },
      },
    }),
  accepted: (r, b) => r.status === 200 && typeof b.MessageId === "string",
  messageId: (_r, b) => b.MessageId,
  check: (c) => signed(c, "/v2/email/account", "GET"),
};
