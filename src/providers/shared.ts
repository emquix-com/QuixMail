import type { Attempt } from "../model.js";
export const json = (
  url: string,
  headers: Record<string, string>,
  body: unknown,
) => ({
  url,
  init: {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  },
});
export const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
export const accepted = (code: number, messageId?: unknown): Attempt => ({
  status: "Accepted",
  code,
  safeFallback: false,
  ...(typeof messageId === "string" ? { messageId } : {}),
});
export const unknown = (code: number): Attempt => ({
  status: "Delivery outcome unknown",
  category: "unknown",
  code,
  safeFallback: false,
});
export const rejection = (code: number, sender = false): Attempt => ({
  status: "Rejected",
  category: sender ? "invalid_sender" : "rejected",
  code,
  safeFallback: true,
});
