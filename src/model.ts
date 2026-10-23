import type { EmailDeliverEvent, PluginContext } from "emdash/plugin";
export type EmailMessage = EmailDeliverEvent["message"];
export const providerIds = [
  "resend",
  "brevo",
  "sendgrid",
  "mailgun",
  "postmark",
] as const;
export type ProviderId = (typeof providerIds)[number];
export type Slot = "primary" | "backup";
export interface Configuration {
  provider: ProviderId;
  senderEmail: string;
  senderName: string;
  replyTo: string;
  domain: string;
  region: "us" | "eu";
}
export interface ProviderConfig extends Configuration {
  key: string;
}
export type Category =
  | "authentication"
  | "invalid_sender"
  | "rate_limited"
  | "rejected"
  | "temporary_rejection"
  | "before_submission"
  | "unknown"
  | "configuration";
export type Status =
  | "Accepted"
  | "Rejected"
  | "Failed temporarily"
  | "Failed permanently"
  | "Delivery outcome unknown";
export interface Attempt {
  status: Status;
  category?: Category;
  code?: number;
  messageId?: string;
  safeFallback: boolean;
}
export interface Provider {
  id: ProviderId;
  label: string;
  description: string;
  docs: string;
  request(
    config: ProviderConfig,
    message: EmailMessage,
    attemptId: string,
  ): { url: string; init: RequestInit };
  accepted(response: Response, body: Record<string, unknown>): boolean;
  messageId(response: Response, body: Record<string, unknown>): unknown;
  check(config: ProviderConfig): { url: string; init: RequestInit };
}
export type Context = PluginContext;
export const emptyConfig: Configuration = {
  provider: "resend",
  senderEmail: "",
  senderName: "",
  replyTo: "",
  domain: "",
  region: "us",
};
export class InputError extends Error {}
export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new InputError("Expected an object.");
  return value as Record<string, unknown>;
}
export function string(value: unknown, label: string, max = 254): string {
  if (
    typeof value !== "string" ||
    value.length > max ||
    /[\x00-\x1f\x7f]/.test(value)
  )
    throw new InputError(`${label} is invalid or too long.`);
  return value.trim();
}
export function address(value: unknown, label = "Email address"): string {
  const s = string(value, label);
  if (
    !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$/.test(
      s,
    ) ||
    s.includes("..") ||
    s.split("@")[0]!.length > 64
  )
    throw new InputError(
      `${label} must be a plain email address, such as admin@example.com.`,
    );
  return s;
}
export function domainName(value: unknown): string {
  const s = string(value, "Domain", 253).toLowerCase();
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(s))
    throw new InputError("Enter a domain name without a URL or path.");
  return s;
}
export function providerId(value: unknown): ProviderId {
  if (!providerIds.includes(value as ProviderId))
    throw new InputError("Select a supported provider.");
  return value as ProviderId;
}
export function slotId(value: unknown): Slot {
  if (value !== "primary" && value !== "backup")
    throw new InputError("Invalid provider slot.");
  return value;
}
export function validateMessage(value: EmailMessage): EmailMessage {
  const m = record(value);
  const to = address(m.to, "Recipient");
  if (
    typeof m.subject !== "string" ||
    !m.subject.trim() ||
    m.subject.length > 998 ||
    /[\r\n\0]/.test(m.subject)
  )
    throw new InputError("Subject is invalid or too long.");
  if (
    typeof m.text !== "string" ||
    !m.text ||
    m.text.length > 250000 ||
    (m.html !== undefined &&
      (typeof m.html !== "string" || m.html.length > 500000))
  )
    throw new InputError("Message body is missing or exceeds QuixMail limits.");
  if (m.cc !== undefined && (!Array.isArray(m.cc) || m.cc.length > 49))
    throw new InputError("CC must contain at most 49 addresses.");
  return {
    to,
    subject: m.subject,
    text: m.text,
    ...(typeof m.html === "string" ? { html: m.html } : {}),
    ...(m.cc ? { cc: (m.cc as unknown[]).map((x) => address(x, "CC")) } : {}),
    ...(m.replyTo ? { replyTo: address(m.replyTo, "Reply-To") } : {}),
  };
}
export function formatSender(c: Configuration): string {
  return c.senderName
    ? `"${c.senderName.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}" <${c.senderEmail}>`
    : c.senderEmail;
}
export function keyName(slot: Slot, provider: ProviderId): string {
  return `${slot}_${provider}_key`;
}
export async function configuration(
  ctx: Context,
  slot: Slot,
): Promise<Configuration | null> {
  return ctx.settings.get<Configuration>(slot);
}
export async function readyConfig(
  ctx: Context,
  slot: Slot,
): Promise<ProviderConfig> {
  const c = await configuration(ctx, slot);
  if (!c) throw new InputError(`Configure the ${slot} provider first.`);
  providerId(c.provider);
  address(c.senderEmail, "Sender");
  string(c.senderName, "Sender name", 100);
  if (c.replyTo) address(c.replyTo, "Reply-To");
  if (c.provider === "mailgun") domainName(c.domain);
  if (c.region !== "us" && c.region !== "eu")
    throw new InputError("Select a valid Mailgun region.");
  const key = await ctx.settings.get<string>(keyName(slot, c.provider));
  if (!key) throw new InputError(`Save the ${slot} API credential first.`);
  string(key, "API credential", 1024);
  return { ...c, key };
}
export const guidance: Record<Category, string> = {
  authentication:
    "API access was rejected. Check the credential, permissions and account status.",
  invalid_sender:
    "Sender was rejected. Verify the sender address/domain with your provider.",
  rate_limited:
    "Provider rate limit reached. Review account limits before trying again.",
  rejected:
    "Provider rejected the request. Check sender verification, recipient and account restrictions.",
  temporary_rejection:
    "Provider explicitly rejected this attempt temporarily. Check provider status.",
  before_submission:
    "Request could not start. Check the plugin network capability and host permissions.",
  unknown:
    "Delivery outcome unknown. The provider may have accepted the message. This unknown attempt will not be retried or forwarded to another provider. Inspect provider activity and network permissions before sending again.",
  configuration:
    "Configuration is incomplete. Check provider credentials and sender settings.",
};
