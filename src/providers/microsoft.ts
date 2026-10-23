import type { Provider } from "../model.js";
import { mime, base64 } from "./mime.js";
export const microsoft: Provider = {
  id: "microsoft",
  label: "Microsoft 365 / Outlook",
  description: "Delegated Graph Mail.Send using your own OAuth application.",
  docs: "https://learn.microsoft.com/en-us/graph/api/user-sendmail",
  request: (c, m, id) => ({
    url: "https://graph.microsoft.com/v1.0/me/sendMail",
    init: {
      method: "POST",
      headers: {
        Authorization: `Bearer ${c.key}`,
        "Content-Type": "text/plain",
      },
      body: base64(mime(c, m, id)),
    },
  }),
  accepted: (r) => r.status === 202,
  messageId: () => undefined,
};
