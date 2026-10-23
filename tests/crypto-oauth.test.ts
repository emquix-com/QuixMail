import { describe, it, expect, vi } from "vitest";
import { referenceSignature } from "./sigv4-oracle.js";
import { signingKey, signV4, hex } from "../src/providers/sigv4.js";
import { mime } from "../src/providers/mime.js";
import { authorize } from "../src/oauth.js";
import { send, request } from "../src/http.js";
import { providerConfig, message } from "./provider-fixtures.js";
import { context } from "./helpers.js";
it("matches a frozen independent SigV4 key-derivation vector", async () => {
  expect(
    hex(
      (
        await signingKey(
          "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
          "20120215",
          "us-east-1",
          "iam",
        )
      ).buffer,
    ),
  ).toBe("f4780e2d9f65fa895f9c67b32ce1baf0b0d8a43505a000a1a9e090d414db404d");
});
it.each([undefined, "temporary-session-token"])(
  "signs SES payload and optional session token with an independent Node crypto oracle",
  async (sessionToken) => {
    const input = {
      url: "https://email.eu-west-1.amazonaws.com/v2/email/outbound-emails",
      method: "POST",
      body: JSON.stringify({ Subject: "Unicode ✓", value: "line\ntext" }),
      key: "AKIDEXAMPLE",
      secret: "test-secret",
      region: "eu-west-1",
      service: "ses",
      sessionToken,
      date: new Date("2026-10-23T12:34:56Z"),
    };
    const result = await signV4(input);
    expect(result.Authorization).toContain(
      `Signature=${referenceSignature(input.url, input.method, input.body, result, input.secret)}`,
    );
    expect(result["x-amz-date"]).toBe("20261023T123456Z");
    expect(result["x-amz-security-token"]).toBe(sessionToken);
    expect(result.host).toBeUndefined();
  },
);
it("serializes Unicode subjects/names and both bodies as valid folded MIME", () => {
  const result = mime(
    { ...providerConfig("gmail"), senderName: "Ștefan 中文" },
    {
      ...message,
      subject: "Bună 中文 ".repeat(30),
      text: "Line one\nȘtefan",
      html: "<p>✓</p>",
    },
    "unique-attempt",
  );
  expect(result).toContain("multipart/alternative");
  expect(result).toContain("Cc: cc@example.com,\r\n other@example.com");
  expect(result).toContain("Reply-To: reply@example.com");
  expect(result).not.toContain("Bcc:");
  expect(result.split("\r\n").every((line) => line.length <= 998)).toBe(true);
  const encoded = result.match(/=\?UTF-8\?B\?([^?]+)\?=/g)!;
  expect(encoded.every((x) => x.length <= 75)).toBe(true);
  const parts = [
    ...result.matchAll(
      /Content-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+)/g,
    ),
  ].map((x) => Buffer.from(x[1]!, "base64").toString());
  expect(parts).toEqual(["Line one\r\nȘtefan", "<p>✓</p>"]);
});
describe.each(["gmail", "microsoft"] as const)("%s OAuth", (provider) => {
  const c = providerConfig(provider);
  function setup() {
    const h = context();
    h.settings.set(`primary_${provider}_key`, c.key);
    return h;
  }
  it("posts only to the fixed token endpoint and keeps the access token invocation-local", async () => {
    const h = setup();
    h.fetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: "private-access",
          token_type: "Bearer",
        }),
      ),
    );
    const result = await authorize(h.ctx, c, request);
    expect(result.key).toBe("private-access");
    const [url, init] = h.fetch.mock.calls[0]!;
    expect(url).toBe(
      provider === "gmail"
        ? "https://oauth2.googleapis.com/token"
        : "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    );
    const body = new URLSearchParams(String(init?.body));
    expect(body.get("client_secret")).toBe(c.secret);
    expect(body.get("refresh_token")).toBe(c.key);
    expect(JSON.stringify([...h.kv])).not.toContain("private-access");
    expect(JSON.stringify([...h.settings])).not.toContain("private-access");
  });
  it("persists a rotated refresh token with settings CAS", async () => {
    const h = setup();
    h.fetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: "private-access",
          refresh_token: "rotated-refresh",
          token_type: "Bearer",
        }),
      ),
    );
    await authorize(h.ctx, c, request);
    expect(h.settings.get(`primary_${provider}_key`)).toBe("rotated-refresh");
  });
  it("does not overwrite a credential changed by an administrator during refresh", async () => {
    const h = setup();
    h.fetch.mockImplementation(async () => {
      await h.ctx.settings.set(`primary_${provider}_key`, "new-admin-key");
      return new Response(
        JSON.stringify({
          access_token: "private-access",
          refresh_token: "stale-refresh",
          token_type: "Bearer",
        }),
      );
    });
    await expect(authorize(h.ctx, c, request)).rejects.toThrow();
    expect(h.settings.get(`primary_${provider}_key`)).toBe("new-admin-key");
  });
  it.each([400, 401, 429, 500])(
    "does not submit an email after failed token exchange %i",
    async (status) => {
      const h = setup();
      h.fetch.mockResolvedValue(
        new Response(
          '{"error":"invalid_grant","error_description":"secret-detail"}',
          { status },
        ),
      );
      const result = await send(h.ctx, c, message, "attempt");
      expect(result.safeFallback).toBe(false);
      expect(result.status).not.toBe("Accepted");
      expect(h.fetch).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(result)).not.toContain("secret-detail");
    },
  );
  it("does not submit if encrypted refresh-token persistence fails", async () => {
    const h = setup();
    vi.spyOn(h.ctx.settings, "compareAndSet").mockRejectedValue(
      new Error("storage"),
    );
    h.fetch.mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: "private-access",
          refresh_token: "rotated-refresh",
          token_type: "Bearer",
        }),
      ),
    );
    const result = await send(h.ctx, c, message, "attempt");
    expect(result.category).toBe("before_submission");
    expect(h.fetch).toHaveBeenCalledTimes(1);
  });
  it.each([
    { access_token: "token\r\ninjection", token_type: "Bearer" },
    { access_token: "x", token_type: "unknown" },
    { access_token: "x", token_type: "Bearer", refresh_token: 123 },
  ])("rejects malformed token responses", async (payload) => {
    const h = setup();
    h.fetch.mockResolvedValue(new Response(JSON.stringify(payload)));
    await expect(authorize(h.ctx, c, request)).rejects.toThrow();
  });
});
