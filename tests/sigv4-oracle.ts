import { createHmac, createHash } from "node:crypto";
export function referenceSignature(
  url: string,
  method: string,
  body: string,
  headers: Record<string, string>,
  secret: string,
): string {
  const h = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]),
  );
  const auth = h.authorization!;
  const scope = auth.match(/Credential=[^/]+\/([^,]+)/)![1]!;
  const names = auth.match(/SignedHeaders=([^,]+)/)![1]!.split(";");
  h.host = new URL(url).host;
  const hash = (x: string) => createHash("sha256").update(x).digest("hex");
  const canonical = [
    method,
    new URL(url).pathname,
    "",
    names.map((n) => `${n}:${h[n]}\n`).join(""),
    names.join(";"),
    hash(body),
  ].join("\n");
  let key: Buffer = Buffer.from("AWS4" + secret);
  for (const part of scope.split("/"))
    key = createHmac("sha256", key).update(part).digest();
  return createHmac("sha256", key)
    .update(
      ["AWS4-HMAC-SHA256", h["x-amz-date"], scope, hash(canonical)].join("\n"),
    )
    .digest("hex");
}
