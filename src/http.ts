import { authorize, OAuthError } from "./oauth.js";
import { sesRegions, validateProviderOptions } from "./model.js";
import type { Attempt, Context, ProviderConfig, Category } from "./model.js";
import type { EmailMessage } from "./model.js";
import { providers } from "./providers/index.js";
export const allowedHosts = [
  "api.resend.com",
  "api.brevo.com",
  "api.sendgrid.com",
  "api.mailgun.net",
  "api.eu.mailgun.net",
  "api.postmarkapp.com",
  "cloudflare-dns.com",
  "console.sendlayer.com",
  "api.smtp.com",
  "api.elasticemail.com",
  "api.mailjet.com",
  "api.mailersend.com",
  "mandrillapp.com",
  "api.smtp2go.com",
  "api.sparkpost.com",
  "api.eu.sparkpost.com",
  "gmail.googleapis.com",
  "oauth2.googleapis.com",
  "graph.microsoft.com",
  "login.microsoftonline.com",
  ...sesRegions.map((region) => `email.${region}.amazonaws.com`),
];
export async function deadline<T>(
  work: Promise<T>,
  milliseconds = 8000,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("deadline")), milliseconds);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
export async function request(
  ctx: Context,
  url: string,
  init: RequestInit,
  milliseconds = 8000,
): Promise<Response> {
  const u = new URL(url);
  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    !allowedHosts.includes(u.hostname)
  )
    throw new Error("Blocked endpoint");
  if (!ctx.http) throw new Error("Network capability unavailable");
  return deadline(
    ctx.http.fetch(url, { ...init, redirect: "manual" }),
    milliseconds,
  );
}
export function classify(
  status: number,
  body: Record<string, unknown>,
  provider: string,
): Attempt {
  let category: Category = "unknown";
  // Do not infer non-submission from a fetch exception, a proxy 5xx, a timeout,
  // or conflict. Provider text is inspected only; it is never returned or logged.
  const code = body.code ?? body.name ?? body.ErrorCode;
  const detail = JSON.stringify(body).slice(0, 65536).toLowerCase();
  if (status === 401) category = "authentication";
  else if (status === 429) category = "rate_limited";
  else if (status === 403)
    category = /ratelimitexceeded|userratelimitexceeded|throttl/.test(detail)
      ? "rate_limited"
      : /sender|domain|verified|sendasdenied/.test(detail)
        ? "invalid_sender"
        : "authentication";
  else if (status === 400 || status === 422) {
    category = "rejected";
    if (
      /sender|(?:domain|from|email address).*verif/.test(detail) ||
      (provider === "postmark" && (code === 400 || code === 401))
    )
      category = "invalid_sender";
    if (
      code === "unauthorized" ||
      code === "invalid_api_key" ||
      (provider === "smtp2go" &&
        JSON.stringify(body).includes(
          "E_ApiResponseCodes.ENDPOINT_PERMISSION_DENIED",
        ))
    )
      category = "authentication";
  }
  return {
    status:
      category === "unknown"
        ? "Delivery outcome unknown"
        : category === "rate_limited"
          ? "Failed temporarily"
          : "Rejected",
    category,
    code: status,
    safeFallback: category !== "unknown",
  };
}
export async function send(
  ctx: Context,
  c: ProviderConfig,
  message: EmailMessage,
  attemptId: string,
  milliseconds = 8000,
): Promise<Attempt> {
  if (!ctx.http)
    return {
      status: "Failed permanently",
      category: "before_submission",
      safeFallback: false,
    };
  const p = providers[c.provider];
  try {
    let authorized: ProviderConfig;
    try {
      authorized = await authorize(ctx, c, request);
    } catch (error) {
      return {
        status: "Failed permanently",
        category:
          error instanceof OAuthError ? "authentication" : "before_submission",
        safeFallback: false,
      };
    }
    const req = await p.request(authorized, message, attemptId);
    const response = await request(ctx, req.url, req.init, milliseconds);
    // Host already bounds the buffered response; constrain parsing further.
    const text = await response.text();
    let body: Record<string, unknown> = {};
    let rawBody: unknown;
    if (text.length <= 65536) {
      try {
        const parsed: unknown = JSON.parse(text);
        rawBody = parsed;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
          body = parsed as Record<string, unknown>;
      } catch {
        /* Non-JSON rejection still classified by HTTP status. */
      }
    }
    const cleanId = (id: unknown): string | undefined =>
      typeof id === "string" &&
      /^[a-zA-Z0-9_.@<>+\-/=]{1,200}$/.test(id) &&
      ![c.key, c.secret, c.sessionToken, authorized.key].some(
        (secret) => secret && id.includes(secret),
      )
        ? id
        : undefined;
    if (p.interpret && response.ok) {
      const result = p.interpret(response, rawBody, message);
      return { ...result, messageId: cleanId(result.messageId) };
    }
    if (p.accepted(response, body)) {
      const id = p.messageId(response, body);
      return {
        status: "Accepted",
        code: response.status,
        safeFallback: false,
        ...(cleanId(id) ? { messageId: cleanId(id) } : {}),
      };
    }
    return classify(response.status, body, c.provider);
  } catch {
    return {
      status: "Delivery outcome unknown",
      category: "unknown",
      safeFallback: false,
    };
  }
}
export async function checkAccess(
  ctx: Context,
  c: ProviderConfig,
): Promise<string> {
  try {
    const p = providers[c.provider];
    validateProviderOptions(c);
    const authorized = await authorize(ctx, c, request);
    if (!p.check)
      return "OAuth token exchange succeeded. This does not verify sender permission or inbox delivery. Send a test next.";
    const r = await p.check(authorized);
    const response = await request(ctx, r.url, r.init);
    if (response.ok)
      return "Read-only API access succeeded. This does not verify send permission, sender verification, or inbox delivery. Send a test next.";
    if (response.status === 401 || response.status === 403)
      return "Read-only access was denied. Check the credential. A send-only key may legitimately lack this read permission; use a test message to verify sending.";
    return "API access check did not succeed. Review account status and provider documentation.";
  } catch {
    return "API access check could not complete. Check network permissions and provider status.";
  }
}
