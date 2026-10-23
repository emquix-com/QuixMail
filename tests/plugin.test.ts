import { describe, it, expect, vi } from "vitest";
import type { SandboxedRouteContext } from "emdash/plugin";
import plugin from "../src/plugin.js";
import { admin } from "../src/admin.js";
import { deliver, deliverHook } from "../src/transport.js";
import { prune, throttle } from "../src/logging.js";
import { address, validateMessage } from "../src/model.js";
import { inspectRecords } from "../src/diagnostics.js";
import { config, context } from "./helpers.js";
export const route = (input: unknown) =>
  ({
    input,
    user: {
      id: "admin",
      role: 50,
      email: "admin@example.com",
      name: "Administrator",
      createdAt: new Date().toISOString(),
    },
    request: { url: "https://site.test", method: "POST", headers: {} },
  }) as SandboxedRouteContext;
const event = {
  source: "system",
  message: {
    to: "person@example.com",
    subject: "Reset secret",
    text: "https://site.test/reset?token=SENSITIVE",
    html: "<a>SENSITIVE</a>",
    cc: ["cc@example.com"],
  },
};
it("declares exclusive transport and a private POST admin route", () => {
  expect(plugin.hooks["email:deliver"].exclusive).toBe(true);
  expect(plugin.routes.admin).toMatchObject({
    public: false,
    permission: "settings:manage",
    methods: ["POST"],
  });
});
it.each(["system", "contact-form"])(
  "processes %s and stores metadata only",
  async (source) => {
    const h = context();
    await deliverHook({ ...event, source }, h.ctx);
    const serialized = JSON.stringify([...h.logs.values()]);
    expect(serialized).toContain("Accepted");
    expect(serialized).toContain(source);
    expect(serialized).not.toMatch(
      /SENSITIVE|person@|Reset secret|test-secret|<a>/,
    );
    expect(serialized).toContain("example.com");
    expect(serialized).not.toContain('"category":"unknown"');
  },
);
it("rejects missing credentials before submission", async () => {
  const h = context();
  h.settings.delete("primary_resend_key");
  await expect(deliver(h.ctx, event)).rejects.toThrow("Configuration");
  expect(h.fetch).not.toHaveBeenCalled();
});
it("fails over only after an explicit rejection", async () => {
  const h = context();
  h.settings.set("backup", { ...config, provider: "brevo" });
  h.settings.set("backup_brevo_key", "backup-key");
  h.fetch
    .mockResolvedValueOnce(new Response("{}", { status: 429 }))
    .mockResolvedValueOnce(
      new Response('{"messageId":"backup-id"}', { status: 201 }),
    );
  expect(await deliver(h.ctx, event)).toMatchObject({ status: "Accepted" });
  expect(h.fetch).toHaveBeenCalledTimes(2);
  expect([...h.logs.values()]).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        provider: "resend",
        fallbackAttempted: true,
        finalOutcome: "Accepted",
      }),
      expect.objectContaining({
        provider: "brevo",
        status: "Accepted",
        category: undefined,
      }),
    ]),
  );
});
it("does not fall back on timeout/network/server ambiguity", async () => {
  const h = context();
  h.settings.set("backup", { ...config, provider: "brevo" });
  h.settings.set("backup_brevo_key", "x");
  h.fetch.mockRejectedValue(new Error("timeout"));
  expect(await deliver(h.ctx, event)).toMatchObject({ category: "unknown" });
  expect(h.fetch).toHaveBeenCalledTimes(1);
});
it("never fails an accepted send because post-send metadata cannot persist", async () => {
  const h = context();
  const put = vi.spyOn(h.ctx.storage.attempts!, "put");
  put.mockResolvedValueOnce(undefined).mockRejectedValue(new Error("db"));
  await expect(deliverHook(event, h.ctx)).resolves.toBeUndefined();
  expect(h.fetch).toHaveBeenCalledTimes(1);
});
it("fails before sending when write-ahead storage fails", async () => {
  const h = context();
  vi.spyOn(h.ctx.storage.attempts!, "put").mockRejectedValue(new Error("db"));
  await expect(deliver(h.ctx, event)).rejects.toThrow();
  expect(h.fetch).not.toHaveBeenCalled();
});
it("requires a bound authenticated user", async () => {
  const h = context();
  await expect(
    admin(
      { ...route({ type: "page_load", page: "/overview" }), user: undefined },
      h.ctx,
    ),
  ).rejects.toThrow("authenticated");
});
it("renders masked secret and preserves it on blank submission", async () => {
  const h = context();
  const result = await admin(
    route({ type: "block_action", action_id: "primary:step", value: 2 }),
    h.ctx,
  );
  expect(JSON.stringify(result)).not.toContain("test-secret");
  expect(JSON.stringify(result)).toContain('"has_value":true');
  await admin(
    route({
      type: "form_submit",
      action_id: "primary:access",
      values: { key: "" },
    }),
    h.ctx,
  );
  expect(h.settings.get("primary_resend_key")).toBe("test-secret");
});
it("clears credentials only with explicit action", async () => {
  const h = context();
  await admin(
    route({ type: "block_action", action_id: "primary:clear-key" }),
    h.ctx,
  );
  expect(h.settings.has("primary_resend_key")).toBe(false);
});
it("validates sender and oversized/malformed input safely", async () => {
  const h = context();
  for (const input of [
    null,
    {
      type: "form_submit",
      action_id: "primary:sender",
      values: { senderEmail: "bad\r\nBcc:x@test.com" },
    },
    { type: "page_load", page: "x".repeat(20000) },
  ]) {
    const response = await admin(route(input), h.ctx);
    expect(JSON.stringify(response)).toContain("Action could not complete");
  }
  expect(h.settings.get("primary")).toEqual(config);
});
it("limits concurrent test sends with CAS", async () => {
  const h = context();
  const results = await Promise.allSettled(
    Array.from({ length: 5 }, () => throttle(h.ctx)),
  );
  expect(results.filter((x) => x.status === "fulfilled")).toHaveLength(1);
});
it("tests backup independently without fallback", async () => {
  const h = context();
  h.settings.set("backup", { ...config, provider: "postmark" });
  h.settings.set("backup_postmark_key", "fake");
  h.fetch.mockResolvedValue(new Response('{"ErrorCode":0,"MessageID":"id"}'));
  const result = await admin(
    route({
      type: "form_submit",
      action_id: "backup:test",
      values: { recipient: "admin@example.com" },
    }),
    h.ctx,
  );
  expect(JSON.stringify(result)).toContain("Postmark: Accepted");
  expect(h.fetch).toHaveBeenCalledTimes(1);
});
it("deletes expired logs and paginates/filters persisted history", async () => {
  const h = context();
  for (let i = 0; i < 25; i++)
    h.logs.set(String(i), {
      timestamp: new Date(Date.now() + i).toISOString(),
      status: i < 22 ? "Accepted" : "Rejected",
    });
  h.logs.set("old", {
    timestamp: "2000-01-01T00:00:00.000Z",
    status: "Accepted",
  });
  await prune(h.ctx);
  expect(h.logs.has("old")).toBe(false);
  const response = await admin(
    route({ type: "page_load", page: "/logs" }),
    h.ctx,
  );
  const table = response.blocks.find((b) => b.type === "table");
  expect(table?.type === "table" && table.rows).toHaveLength(20);
  expect(table?.type === "table" && table.next_cursor).toBeDefined();
  const filtered = await admin(
    route({
      type: "form_submit",
      action_id: "logs-filter",
      values: { status: "Rejected" },
    }),
    h.ctx,
  );
  const ft = filtered.blocks.find((b) => b.type === "table");
  expect(ft?.type === "table" && ft.rows).toHaveLength(3);
});
it("retention zero disables new logs and removes prior records in bounded batches", async () => {
  const h = context();
  h.settings.set("retentionDays", 0);
  h.logs.set("old", { timestamp: "2020-01-01" });
  await deliver(h.ctx, event);
  expect(h.logs.size).toBe(0);
});
describe("input boundaries", () => {
  it.each(["bad", "x@example.com\r\n", "a@evil/path.com"])(
    "rejects address %s",
    (s) => expect(() => address(s)).toThrow(),
  );
  it("rejects oversized body/CC", () => {
    expect(() =>
      validateMessage({ ...event.message, text: "x".repeat(250001) }),
    ).toThrow();
    expect(() =>
      validateMessage({
        ...event.message,
        cc: Array(50).fill("x@example.com"),
      }),
    ).toThrow();
  });
});
it("DNS observations never claim full verification", () => {
  expect(inspectRecords("SPF", ["v=spf1 include:example.com -all"])).toContain(
    "not necessarily correct",
  );
  expect(inspectRecords("SPF", [])).toContain("not found");
  expect(inspectRecords("SPF", ["v=spf1 -all", "v=spf1 +all"])).toContain(
    "malformed",
  );
  expect(inspectRecords("DMARC", ["v=DMARC1; p=invalid"])).toContain(
    "malformed",
  );
  expect(inspectRecords("DKIM", ["v=DKIM1; p="])).toContain("revoked");
});
