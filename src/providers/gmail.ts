import type { Provider } from "../model.js";
import { json } from "./shared.js";
import { mime, base64url } from "./mime.js";
export const gmail: Provider = {
  id: "gmail",
  label: "Gmail / Google Workspace",
  description:
    "Your own OAuth app and gmail.send consent; no QuixMail account.",
  docs: "https://developers.google.com/workspace/gmail/api/guides/sending",
  request: (c, m, id) =>
    json(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
      { Authorization: `Bearer ${c.key}` },
      { raw: base64url(mime(c, m, id)) },
    ),
  accepted: (r, b) => r.status === 200 && typeof b.id === "string",
  messageId: (_r, b) => b.id,
};
