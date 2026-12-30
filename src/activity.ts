import type { Block } from "@emdash-cms/blocks";
import { InputError, type Context } from "./model.js";
import { retentionDays } from "./logging.js";

const day = 86400000;
export const periods = [1, 7, 30] as const;
export function period(value: unknown): number {
  const match = periods.find((n) => value === n || value === String(n));
  if (!match) throw new InputError("Choose 24 hours, 7 days or 30 days.");
  return match;
}
export function since(days: number, end = Date.now()) {
  return new Date(end - days * day).toISOString();
}
export async function activity(ctx: Context, days: number): Promise<Block[]> {
  const retained = await retentionDays(ctx);
  if (!retained)
    return [
      {
        type: "section",
        text: "Logging is off. Set retention in Logs to start collecting activity.",
      },
    ];
  const store = ctx.storage.attempts!;
  const end = Date.now();
  const start = end - Math.min(days, retained) * day;
  const timestamp = {
    gte: new Date(start).toISOString(),
    lte: new Date(end).toISOString(),
  };
  const [accepted, failed, unknown, backup] = await Promise.all([
    store.count({ timestamp, status: "Accepted" }),
    store.count({
      timestamp,
      status: { in: ["Rejected", "Failed temporarily", "Failed permanently"] },
    }),
    store.count({ timestamp, status: "Delivery outcome unknown" }),
    store.count({ timestamp, fallbackAttempted: true, slot: "backup" }),
  ]);
  const total = accepted + failed + unknown;
  const blocks: Block[] = [
    {
      type: "actions",
      elements: periods.map((n) => ({
        type: "button",
        label: n === 1 ? "24 hours" : n + " days",
        action_id: "activity",
        value: n,
        style: n === days ? "primary" : "secondary",
      })),
    },
    {
      type: "stats",
      items: [
        {
          label: "Attempts",
          value: total,
          description: backup + " automatic backups",
        },
        {
          label: "Accepted",
          value: accepted,
          description: total
            ? ((100 * accepted) / total).toFixed(1) + "% of attempts"
            : "No activity",
        },
        { label: "Failed", value: failed, description: "Confirmed failures" },
        {
          label: "Unknown",
          value: unknown,
          description: "Check provider activity",
        },
      ],
    },
    {
      type: "context",
      text:
        (days > retained
          ? "Retention limits this view to " + retained + " day(s). "
          : "") +
        "Counts include direct tests and separate backup attempts. Acceptance does not confirm inbox delivery.",
    },
  ];
  if (total) {
    // Use bounded indexed counts even when thousands of attempts are retained.
    const buckets =
      Math.min(days, retained) === 1
        ? 6
        : Math.min(days, retained) <= 7
          ? Math.min(days, retained)
          : 6;
    const edge = (i: number) =>
      Math.floor(start + ((end - start) * i) / buckets);
    const data = await Promise.all(
      Array.from(
        { length: buckets },
        async (_, i): Promise<[number, number]> => {
          const until = new Date(edge(i + 1)).toISOString();
          const count = await store.count({
            timestamp: {
              gte: new Date(edge(i)).toISOString(),
              ...(i === buckets - 1 ? { lte: until } : { lt: until }),
            },
          });
          return [edge(i), count];
        },
      ),
    );
    blocks.push({
      type: "chart",
      config: {
        chart_type: "timeseries",
        style: "bar",
        height: 200,
        series: [
          {
            name:
              "Attempts per " +
              ((end - start) / buckets / 3600000).toFixed(0) +
              " hours",
            color: "#147968",
            data,
          },
        ],
      },
    });
  }
  return blocks;
}
