import { readFile, writeFile, mkdir } from "node:fs/promises";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createDialect } from "emdash/db/sqlite";
import {
  EmDashRuntime,
  dispatchPluginApiRequest,
} from "emdash/internal/plugin-test-runtime";
import {
  PluginStorageRepository,
  OptionsRepository,
  UserRepository,
  type PluginManifest,
} from "emdash";
import { WorkerdSandboxRunner } from "@emdash-cms/sandbox-workerd";
import { POST as magicLinkSend } from "emdash/internal/routes/api/auth/magic-link/send";
import {
  GET as emailSettings,
  POST as emailTest,
} from "emdash/internal/routes/api/settings/email";
import type { APIContext } from "astro";
let runtime: EmDashRuntime;
let runner: WorkerdSandboxRunner;
let manifest: PluginManifest;
const requests: Array<{ url: string; body: string }> = [];
const user = {
  id: "admin",
  name: "Administrator",
  email: "admin@example.com",
  role: 50,
  createdAt: new Date().toISOString(),
};
beforeAll(async () => {
  const originalFetch = globalThis.fetch;
  vi.stubGlobal(
    "fetch",
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      if (url.startsWith("https://cloudflare-dns.com/dns-query"))
        return new Response(
          JSON.stringify({
            Status: 0,
            Answer: [{ type: 1, data: "93.184.216.34" }],
          }),
        );
      return originalFetch(input, init);
    },
  );
  vi.stubEnv(
    "EMDASH_ENCRYPTION_KEY",
    "emdash_enc_v1_" + Buffer.alloc(32, 18).toString("base64url"),
  );
  manifest = JSON.parse(await readFile("dist/manifest.json", "utf8"));
  const code = await readFile("dist/plugin.mjs", "utf8");
  runtime = await EmDashRuntime.create({
    config: {
      database: {
        entrypoint: "quixmail-test-" + crypto.randomUUID(),
        type: "sqlite",
        config: { url: ":memory:" },
      },
    },
    plugins: [],
    createDialect: () => createDialect({ url: ":memory:" }),
    createStorage: null,
    createScheduler: null,
    sandboxEnabled: true,
    sandboxedPluginEntries: [
      {
        id: manifest.id,
        version: manifest.version,
        options: {},
        code,
        capabilities: manifest.capabilities,
        allowedHosts: manifest.allowedHosts,
        storage: manifest.storage,
        hooks: manifest.hooks,
        routes: manifest.routes,
        settingsSchema: manifest.admin?.settingsSchema,
        adminPages: manifest.admin?.pages,
      },
    ],
    createSandboxRunner: (options) => {
      runner = new WorkerdSandboxRunner({
        ...options,
        httpFetch: async (input, init) => {
          const r = new Request(input, init);
          requests.push({ url: r.url, body: await r.text() });
          if (r.url === "https://oauth2.googleapis.com/token")
            return new Response(
              JSON.stringify({
                access_token: "node-oauth-access",
                token_type: "Bearer",
                refresh_token: "node-rotated-refresh",
              }),
            );
          if (r.url.includes("amazonaws.com"))
            return new Response(JSON.stringify({ MessageId: "node-ses-id" }));
          return new Response('{"id":"node-provider-id"}', { status: 200 });
        },
      });
      return runner;
    },
  });
  const opts = new OptionsRepository(runtime.db);
  await opts.set("emdash:site_url", "https://quixmail.test");
  await opts.set("emdash:site_title", "QuixMail runtime test");
  await opts.set(`plugin:${manifest.id}:settings:primary`, {
    provider: "resend",
    senderEmail: "sender@example.com",
    senderName: "QuixMail",
    replyTo: "",
    domain: "",
    region: "us",
  });
  runtime.hooks.setExclusiveSelection("email:deliver", manifest.id);
  await opts.set("emdash:exclusive_hook:email:deliver", manifest.id);
});
afterAll(async () => {
  await runtime?.stopCron();
  await runner?.terminateAll();
  await runtime?.db.destroy();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
function request(
  input: unknown,
  csrf = true,
  caller: typeof user | undefined = user,
  method = "POST",
) {
  return dispatchPluginApiRequest({
    runtime,
    pluginId: manifest.id,
    path: "admin",
    request: new Request(
      `https://quixmail.test/_emdash/api/plugins/${manifest.id}/admin`,
      {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "X-EmDash-Request": "1" } : {}),
        },
        ...(method === "POST" ? { body: JSON.stringify(input) } : {}),
      },
    ),
    user: caller,
  });
}
it("runs a genuine Node workerd isolate with the exclusive transport selected", () => {
  expect(runner.isAvailable()).toBe(true);
  expect(runtime.hooks.getExclusiveSelection("email:deliver")).toBe(
    manifest.id,
  );
  expect(runtime.email?.isAvailable()).toBe(true);
});
it("stores declared secret encrypted through the real admin route", async () => {
  const response = await request({
    type: "form_submit",
    action_id: "primary:access",
    values: { key: "node-test-provider-key" },
  });
  expect(response.status).toBe(200);
  const body = await response.text();
  expect(body).not.toContain("node-test-provider-key");
  expect(body).toContain("Sender");
  const raw = await new OptionsRepository(runtime.db).get(
    `plugin:${manifest.id}:settings:primary_resend_key`,
  );
  expect(JSON.stringify(raw)).not.toContain("node-test-provider-key");
  expect(raw).not.toBeNull();
});
it("protects management with permission and CSRF boundaries", async () => {
  expect(
    (await request({ type: "page_load", page: "/logs" }, false)).status,
  ).toBe(403);
  expect((await request({}, true, { ...user, role: 40 })).status).toBe(403);
  expect(
    (
      await dispatchPluginApiRequest({
        runtime,
        pluginId: manifest.id,
        path: "admin",
        request: new Request("https://quixmail.test/admin", {
          method: "POST",
          body: "{}",
        }),
      })
    ).status,
  ).toBe(401);
  expect((await request({}, true, user, "GET")).status).toBe(405);
});
it("delivers a core-generated authentication email through the real pipeline and sandbox", async () => {
  const users = new UserRepository(runtime.db);
  await users.create({
    email: "auth@example.com",
    name: "Auth user",
    role: "admin",
  });
  const before = requests.length;
  const req = new Request(
    "https://quixmail.test/_emdash/api/auth/magic-link/send",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": "192.0.2.1",
      },
      body: JSON.stringify({ email: "auth@example.com" }),
    },
  );
  const response = await magicLinkSend({
    request: req,
    locals: { emdash: runtime },
    url: new URL(req.url),
    clientAddress: "192.0.2.1",
  } as unknown as APIContext);
  expect(response.status).toBe(200);
  expect(requests.length).toBe(before + 1);
  const sent = JSON.parse(requests.at(-1)!.body);
  expect(sent.to).toEqual(["auth@example.com"]);
  expect(sent.text).toMatch(/token=|magic-link|verify/);
  const logs = await runtime.db
    .selectFrom("_plugin_storage")
    .selectAll()
    .where("plugin_id", "=", manifest.id)
    .execute();
  expect(JSON.stringify(logs)).not.toContain(sent.text);
  expect(JSON.stringify(logs)).toContain("system");
});
it("supports core Email settings and its standard test action", async () => {
  const settings = await emailSettings({
    locals: { emdash: runtime, user },
  } as unknown as APIContext);
  expect(await settings.text()).toContain(manifest.id);
  const before = requests.length;
  const req = new Request(
    "https://quixmail.test/_emdash/api/settings/email/test",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to: "admin@example.com" }),
    },
  );
  const response = await emailTest({
    locals: { emdash: runtime, user },
    request: req,
  } as unknown as APIContext);
  expect(response.status).toBe(200);
  expect(requests.length).toBe(before + 1);
});
it("delivers plugin messages with CC and HTML through the selected pipeline", async () => {
  await runtime.email!.send(
    {
      to: "contact@example.com",
      cc: ["cc@example.com"],
      replyTo: "reply@example.com",
      subject: "Contact form",
      text: "Text",
      html: "<p>HTML</p>",
    },
    "contact-form",
  );
  expect(JSON.parse(requests.at(-1)!.body)).toMatchObject({
    cc: ["cc@example.com"],
    html: "<p>HTML</p>",
    reply_to: "reply@example.com",
  });
});
it("does not send when no transport is selected", async () => {
  runtime.hooks.clearExclusiveSelection("email:deliver");
  const before = requests.length;
  await expect(
    runtime.email!.send(
      { to: "a@example.com", subject: "Test", text: "Test" },
      "system",
    ),
  ).rejects.toThrow();
  expect(requests).toHaveLength(before);
  runtime.hooks.setExclusiveSelection("email:deliver", manifest.id);
});

