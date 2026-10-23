import type { Context, ProviderConfig } from "./model.js";
import { isOAuth, keyName } from "./model.js";
export class OAuthError extends Error {}
export async function authorize(
  ctx: Context,
  c: ProviderConfig,
  fetcher: (ctx: Context, url: string, init: RequestInit) => Promise<Response>,
): Promise<ProviderConfig> {
  if (!isOAuth(c.provider)) return c;
  if (!c.slot || !c.secret || !c.clientId)
    throw new OAuthError("OAuth configuration is incomplete");
  const name = keyName(c.slot, c.provider);
  const current = await ctx.settings.getVersioned<string>(name);
  if (!current || current.value !== c.key)
    throw new OAuthError("OAuth configuration changed");
  const url =
    c.provider === "gmail"
      ? "https://oauth2.googleapis.com/token"
      : `https://login.microsoftonline.com/${c.tenant}/oauth2/v2.0/token`;
  const response = await fetcher(ctx, url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      client_id: c.clientId,
      client_secret: c.secret,
      refresh_token: c.key,
    }),
  });
  if (!response.ok) throw new OAuthError("OAuth token exchange was rejected");
  const text = await response.text();
  if (text.length > 65536) throw new OAuthError("Invalid OAuth response");
  const value: unknown = JSON.parse(text);
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new OAuthError("Invalid OAuth response");
  const result = value as Record<string, unknown>;
  if (
    typeof result.access_token !== "string" ||
    !result.access_token ||
    result.access_token.length > 16384 ||
    /[^\x21-\x7e]/.test(result.access_token) ||
    String(result.token_type).toLowerCase() !== "bearer"
  )
    throw new OAuthError("Invalid OAuth token");
  if (result.refresh_token !== undefined) {
    if (
      typeof result.refresh_token !== "string" ||
      !result.refresh_token ||
      result.refresh_token.length > 4096 ||
      /[^\x21-\x7e]/.test(result.refresh_token)
    )
      throw new OAuthError("Invalid OAuth refresh token");
    if (result.refresh_token !== current.value) {
      const saved = await ctx.settings.compareAndSet(
        name,
        current.revision,
        result.refresh_token,
      );
      if (!saved.applied)
        throw new OAuthError("OAuth credentials changed during refresh");
    }
  }
  // Access tokens are invocation-local. Only declared encrypted refresh-token settings persist.
  return { ...c, key: result.access_token };
}
