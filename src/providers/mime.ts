import type { EmailMessage, ProviderConfig } from "../model.js";
export function base64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}
export const base64url = (value: string) =>
  base64(value).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
// RFC 2047 encoded words, split at Unicode codepoint boundaries and folded below 78 columns.
function header(value: string): string {
  const words: string[] = [];
  let chunk = "";
  for (const character of value) {
    if (new TextEncoder().encode(chunk + character).length > 42) {
      words.push(`=?UTF-8?B?${base64(chunk)}?=`);
      chunk = "";
    }
    chunk += character;
  }
  if (chunk) words.push(`=?UTF-8?B?${base64(chunk)}?=`);
  return words.join("\r\n ");
}
export function mime(c: ProviderConfig, m: EmailMessage, id: string): string {
  if (!/^[a-zA-Z0-9-]{1,80}$/.test(id))
    throw new Error("Invalid attempt identifier");
  const boundary = `quixmail-${id}`;
  const lines = [
    `From: ${c.senderName ? header(c.senderName) + " " : ""}<${c.senderEmail}>`,
    `To: ${m.to}`,
    ...(m.cc?.length ? [`Cc: ${m.cc.join(",\r\n ")}`] : []),
    ...(m.replyTo || c.replyTo ? [`Reply-To: ${m.replyTo || c.replyTo}`] : []),
    `Subject: ${header(m.subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${id}@${c.senderEmail.split("@")[1]}>`,
    "MIME-Version: 1.0",
  ];
  const part = (type: string, value: string) => [
    `Content-Type: ${type}; charset=UTF-8`,
    "Content-Transfer-Encoding: base64",
    "",
    base64(value.replace(/\r?\n/g, "\r\n"))
      .match(/.{1,76}/g)
      ?.join("\r\n") ?? "",
  ];
  if (m.html === undefined) lines.push(...part("text/plain", m.text));
  else
    lines.push(
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      ...part("text/plain", m.text),
      `--${boundary}`,
      ...part("text/html", m.html),
      `--${boundary}--`,
    );
  return lines.join("\r\n") + "\r\n";
}