it("captures real sandbox admin responses for the official renderer screenshots", async () => {
  // Seed the isolated in-memory runtime only. Render the same indexed queries as a site.
  const store = new PluginStorageRepository(
    runtime.db,
    manifest.id,
    "attempts",
    ["timestamp"],
  );
  for (const [day, count] of [6, 14, 9, 17, 11, 8, 12].entries()) {
    for (let i = 0; i < count; i++) {
      const id = "sample-" + day + "-" + i;
      const failed = i === 0 && day === 2;
      const status = failed ? "Rejected" : "Accepted";
      await store.put(id, {
        timestamp: new Date(
          Date.now() - (day * 24 + 1 + i) * 3600000,
        ).toISOString(),
        source: i % 2 ? "quixforms" : "system",
        recipientDomain: "example.com",
        recipientCount: 1,
        provider: "resend",
        slot: "primary",
        fallbackAttempted: false,
        status,
        finalOutcome: status,
        correlationId: id,
        ...(failed ? { category: "invalid_sender", code: 422 } : { code: 200 }),
      });
    }
  }
  const test = await request({
    type: "form_submit",
    action_id: "primary:test",
    values: { recipient: "admin@example.com" },
  });
  expect(await test.text()).toContain("Accepted");
  await mkdir("dev/ui/snapshots", { recursive: true });
  for (const [name, input] of Object.entries({
    setup: { type: "block_action", action_id: "primary:step", value: 1 },
    credentials: { type: "block_action", action_id: "primary:step", value: 2 },
    dashboard: { type: "page_load", page: "/overview" },
    logs: { type: "page_load", page: "/logs" },
    diagnostics: { type: "page_load", page: "/diagnostics" },
    test: { type: "page_load", page: "/test" },
  })) {
    const response = await request(input);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(JSON.stringify(body.data)).not.toContain(
      "Action could not complete",
    );
    await writeFile(
      `dev/ui/snapshots/${name}.json`,
      JSON.stringify(body.data, null, 2),
    );
  }
});
it("fails closed for secret writes without an encryption key and preserves existing encrypted value", async () => {
  const opts = new OptionsRepository(runtime.db);
  const name = `plugin:${manifest.id}:settings:primary_resend_key`;
  const before = await opts.get(name);
  vi.stubEnv("EMDASH_ENCRYPTION_KEY", "");
  try {
    const response = await request({
      type: "form_submit",
      action_id: "primary:access",
      values: { key: "must-not-be-stored" },
    });
    expect(await response.text()).not.toContain("must-not-be-stored");
    expect(await opts.get(name)).toEqual(before);
  } finally {
    vi.stubEnv(
      "EMDASH_ENCRYPTION_KEY",
      "emdash_enc_v1_" + Buffer.alloc(32, 18).toString("base64url"),
    );
  }
});

