import { providerIds, needsSecret, isOAuth } from "../src/model.js";
import {
  providerConfig,
  success,
  endpoints,
  readablePayload,
} from "./provider-fixtures.js";
import { referenceSignature } from "./sigv4-oracle.js";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
beforeEach(() =>
  vi.stubEnv(
    "EMDASH_ENCRYPTION_KEY",
    "emdash_enc_v1_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  ),
);
import {
  createPluginRuntimeTestHost,
  type PluginRuntimeTestHost,
} from "@emdash-cms/plugin-test";
let host: PluginRuntimeTestHost | undefined;
afterEach(async () => {
  await host?.dispose();
  host = undefined;
  vi.unstubAllEnvs();
});
const config = {
  provider: "resend",
  senderEmail: "sender@example.com",
  senderName: "QuixMail",
  replyTo: "reply@example.com",
  domain: "",
  region: "us",
};
it("renders the actual admin page through production Cloudflare runner and validates Block Kit", async () => {
  host = await createPluginRuntimeTestHost();
  const response = await host.admin.loadPage("/overview");
  expect(JSON.stringify(response)).toContain("Not configured");
  await host.admin.submit("/setup", "primary:provider", { provider: "resend" });
  expect(await host.inspect.setting("primary")).toMatchObject({
    provider: "resend",
  });
  await host.restart();
  expect(await host.inspect.setting("primary")).toMatchObject({
    provider: "resend",
  });
});
it("rejects anonymous and unauthorized admin route requests at the production dispatcher", async () => {
  host = await createPluginRuntimeTestHost();
  const anonymous = await host.actions.routes.request("admin", {
    method: "POST",
    body: { type: "page_load", page: "/logs" },
  });
  expect([401, 403]).toContain(anonymous.status);
  const user = await host.fixtures.user({
    email: "editor@example.com",
    name: "Editor",
    role: "editor",
  });
  const denied = await host.actions.routes.request("admin", {
    method: "POST",
    user,
    body: { type: "page_load", page: "/logs" },
  });
  expect(denied.status).toBe(403);
});
it("sends through a real isolate and HTTP bridge, recording metadata without system secrets", async () => {
  host = await createPluginRuntimeTestHost();
  await host.fixtures.plugin.setting("primary", config);
  await host.fixtures.plugin.setting("primary_resend_key", "fixture-key");
  await host.http.respond(
    "https://api.resend.com/emails",
    new Response('{"id":"fixture-id"}', { status: 200 }),
  );
  await host.transport.invokeHook("email:deliver", {
    source: "system",
    message: {
      to: "person@example.com",
      cc: ["cc@example.com"],
      replyTo: "custom@example.com",
      subject: "System token",
      text: "SECRET-RESET-URL",
      html: "<p>SECRET-RESET-URL</p>",
    },
  });
  const requests = host.http.requests();
  expect(requests).toHaveLength(1);
  expect(JSON.parse(new TextDecoder().decode(requests[0]!.body))).toMatchObject(
    {
      cc: ["cc@example.com"],
      reply_to: "custom@example.com",
      html: "<p>SECRET-RESET-URL</p>",
    },
  );
  const logs = await host.inspect.storage.list("attempts");
  expect(JSON.stringify(logs)).toContain("Accepted");
  expect(JSON.stringify(logs)).not.toMatch(
    /SECRET-RESET|System token|fixture-key|person@/,
  );
});
it("supports the independently testable backup and masks persisted credentials", async () => {
  host = await createPluginRuntimeTestHost();
  await host.fixtures.plugin.setting("backup", {
    ...config,
    provider: "postmark",
  });
  await host.fixtures.plugin.setting("backup_postmark_key", "postmark-fixture");
  await host.http.respond(
    "https://api.postmarkapp.com/email",
    new Response('{"ErrorCode":0,"MessageID":"test-id"}'),
  );
  const result = await host.admin.submit("/test", "backup:test", {
    recipient: "admin@example.com",
  });
  expect(JSON.stringify(result)).toContain("Postmark: Accepted");
  expect(JSON.stringify(result)).not.toContain("postmark-fixture");
  const access = await host.admin.act("/setup", "backup:step", { value: 2 });
  expect(JSON.stringify(access)).toContain('"has_value":true');
  expect(JSON.stringify(access)).not.toContain("postmark-fixture");
});
it("persists filtered, paginated logs and clears them through authenticated Block Kit", async () => {
  host = await createPluginRuntimeTestHost();
  for (let i = 0; i < 24; i++)
    await host.fixtures.plugin.storage("attempts", String(i), {
      timestamp: new Date(Date.now() + i).toISOString(),
      status: "Rejected",
      provider: "resend",
      recipientDomain: "example.com",
    });
  const page = await host.admin.loadPage("/logs");
  const table = page.blocks.find((b) => b.type === "table");
  expect(table?.type === "table" && table.rows).toHaveLength(20);
  if (table?.type !== "table") throw new Error("Missing table");
  const more = await host.admin.act("/logs", "logs-page:all", {
    value: { cursor: table.next_cursor },
  });
  const next = more.blocks.find((b) => b.type === "table");
  expect(next?.type === "table" && next.rows).toHaveLength(4);
  const filtered = await host.admin.submit("/logs", "logs-filter", {
    provider: "resend",
    domain: "EXAMPLE.com",
    days: "7",
    status: "Rejected",
  });
  const first = filtered.blocks.find((b) => b.type === "table");
  if (first?.type !== "table") throw Error("Missing filtered table");
  expect(first.rows).toHaveLength(20);
  const page2 = await host.admin.act("/logs", first.page_action_id, {
    value: { cursor: first.next_cursor },
  });
  expect(page2.blocks.find((b) => b.type === "table")?.rows).toHaveLength(4);
  const details = await host.admin.act("/logs", "attempt", { value: "1" });
  expect(JSON.stringify(details)).toContain("Attempt details");
  await host.admin.act("/logs", "clear-logs");
  expect(await host.inspect.storage.list("attempts")).toHaveLength(0);
});
it("enforces CSRF even for an authenticated administrator", async () => {
  host = await createPluginRuntimeTestHost();
  const user = await host.fixtures.user({
    email: "csrf@example.com",
    role: "admin",
  });
  const response = await host.actions.routes.request("admin", {
    method: "POST",
    user,
    headers: { "X-EmDash-Request": "0" },
    body: { type: "page_load", page: "/logs" },
  });
  expect(response.status).toBe(403);
});

it.each(providerIds)(
  "%s serializes authentication and every message field through the official sandbox",
  async (id) => {
    host = await createPluginRuntimeTestHost();
    const c = providerConfig(id);
    await host.fixtures.plugin.setting(
      "primary",
      Object.fromEntries(
        Object.entries(c).filter(
          ([key]) => !["key", "secret", "sessionToken", "slot"].includes(key),
        ),
      ),
    );
    await host.fixtures.plugin.setting(`primary_${id}_key`, c.key);
    if (needsSecret(id))
      await host.fixtures.plugin.setting(`primary_${id}_secret`, c.secret!);
    if (isOAuth(id))
      await host.http.respond(
        id === "gmail"
          ? "https://oauth2.googleapis.com/token"
          : "https://login.microsoftonline.com/common/oauth2/v2.0/token",
        new Response(
          JSON.stringify({
            access_token: "sandbox-access-token",
            token_type: "Bearer",
            refresh_token: "sandbox-rotated-refresh",
          }),
        ),
      );
    const result = success(id, ["to@example.com", "cc@example.com"]);
    await host.http.respond(
      endpoints[id],
      new Response(result.body ? JSON.stringify(result.body) : null, {
        status: result.status,
        headers: { "x-message-id": "abc" },
      }),
    );
    await host.transport.invokeHook("email:deliver", {
      source: "forms",
      message: {
        to: "to@example.com",
        cc: ["cc@example.com"],
        replyTo: "reply@example.com",
        subject: "Subject",
        text: "Plain body",
        html: "<p>HTML body</p>",
      },
    });
    const requests = host.http.requests();
    const sent = requests.at(-1)!;
    expect(sent.url).toBe(endpoints[id]);
    expect(requests.length).toBe(isOAuth(id) ? 2 : 1);
    const wire = new TextDecoder().decode(sent.body);
    if (id === "ses") {
      const auth = Object.entries(sent.headers).find(
        ([k]) => k.toLowerCase() === "authorization",
      )![1];
      expect(auth).toContain(
        `Signature=${referenceSignature(sent.url, "POST", wire, sent.headers, c.secret!)}`,
      );
    } else if (id === "mandrill") expect(JSON.parse(wire).key).toBe(c.key);
    else {
      const auth = Object.entries(sent.headers).find(([k]) =>
        [
          "authorization",
          "api-key",
          "x-postmark-server-token",
          "x-elasticemail-apikey",
          "x-smtp2go-api-key",
        ].includes(k.toLowerCase()),
      )?.[1];
      expect(auth).toContain(
        id === "mailgun"
          ? btoa(`api:${c.key}`)
          : id === "mailjet"
            ? btoa(`${c.key}:${c.secret}`)
            : isOAuth(id)
              ? "sandbox-access-token"
              : c.key,
      );
    }
    if (id === "mailgun") {
      const form = await new Response(new Uint8Array(sent.body), {
        headers: sent.headers,
      }).formData();
      expect(form.getAll("cc")).toEqual(["cc@example.com"]);
      expect(form.get("h:Reply-To")).toBe("reply@example.com");
      expect(form.get("text")).toBe("Plain body");
      expect(form.get("html")).toBe("<p>HTML body</p>");
    } else {
      const payload = readablePayload(id, wire);
      for (const value of [
        "to@example.com",
        "cc@example.com",
        "reply@example.com",
        "Plain body",
        "HTML body",
        "Subject",
      ])
        expect(payload).toContain(value);
    }
    const logs = await host.inspect.storage.list("attempts");
    expect(logs).toEqual([
      expect.objectContaining({
        data: expect.objectContaining({ status: "Accepted", provider: id }),
      }),
    ]);
    expect(JSON.stringify(logs)).not.toMatch(
      /Plain body|HTML body|sandbox-access-token|fake-secret/,
    );
    if (isOAuth(id)) {
      const encrypted = await host.inspect.setting(`primary_${id}_key`);
      expect(encrypted).toMatchObject({ $emdash: "plugin-setting", v: 1 });
      expect(JSON.stringify(encrypted)).not.toContain(
        "sandbox-rotated-refresh",
      );
      await host.restart();
      await host.http.respond(
        id === "gmail"
          ? "https://oauth2.googleapis.com/token"
          : "https://login.microsoftonline.com/common/oauth2/v2.0/token",
        new Response(
          JSON.stringify({
            access_token: "sandbox-access-token",
            token_type: "Bearer",
          }),
        ),
      );
      await host.http.respond(
        endpoints[id],
        new Response(result.body ? JSON.stringify(result.body) : null, {
          status: result.status,
        }),
      );
      await host.transport.invokeHook("email:deliver", {
        source: "system",
        message: {
          to: "to@example.com",
          cc: ["cc@example.com"],
          subject: "After restart",
          text: "Body",
        },
      });
      const token = host.http
        .requests()
        .slice()
        .reverse()
        .find((r) => r.url.includes("/token"))!;
      expect(
        new URLSearchParams(new TextDecoder().decode(token.body)).get(
          "refresh_token",
        ),
      ).toBe("sandbox-rotated-refresh");
      const page = await host.admin.loadPage("/setup");
      expect(JSON.stringify(page)).not.toMatch(
        /sandbox-access-token|sandbox-rotated-refresh|fake-secret/,
      );
    }
  },
);
it.each([
  "mailjet",
  "ses",
  "gmail",
  "microsoft",
  "smtpcom",
  "sparkpost",
] as const)(
  "%s provider configuration is usable through native Block Kit",
  async (provider) => {
    host = await createPluginRuntimeTestHost();
    await host.admin.submit("/setup", "primary:provider", { provider });
    const c = providerConfig(provider);
    const response = await host.admin.submit("/setup", "primary:access", {
      key: c.key,
      secret: c.secret,
      clientId: c.clientId,
      tenant: c.tenant,
      sesRegion: c.sesRegion,
      channel: c.channel,
      region: c.region,
    });
    expect(JSON.stringify(response)).toContain("Sender email");
    expect(JSON.stringify(response)).not.toMatch(/fake-key|fake-secret/);
    const stored = await host.inspect.setting("primary");
    expect(stored).toMatchObject({ provider });
  },
);
it("counts retained attempts and backup use across periods without loading message bodies", async () => {
  host = await createPluginRuntimeTestHost();
  for (const [i, status] of [
    "Accepted",
    "Rejected",
    "Delivery outcome unknown",
    "Failed temporarily",
    "Accepted",
  ].entries()) {
    await host.fixtures.plugin.storage("attempts", String(i), {
      timestamp: new Date(
        Date.now() - (i === 4 ? 2 * 86400000 : 60000),
      ).toISOString(),
      status,
      slot: i === 0 ? "backup" : "primary",
      fallbackAttempted: i === 0,
      provider: "resend",
      recipientDomain: "example.com",
    });
  }
  const response = await host.admin.act("/overview", "activity", { value: 1 });
  const stats = response.blocks.find((b) => b.type === "stats");
  expect(stats?.items.map((i) => i.value)).toEqual([4, 1, 2, 1]);
  expect(stats?.items[0]?.description).toContain("1 automatic");
  const chart = response.blocks.find((b) => b.type === "chart");
  if (chart?.config.chart_type !== "timeseries") throw Error("Missing chart");
  expect(chart.config.series[0]?.data.reduce((sum, p) => sum + p[1], 0)).toBe(
    4,
  );
  const week = await host.admin.loadPage("/overview");
  expect(week.blocks.find((b) => b.type === "stats")?.items[0]?.value).toBe(5);
});
