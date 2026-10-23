import { afterEach, expect, it } from "vitest";
import {
  createPluginRuntimeTestHost,
  type PluginRuntimeTestHost,
} from "@emdash-cms/plugin-test";
let host: PluginRuntimeTestHost | undefined;
afterEach(async () => {
  await host?.dispose();
  host = undefined;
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

const providerCases = [
  {
    id: "resend",
    url: "https://api.resend.com/emails",
    status: 200,
    body: { id: "r-id" },
  },
  {
    id: "brevo",
    url: "https://api.brevo.com/v3/smtp/email",
    status: 201,
    body: { messageId: "b-id" },
  },
  {
    id: "sendgrid",
    url: "https://api.sendgrid.com/v3/mail/send",
    status: 202,
    body: null,
  },
  {
    id: "mailgun",
    url: "https://api.eu.mailgun.net/v3/mg.example.com/messages",
    status: 200,
    body: { id: "m-id" },
  },
  {
    id: "postmark",
    url: "https://api.postmarkapp.com/email",
    status: 200,
    body: { ErrorCode: 0, MessageID: "p-id" },
  },
];
it.each(providerCases)(
  "$id serializes authentication and every message field through the official sandbox",
  async (p) => {
    host = await createPluginRuntimeTestHost();
    await host.fixtures.plugin.setting("primary", {
      ...config,
      provider: p.id,
      region: "eu",
      domain: "mg.example.com",
    });
    await host.fixtures.plugin.setting(`primary_${p.id}_key`, "sandbox-key");
    await host.http.respond(
      p.url,
      new Response(p.body ? JSON.stringify(p.body) : null, {
        status: p.status,
        headers: { "x-message-id": "sg-id" },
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
    const sent = host.http.requests()[0]!;
    expect(sent.url).toBe(p.url);
    const auth = Object.entries(sent.headers).find(([key]) =>
      ["authorization", "api-key", "x-postmark-server-token"].includes(
        key.toLowerCase(),
      ),
    );
    expect(auth?.[1]).toContain(
      p.id === "mailgun" ? btoa("api:sandbox-key") : "sandbox-key",
    );
    if (p.id === "mailgun") {
      const form = await new Response(new Uint8Array(sent.body), {
        headers: sent.headers,
      }).formData();
      expect(form.get("from")).toBe('"QuixMail" <sender@example.com>');
      expect(form.getAll("cc")).toEqual(["cc@example.com"]);
      expect(form.get("h:Reply-To")).toBe("reply@example.com");
      expect(form.get("text")).toBe("Plain body");
      expect(form.get("html")).toBe("<p>HTML body</p>");
    } else {
      const body = JSON.parse(new TextDecoder().decode(sent.body));
      const payload = JSON.stringify(body);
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
    expect(await host.inspect.storage.list("attempts")).toEqual([
      expect.objectContaining({
        data: expect.objectContaining({ status: "Accepted", provider: p.id }),
      }),
    ]);
  },
);
