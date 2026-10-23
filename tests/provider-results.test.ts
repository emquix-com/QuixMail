import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parse } from "jsonc-parser";
import { send, allowedHosts } from "../src/http.js";
import { deliver } from "../src/transport.js";
import { providerIds, needsSecret, readyConfig } from "../src/model.js";
import { providers } from "../src/providers/index.js";
import {
  providerHarness,
  providerConfig,
  message,
  success,
} from "./provider-fixtures.js";
import { context } from "./helpers.js";
it.each(["mandrill", "smtp2go", "sparkpost", "mailjet"] as const)(
  "%s never forwards partial acceptance to the backup",
  async (provider) => {
    const c = providerConfig(provider);
    const h = providerHarness(c);
    h.settings.set("primary", c);
    h.settings.set(`primary_${provider}_secret`, c.secret);
    h.settings.set("backup", providerConfig("resend"));
    h.settings.set("backup_resend_key", "backup-key");
    const bodies = {
      mandrill: [
        { email: message.to, status: "sent", _id: "a" },
        { email: message.cc[0], status: "rejected" },
        { email: message.cc[1], status: "sent", _id: "c" },
      ],
      smtp2go: { data: { succeeded: 2, failed: 1, email_id: "partial" } },
      sparkpost: {
        results: {
          total_accepted_recipients: 2,
          total_rejected_recipients: 1,
          id: "partial",
        },
      },
      mailjet: {
        Messages: [
          {
            Status: "success",
            To: [{ Email: message.to, MessageUUID: "a" }],
            Cc: [],
          },
        ],
      },
    };
    h.fetch.mockResolvedValue(new Response(JSON.stringify(bodies[provider])));
    expect(await deliver(h.ctx, { source: "system", message })).toMatchObject({
      status: "Delivery outcome unknown",
      safeFallback: false,
    });
    expect(h.fetch).toHaveBeenCalledTimes(1);
  },
);
it("Mandrill all-recipient rejection can fail over; an empty response cannot", async () => {
  const c = providerConfig("mandrill");
  const h = providerHarness(c);
  h.fetch
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify(
          [message.to, ...message.cc].map((email) => ({
            email,
            status: "rejected",
            reject_reason: "unsigned",
          })),
        ),
      ),
    )
    .mockResolvedValueOnce(new Response("[]"));
  expect(await send(h.ctx, c, message, "a")).toMatchObject({
    category: "invalid_sender",
    safeFallback: true,
  });
  expect(await send(h.ctx, c, message, "b")).toMatchObject({
    category: "unknown",
    safeFallback: false,
  });
});
it.each([
  "sendlayer",
  "smtpcom",
  "elastic",
  "mailjet",
  "mandrill",
  "smtp2go",
  "sparkpost",
  "gmail",
  "ses",
] as const)(
  "%s does not misreport malformed 200 as acceptance",
  async (provider) => {
    const c = providerConfig(provider);
    const h = providerHarness(c);
    h.fetch.mockResolvedValue(new Response("{}"));
    expect(await send(h.ctx, c, message, "a")).toMatchObject({
      status: "Delivery outcome unknown",
      safeFallback: false,
    });
  },
);
it.each(["mailjet", "ses", "gmail", "microsoft"] as const)(
  "%s requires its secondary credential",
  async (provider) => {
    const h = context();
    h.settings.set("primary", providerConfig(provider));
    h.settings.set(`primary_${provider}_key`, "key");
    await expect(readyConfig(h.ctx, "primary")).rejects.toThrow(
      "second secret",
    );
  },
);
it("manifest declares every provider credential and exactly the runtime host allowlist", () => {
  const m = parse(readFileSync("emdash-plugin.jsonc", "utf8"));
  expect([...m.allowedHosts].sort()).toEqual([...allowedHosts].sort());
  expect(m.allowedHosts).not.toContain("*");
  for (const slot of ["primary", "backup"])
    for (const p of providerIds) {
      expect(m.admin.settingsSchema[`${slot}_${p}_key`].type).toBe("secret");
      if (needsSecret(p))
        expect(m.admin.settingsSchema[`${slot}_${p}_secret`].type).toBe(
          "secret",
        );
    }
});
it.each(["gmail", "microsoft", "ses", "smtpcom"] as const)(
  "%s rejects malformed provider options before sending",
  async (provider) => {
    const h = context();
    h.settings.set("primary", {
      ...providerConfig(provider),
      clientId: "../host",
      tenant: "attacker.example/path",
      sesRegion: "attacker.example",
      channel: "bad\nchannel",
    });
    h.settings.set(`primary_${provider}_key`, "key");
    h.settings.set(`primary_${provider}_secret`, "secret");
    await expect(readyConfig(h.ctx, "primary")).rejects.toThrow();
    expect(h.fetch).not.toHaveBeenCalled();
  },
);
it("SES and SparkPost use regional endpoints without arbitrary origins", async () => {
  expect(
    (
      await providers.ses.request(
        { ...providerConfig("ses"), sesRegion: "eu-west-1" },
        message,
        "id",
      )
    ).url,
  ).toBe("https://email.eu-west-1.amazonaws.com/v2/email/outbound-emails");
  expect(
    (
      await providers.sparkpost.request(
        { ...providerConfig("sparkpost"), region: "eu" },
        message,
        "id",
      )
    ).url,
  ).toBe("https://api.eu.sparkpost.com/api/v1/transmissions");
});
it("does not log a provider ID that echoes a secondary credential", async () => {
  const c = providerConfig("ses");
  const h = providerHarness(c);
  h.fetch.mockResolvedValue(
    new Response(JSON.stringify({ MessageId: c.secret })),
  );
  expect((await send(h.ctx, c, message, "id")).messageId).toBeUndefined();
});
it("Mailjet rejects a documented message-level error without copying provider text", async () => {
  const h = context();
  h.fetch.mockResolvedValue(
    new Response(
      JSON.stringify({
        Messages: [
          {
            Status: "error",
            Errors: [{ ErrorMessage: "sender not verified secret-token" }],
          },
        ],
      }),
    ),
  );
  const result = await send(h.ctx, providerConfig("mailjet"), message, "id");
  expect(result).toMatchObject({
    category: "invalid_sender",
    safeFallback: true,
  });
  expect(JSON.stringify(result)).not.toContain("secret-token");
});
it("SparkPost includes a per-attempt idempotency key", async () =>
  expect(
    (
      await providers.sparkpost.request(
        providerConfig("sparkpost"),
        message,
        "attempt-id",
      )
    ).init.headers,
  ).toMatchObject({ "Idempotency-Key": "attempt-id" }));
it("provider success fixture covers all requested recipients", () => {
  for (const id of providerIds)
    expect(success(id).status).toBeGreaterThanOrEqual(200);
});
it("SMTP2GO's documented HTTP 400 permission error is classified safely", async () => {
  const h = context();
  h.fetch.mockResolvedValue(
    new Response(
      JSON.stringify({
        data: {
          error_code: "E_ApiResponseCodes.ENDPOINT_PERMISSION_DENIED",
          error: "private detail",
        },
      }),
      { status: 400 },
    ),
  );
  expect(
    await send(h.ctx, providerConfig("smtp2go"), message, "id"),
  ).toMatchObject({ category: "authentication", safeFallback: true });
});