it("signs SES in actual Node workerd and sends through the selected core transport", async () => {
  const opts = new OptionsRepository(runtime.db);
  const old = await opts.get(`plugin:${manifest.id}:settings:primary`);
  try {
    await opts.set(`plugin:${manifest.id}:settings:primary`, {
      provider: "ses",
      senderEmail: "sender@example.com",
      senderName: "QuixMail",
      replyTo: "",
      domain: "",
      region: "us",
      sesRegion: "us-east-1",
    });
    const saved = await request({
      type: "form_submit",
      action_id: "primary:access",
      values: {
        key: "node-aws-access",
        secret: "node-aws-secret",
        sesRegion: "us-east-1",
      },
    });
    expect(await saved.text()).toContain("Sender email");
    await runtime.email!.send(
      {
        to: "a@example.com",
        subject: "SES test",
        text: "Plain",
        html: "<p>HTML</p>",
      },
      "system",
    );
    expect(requests.at(-1)!.url).toBe(
      "https://email.us-east-1.amazonaws.com/v2/email/outbound-emails",
    );
    const raw = await opts.get(
      `plugin:${manifest.id}:settings:primary_ses_secret`,
    );
    expect(JSON.stringify(raw)).not.toContain("node-aws-secret");
  } finally {
    await opts.set(`plugin:${manifest.id}:settings:primary`, old);
  }
});
it("refreshes OAuth in Node workerd and persists rotated refresh tokens encrypted", async () => {
  const opts = new OptionsRepository(runtime.db);
  const old = await opts.get(`plugin:${manifest.id}:settings:primary`);
  try {
    await opts.set(`plugin:${manifest.id}:settings:primary`, {
      provider: "gmail",
      senderEmail: "sender@example.com",
      senderName: "QuixMail",
      replyTo: "",
      domain: "",
      region: "us",
      clientId: "node-client-id",
    });
    const saved = await request({
      type: "form_submit",
      action_id: "primary:access",
      values: {
        key: "node-original-refresh",
        secret: "node-client-secret",
        clientId: "node-client-id",
      },
    });
    expect(await saved.text()).toContain("Sender email");
    const before = requests.length;
    await runtime.email!.send(
      { to: "a@example.com", subject: "OAuth test", text: "Plain" },
      "system",
    );
    expect(requests.length).toBe(before + 2);
    expect(requests.at(-1)!.url).toContain("gmail.googleapis.com");
    expect(requests.at(-2)!.body).toContain(
      "refresh_token=node-original-refresh",
    );
    const raw = await opts.get(
      `plugin:${manifest.id}:settings:primary_gmail_key`,
    );
    expect(JSON.stringify(raw)).not.toContain("node-rotated-refresh");
    await runtime.email!.send(
      { to: "a@example.com", subject: "OAuth test again", text: "Plain" },
      "system",
    );
    expect(requests.at(-2)!.body).toContain(
      "refresh_token=node-rotated-refresh",
    );
    const page = await request({
      type: "block_action",
      action_id: "primary:step",
      value: 2,
    });
    expect(await page.text()).not.toMatch(
      /node-oauth-access|node-rotated-refresh|node-client-secret/,
    );
  } finally {
    await opts.set(`plugin:${manifest.id}:settings:primary`, old);
  }
});
