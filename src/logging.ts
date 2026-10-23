import type { Attempt, Context, ProviderId, Slot } from "./model.js";
export interface LogEntry extends Attempt {
  timestamp: string;
  recipientDomain: string;
  recipientCount: number;
  source: string;
  provider: ProviderId;
  slot: Slot;
  fallbackAttempted: boolean;
  finalOutcome: string;
  correlationId: string;
}
export async function retentionDays(ctx: Context): Promise<number> {
  const n = await ctx.settings.get<number>("retentionDays");
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 30
    ? n
    : 7;
}
export async function prune(
  ctx: Context,
  batches = 1,
  clear = false,
): Promise<number> {
  let removed = 0;
  const days = await retentionDays(ctx);
  const cutoff = new Date(Date.now() - days * 86400000).toISOString();
  for (let i = 0; i < batches; i++) {
    const expired = await ctx.storage.attempts!.query({
      ...(clear || days === 0 ? {} : { where: { timestamp: { lt: cutoff } } }),
      orderBy: { timestamp: "asc" },
      limit: 100,
    });
    if (!expired.items.length) break;
    removed += await ctx.storage.attempts!.deleteMany(
      expired.items.map((x) => x.id),
    );
  }
  if (!clear && days > 0) {
    const count = await ctx.storage.attempts!.count();
    if (count > 5000) {
      const old = await ctx.storage.attempts!.query({
        orderBy: { timestamp: "asc" },
        limit: Math.min(count - 5000, 100),
      });
      removed += await ctx.storage.attempts!.deleteMany(
        old.items.map((x) => x.id),
      );
    }
  }
  return removed;
}
export async function writeLog(
  ctx: Context,
  id: string,
  entry: LogEntry,
): Promise<void> {
  if ((await retentionDays(ctx)) > 0)
    await ctx.storage.attempts!.put(id, entry);
}
export async function bestEffortLog(
  ctx: Context,
  id: string,
  entry: LogEntry,
): Promise<void> {
  try {
    await writeLog(ctx, id, entry);
  } catch {
    ctx.log.warn(
      "QuixMail could not update attempt metadata. Provider acceptance must not be retried because of a logging failure.",
    );
  }
}
export async function throttle(
  ctx: Context,
  key = "test",
  interval = 60000,
): Promise<void> {
  const name = `state:throttle:${key}`;
  for (let i = 0; i < 3; i++) {
    const old = await ctx.kv.getVersioned<number>(name);
    if (old && Date.now() - old.value < interval)
      throw new Error("Please wait one minute between requests.");
    const result = await ctx.kv.compareAndSet(
      name,
      old?.revision ?? null,
      Date.now(),
    );
    if (result.applied) return;
  }
  throw new Error("Another request is in progress. Try again later.");
}
