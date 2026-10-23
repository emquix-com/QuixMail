import { vi } from "vitest";
import type { Context, Configuration } from "../src/model.js";
export const config: Configuration = {
  provider: "resend",
  senderEmail: "sender@example.com",
  senderName: "Example, Inc.",
  replyTo: "default@example.com",
  domain: "mg.example.com",
  region: "us",
};
export function context() {
  const settings = new Map<string, unknown>();
  const kv = new Map<string, unknown>();
  const logs = new Map<string, unknown>();
  let rev = 0;
  const revisions = new Map<string, string>();
  const store = (map: Map<string, unknown>) => ({
    get: async (k: string) => map.get(k) ?? null,
    set: async (k: string, v: unknown) => {
      map.set(k, v);
      revisions.set(k, String(++rev));
    },
    delete: async (k: string) => map.delete(k),
    getVersioned: async (k: string) =>
      map.has(k)
        ? { value: map.get(k), revision: revisions.get(k) ?? "0" }
        : null,
    compareAndSet: async (k: string, expected: string | null, v: unknown) => {
      if (expected !== (map.has(k) ? (revisions.get(k) ?? "0") : null))
        return { applied: false };
      map.set(k, v);
      const revision = String(++rev);
      revisions.set(k, revision);
      return { applied: true, revision };
    },
  });
  const fetch = vi.fn<NonNullable<Context["http"]>["fetch"]>(
    async () =>
      new Response(JSON.stringify({ id: "message-123" }), { status: 200 }),
  );
  const ctx = {
    settings: store(settings),
    kv: store(kv),
    http: { fetch },
    storage: {
      attempts: {
        put: async (id: string, v: unknown) => {
          logs.set(id, v);
        },
        query: async (
          opts: {
            where?: Record<string, unknown>;
            limit?: number;
            cursor?: string;
            orderBy?: Record<string, string>;
          } = {},
        ) => {
          let items = [...logs].map(([id, data]) => ({ id, data }));
          const where = opts.where ?? {};
          for (const [k, v] of Object.entries(where))
            items = items.filter((x) => {
              const data = x.data as Record<string, unknown>;
              return v && typeof v === "object"
                ? "lt" in v
                  ? String(data[k]) < String(v.lt)
                  : "in" in v && Array.isArray(v.in)
                    ? v.in.includes(data[k])
                    : true
                : data[k] === v;
            });
          items.sort(
            (a, b) =>
              String(
                (a.data as Record<string, unknown>).timestamp,
              ).localeCompare(
                String((b.data as Record<string, unknown>).timestamp),
              ) * (opts.orderBy?.timestamp === "desc" ? -1 : 1),
          );
          const offset = Number(opts.cursor ?? 0);
          const page = items.slice(offset, offset + (opts.limit ?? 50));
          return {
            items: page,
            hasMore: offset + page.length < items.length,
            cursor:
              offset + page.length < items.length
                ? String(offset + page.length)
                : undefined,
          };
        },
        deleteMany: async (ids: string[]) =>
          ids.reduce((n, id) => n + Number(logs.delete(id)), 0),
        count: async () => logs.size,
      },
    },
    log: { warn: vi.fn(), error: vi.fn() },
    plugin: { id: "quixmail" },
    cron: { schedule: vi.fn(), cancel: vi.fn() },
  } as unknown as Context;
  settings.set("primary", { ...config });
  settings.set("primary_resend_key", "test-secret");
  return { ctx, settings, kv, logs, fetch };
}
