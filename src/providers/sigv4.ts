const bytes = (s: string) => new TextEncoder().encode(s);
export const hex = (data: ArrayBuffer) =>
  Array.from(new Uint8Array(data), (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
export const sha256 = async (s: string) =>
  hex(await crypto.subtle.digest("SHA-256", bytes(s)));
export async function hmac(
  key: Uint8Array<ArrayBuffer>,
  data: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const imported = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(
    await crypto.subtle.sign("HMAC", imported, bytes(data)),
  );
}
export async function signingKey(
  secret: string,
  date: string,
  region: string,
  service: string,
) {
  return hmac(
    await hmac(
      await hmac(await hmac(bytes(`AWS4${secret}`), date), region),
      service,
    ),
    "aws4_request",
  );
}
export async function signV4(input: {
  url: string;
  method: string;
  body: string;
  key: string;
  secret: string;
  region: string;
  service: string;
  sessionToken?: string;
  date?: Date;
  contentType?: string;
}): Promise<Record<string, string>> {
  const { url, method, body, key, secret, region, service, sessionToken } =
    input;
  const u = new URL(url);
  if (u.search) throw new Error("Query signing is not supported");
  const date = (input.date ?? new Date())
    .toISOString()
    .replace(/[:-]|\.\d{3}/g, "");
  const day = date.slice(0, 8);
  const headers: Record<string, string> = {
    "content-type": input.contentType ?? "application/json",
    host: u.host,
    "x-amz-date": date,
    ...(sessionToken ? { "x-amz-security-token": sessionToken } : {}),
  };
  const names = Object.keys(headers).sort();
  const canonicalHeaders = names
    .map((n) => `${n}:${headers[n]!.trim().replace(/\s+/g, " ")}\n`)
    .join("");
  const signed = names.join(";");
  const canonical = [
    method,
    u.pathname,
    "",
    canonicalHeaders,
    signed,
    await sha256(body),
  ].join("\n");
  const scope = `${day}/${region}/${service}/aws4_request`;
  const toSign = [
    "AWS4-HMAC-SHA256",
    date,
    scope,
    await sha256(canonical),
  ].join("\n");
  const signature = hex(
    (await hmac(await signingKey(secret, day, region, service), toSign)).buffer,
  );
  // Fetch sets Host from the fixed URL. Including a user-controlled Host is forbidden.
  delete headers.host;
  headers.Authorization = `AWS4-HMAC-SHA256 Credential=${key}/${scope}, SignedHeaders=${signed}, Signature=${signature}`;
  return headers;
}
