import type { EmailDeliverEvent } from "emdash/plugin";
import { guidance, InputError, readyConfig, validateMessage } from "./model.js";
import type { Attempt, Context, Slot, ProviderConfig } from "./model.js";
import { send } from "./http.js";
import { bestEffortLog, prune, writeLog } from "./logging.js";
import type { LogEntry } from "./logging.js";
export async function deliver(
  ctx: Context,
  event: EmailDeliverEvent,
  testSlot?: Slot,
): Promise<Attempt> {
  const message = validateMessage(event.message);
  const slot = testSlot ?? "primary";
  let primary: ProviderConfig;
  try {
    primary = await readyConfig(ctx, slot);
  } catch {
    throw new InputError(guidance.configuration);
  }
  const correlationId = crypto.randomUUID();
  const base = {
    timestamp: new Date().toISOString(),
    recipientDomain: message.to.split("@")[1]!.toLowerCase(),
    recipientCount: 1 + (message.cc?.length ?? 0),
    source:
      event.source === "system"
        ? "system"
        : /^[a-zA-Z0-9:._/-]{1,100}$/.test(event.source)
          ? event.source
          : "plugin",
    correlationId,
  };
  const firstId = crypto.randomUUID();
  const first: LogEntry = {
    ...base,
    provider: primary.provider,
    slot,
    fallbackAttempted: false,
    finalOutcome: "Delivery outcome unknown",
    status: "Delivery outcome unknown",
    category: "unknown",
    safeFallback: false,
  };
  // Write-ahead metadata survives a killed isolate. Failure here stops BEFORE submission.
  await writeLog(ctx, firstId, first);
  const result = await send(ctx, primary, message, firstId);
  let final = result;
  if (!testSlot && result.safeFallback) {
    let backup: ProviderConfig | undefined;
    try {
      backup = await readyConfig(ctx, "backup");
    } catch {
      /* Optional/unready backup never compromises primary result. */
    }
    if (backup) {
      const backupId = crypto.randomUUID();
      const second: LogEntry = {
        ...base,
        timestamp: new Date().toISOString(),
        provider: backup.provider,
        slot: "backup",
        fallbackAttempted: true,
        finalOutcome: "Delivery outcome unknown",
        status: "Delivery outcome unknown",
        category: "unknown",
        safeFallback: false,
      };
      // Persist the primary rejection before starting the backup. No blind resubmission.
      await bestEffortLog(ctx, firstId, {
        ...first,
        ...result,
        category: result.category,
        finalOutcome: result.status,
      });
      try {
        await writeLog(ctx, backupId, second);
      } catch {
        throw new Error(
          "Backup was not submitted because attempt metadata could not be stored.",
        );
      }
      final = await send(ctx, backup, message, backupId);
      await bestEffortLog(ctx, backupId, {
        ...second,
        ...final,
        category: final.category,
        finalOutcome: final.status,
      });
      first.fallbackAttempted = true;
    }
  }
  await bestEffortLog(ctx, firstId, {
    ...first,
    ...result,
    category: result.category,
    finalOutcome: final.status,
  });
  try {
    await prune(ctx);
    if (!testSlot)
      await ctx.kv.set(
        "state:lastPipelineInvocation",
        new Date().toISOString(),
      );
  } catch {
    ctx.log.warn("QuixMail metadata maintenance failed.");
  }
  return final;
}
export async function deliverHook(
  event: EmailDeliverEvent,
  ctx: Context,
): Promise<void> {
  const result = await deliver(ctx, event);
  if (result.status !== "Accepted")
    throw new Error(guidance[result.category ?? "unknown"]);
}
