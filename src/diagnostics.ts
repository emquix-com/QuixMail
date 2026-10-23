import type { Context } from "./model.js";
import { domainName, InputError } from "./model.js";
import { request } from "./http.js";
export function inspectRecords(
  kind: "SPF" | "DMARC" | "DKIM",
  records: string[],
): string {
  const prefix =
    kind === "SPF" ? "v=spf1" : kind === "DMARC" ? "v=DMARC1" : "v=DKIM1";
  const matches = records.filter((x) =>
    kind === "DKIM" ? /^v=DKIM1\b|(?:^|;)\s*p=/.test(x) : x.startsWith(prefix),
  );
  if (!matches.length) return "Record not found in this DNS response.";
  if (matches.length > 1)
    return "Record malformed: multiple policy/key records found.";
  const s = matches[0]!;
  if (kind === "SPF" && !/^v=spf1\s+\S+/.test(s))
    return "Record malformed: SPF has no mechanisms.";
  if (
    kind === "DMARC" &&
    !/;\s*p=(none|quarantine|reject)(?:\s*;|\s*$)/.test(s)
  )
    return "Record malformed: missing or invalid DMARC policy.";
  if (kind === "DKIM" && !/(?:^|;)\s*p=[A-Za-z0-9+/=]+(?:\s*;|\s*$)/.test(s))
    return "Record malformed or revoked: DKIM has no usable public key.";
  return "Record present but not necessarily correct. Provider configuration and alignment are not verified.";
}
async function txt(ctx: Context, name: string): Promise<string[] | null> {
  const response = await request(
    ctx,
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=TXT`,
    { headers: { Accept: "application/dns-json" } },
  );
  if (!response.ok) return null;
  const data = (await response.json()) as {
    Status?: number;
    Answer?: Array<{ type: number; data: string }>;
  };
  if (data.Status !== 0 && data.Status !== 3) return null;
  return (data.Answer ?? [])
    .filter((x) => x.type === 16 && typeof x.data === "string")
    .map((x) => x.data.replace(/^"|"$/g, "").replace(/"\s+"/g, ""));
}
export async function diagnose(
  ctx: Context,
  domain: string,
  selector: string,
): Promise<Array<{ check: string; result: string }>> {
  domain = domainName(domain);
  if (
    selector &&
    !/^[A-Za-z0-9_-]{1,63}(?:\.[A-Za-z0-9_-]{1,63})*$/.test(selector)
  )
    throw new InputError(
      "DKIM selector is invalid. Copy the exact selector from your provider.",
    );
  const checks: Array<["SPF" | "DMARC" | "DKIM", string]> = [
    ["SPF", domain],
    ["DMARC", `_dmarc.${domain}`],
    ...(selector
      ? [["DKIM", `${selector}._domainkey.${domain}`] as ["DKIM", string]]
      : []),
  ];
  return Promise.all(
    checks.map(async ([check, name]) => {
      try {
        const records = await txt(ctx, name);
        return {
          check,
          result: records
            ? inspectRecords(check, records)
            : "DNS lookup unavailable; try later.",
        };
      } catch {
        return { check, result: "DNS lookup unavailable; try later." };
      }
    }),
  );
}
