import { it, expect } from "vitest";
import { admin } from "../src/admin.js";
import { providerConfig } from "./provider-fixtures.js";
import { providerIds, needsSecret } from "../src/model.js";
import { context } from "./helpers.js";
import type { SandboxedRouteContext } from "emdash/plugin";
const route = (input: unknown) =>
  ({
    input,
    user: {
      id: "admin",
      role: 50,
      email: "admin@example.com",
      name: "Admin",
      createdAt: new Date().toISOString(),
    },
    request: { url: "https://site.test", method: "POST", headers: {} },
  }) as SandboxedRouteContext;
it.each(providerIds)(
  "%s credential forms never reveal secrets",
  async (provider) => {
    const h = context(),
      c = providerConfig(provider);
    h.settings.set("primary", c);
    h.settings.set(`primary_${provider}_key`, "hidden-primary-key");
    h.settings.set(`primary_${provider}_secret`, "hidden-second-secret");
    const response = await admin(
      route({ type: "block_action", action_id: "primary:step", value: 2 }),
      h.ctx,
    );
    expect(JSON.stringify(response)).not.toMatch(
      /hidden-primary-key|hidden-second-secret/,
    );
    expect(JSON.stringify(response)).toContain('"has_value":true');
  },
);
it.each(["mailjet", "gmail", "microsoft", "ses"] as const)(
  "%s preserves blank secret fields and clears all credential fields explicitly",
  async (provider) => {
    const h = context(),
      c = providerConfig(provider);
    h.settings.set("primary", c);
    h.settings.set(`primary_${provider}_key`, "original-key");
    h.settings.set(`primary_${provider}_secret`, "original-secret");
    if (provider === "ses")
      h.settings.set("primary_ses_sessionToken", "original-session");
    await admin(
      route({
        type: "form_submit",
        action_id: "primary:access",
        values: {
          key: "",
          secret: "",
          sessionToken: "",
          clientId: c.clientId,
          tenant: c.tenant,
          sesRegion: c.sesRegion,
        },
      }),
      h.ctx,
    );
    expect(h.settings.get(`primary_${provider}_key`)).toBe("original-key");
    expect(h.settings.get(`primary_${provider}_secret`)).toBe(
      "original-secret",
    );
    if (provider === "ses")
      expect(h.settings.get("primary_ses_sessionToken")).toBe(
        "original-session",
      );
    await admin(
      route({ type: "block_action", action_id: "primary:clear-key" }),
      h.ctx,
    );
    expect(h.settings.has(`primary_${provider}_key`)).toBe(false);
    if (needsSecret(provider))
      expect(h.settings.has(`primary_${provider}_secret`)).toBe(false);
    if (provider === "ses")
      expect(h.settings.has("primary_ses_sessionToken")).toBe(false);
  },
);
it("rejects credentials with injected header characters before persistence", async () => {
  const h = context();
  h.settings.set("primary", providerConfig("mailjet"));
  const result = await admin(
    route({
      type: "form_submit",
      action_id: "primary:access",
      values: { key: "new-key", secret: "secret\r\nHeader: injected" },
    }),
    h.ctx,
  );
  expect(JSON.stringify(result)).toContain("invalid");
  expect(h.settings.has("primary_mailjet_key")).toBe(false);
});
