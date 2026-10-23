import { describe, it, expect, vi } from "vitest";
import { providers } from "../src/providers/index.js";
import { providerIds, formatSender } from "../src/model.js";
import { send, request } from "../src/http.js";
import { config, context } from "./helpers.js";
import {
  message,
  providerConfig,
  providerHarness,
  readablePayload,
  success,
  endpoints,
} from "./provider-fixtures.js";
describe.each(providerIds)("%s provider", (provider) => {
  const c = providerConfig(provider);
  it("formats sender, text, HTML, CC, message Reply-To and authentication", async () => {
    const req = await providers[provider].request(c, message, "attempt-id");
    expect(req.url).toMatch(/^https:\/\//);
    expect(req.init.method).toBe("POST");
    const wire = await new Request(req.url, req.init).text();
    const body = readablePayload(provider, wire);
    expect(req.url).toBe(endpoints[provider]);
    for (const value of ["Plain", "HTML", "Hello", "cc", "other", "reply"])
      expect(body).toContain(value);
    expect(
      provider === "mandrill" ? wire : JSON.stringify(req.init.headers),
    ).toContain(
      provider === "mailgun"
        ? btoa("api:fake-key")
        : provider === "mailjet"
          ? btoa("fake-key:fake-secret")
          : "fake-key",
    );
    expect(body).not.toContain("default%40example.com");
    if (provider === "sendgrid")
      expect(JSON.parse(body).personalizations[0].cc).toHaveLength(2);
    if (provider === "mailgun")
      expect((req.init.body as FormData).getAll("cc")).toEqual(message.cc);
  });
  it("accepts documented successful response", async () => {
    const h = providerHarness(c);
    const s = success(provider);
    h.fetch.mockResolvedValue(
      new Response(s.body ? JSON.stringify(s.body) : null, {
        status: s.status,
        headers: { "x-message-id": "abc" },
      }),
    );
    expect(await send(h.ctx, c, message, "attempt")).toMatchObject({
      status: "Accepted",
      ...(provider !== "microsoft" ? { messageId: "abc" } : {}),
      safeFallback: false,
    });
    expect(h.fetch.mock.calls[0]?.[1]).toMatchObject({ redirect: "manual" });
  });
  it.each([401, 403])(
    "classifies authentication %i without exposing response",
    async (status) => {
      const h = providerHarness(c);
      h.fetch.mockResolvedValue(
        new Response('{"message":"fake-key private-token"}', { status }),
      );
      const result = await send(h.ctx, c, message, "a");
      expect(result).toMatchObject({
        category: "authentication",
        safeFallback: true,
      });
      expect(JSON.stringify(result)).not.toMatch(/fake-key|private-token/);
    },
  );
  it("recognizes invalid sender rejection", async () => {
    const h = providerHarness(c);
    h.fetch.mockResolvedValue(
      new Response('{"message":"sender domain not verified"}', { status: 422 }),
    );
    expect(await send(h.ctx, c, message, "a")).toMatchObject({
      category: "invalid_sender",
      safeFallback: true,
    });
  });
  it("detects rate limits", async () => {
    const h = providerHarness(c);
    h.fetch.mockResolvedValue(new Response("{}", { status: 429 }));
    expect(await send(h.ctx, c, message, "a")).toMatchObject({
      status: "Failed temporarily",
      category: "rate_limited",
      safeFallback: true,
    });
  });
  it.each([408, 409, 500, 502, 503])(
    "never falls back after uncertain %i",
    async (status) => {
      const h = providerHarness(c);
      h.fetch.mockResolvedValue(new Response("{}", { status }));
      expect(await send(h.ctx, c, message, "a")).toMatchObject({
        status: "Delivery outcome unknown",
        safeFallback: false,
      });
    },
  );
  it("bounds timeout without pretending to cancel the remote request", async () => {
    vi.useFakeTimers();
    try {
      const h = providerHarness(c);
      h.fetch.mockImplementation(() => new Promise<Response>(() => {}));
      const work = send(h.ctx, c, message, "a", 20);
      await vi.waitFor(() => expect(h.fetch).toHaveBeenCalled());
      await vi.advanceTimersByTimeAsync(21);
      expect(await work).toMatchObject({
        category: "unknown",
        safeFallback: false,
      });
    } finally {
      vi.useRealTimers();
    }
  });
  it("treats network exceptions as ambiguous", async () => {
    const h = providerHarness(c);
    h.fetch.mockRejectedValue(new Error("sensitive request body"));
    expect(await send(h.ctx, c, message, "a")).toMatchObject({
      category: "unknown",
      safeFallback: false,
    });
  });
  it("supports plain text and configured default Reply-To without inventing HTML", async () => {
    const r = await providers[provider].request(
      c,
      { to: message.to, subject: "Hello", text: "Plain" },
      "a",
    );
    const body = readablePayload(
      provider,
      await new Request(r.url, r.init).text(),
    );
    expect(body).toMatch(/default(?:@|%40)example.com/);
    expect(body.replace(/"auto_html":false/g, " ")).not.toMatch(
      /html|Html|HTML/,
    );
  });
});
it("quotes sender display names", () =>
  expect(formatSender(config)).toBe('"Example, Inc." <sender@example.com>'));
it("supports Mailgun EU and domain encoding", async () =>
  expect(
    (
      await providers.mailgun.request(
        { ...config, provider: "mailgun", region: "eu", key: "x" },
        message,
        "a",
      )
    ).url,
  ).toBe("https://api.eu.mailgun.net/v3/mg.example.com/messages"));
it("sends a per-attempt Resend idempotency key", async () =>
  expect(
    (await providers.resend.request({ ...config, key: "x" }, message, "unique"))
      .init.headers,
  ).toMatchObject({ "Idempotency-Key": "unique" }));
it("blocks arbitrary URLs before HTTP", async () => {
  const h = context();
  await expect(request(h.ctx, "https://attacker.example/", {})).rejects.toThrow(
    "Blocked endpoint",
  );
  expect(h.fetch).not.toHaveBeenCalled();
});
it("rejects Postmark 200 without a valid success code", async () => {
  const h = context();
  h.fetch.mockResolvedValue(new Response('{"ErrorCode":300}', { status: 200 }));
  expect(
    await send(
      h.ctx,
      { ...config, provider: "postmark", key: "x" },
      message,
      "a",
    ),
  ).toMatchObject({ category: "unknown" });
});
