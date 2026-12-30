import { activity, period, since } from "./activity.js";
import type { Block, BlockResponse, FormField } from "@emdash-cms/blocks";
import type { SandboxedRouteContext } from "emdash/plugin";
import {
  address,
  isOAuth,
  needsSecret,
  credentialLabel,
  secondCredentialLabel,
  validateProviderOptions,
  sesRegions,
  configuration,
  domainName,
  emptyConfig,
  guidance,
  InputError,
  keyName,
  providerId,
  providerIds,
  readyConfig,
  record,
  slotId,
  string,
} from "./model.js";
import type { Configuration, Context, Slot } from "./model.js";
import { providers } from "./providers/index.js";
import { checkAccess } from "./http.js";
import { deliver } from "./transport.js";
import { prune, retentionDays, throttle } from "./logging.js";
import { diagnose } from "./diagnostics.js";
const header = (text: string): Block => ({ type: "header", text });
const section = (text: string): Block => ({ type: "section", text });
const action = (label: string, action_id: string, value?: unknown): Block => ({
  type: "actions",
  elements: [
    {
      type: "button",
      label,
      action_id,
      ...(value === undefined ? {} : { value }),
    },
  ],
});
const form = (
  fields: FormField[],
  label: string,
  action_id: string,
): Block => ({ type: "form", fields, submit: { label, action_id } });
const nav: Block = {
  type: "actions",
  elements: [
    ["Dashboard", "/overview"],
    ["Setup & providers", "/setup"],
    ["Send test", "/test"],
    ["Logs", "/logs"],
    ["Diagnostics", "/diagnostics"],
  ].map(([label, path]) => ({
    type: "link",
    label: label!,
    target: { kind: "plugin-page" as const, path: path! },
  })),
};
const wrap = (blocks: Block[]): BlockResponse => ({
  blocks: [header("QuixMail"), nav, ...blocks],
});
function rank(id: string) {
  return (
    ({ resend: 0, brevo: 1, postmark: 2 } as Record<string, number>)[id] ?? 3
  );
}
const setupTips: Record<string, string> = {
  resend:
    "Verify your sending domain in Domains. Create a sending key scoped to that domain in API Keys.",
  brevo:
    "Enable transactional email. Create a v3 API key in SMTP & API. An SMTP key will not work.",
  postmark:
    "Open your server’s API Tokens tab. Use its Server API token and confirm a sender signature.",
  sendgrid:
    "Create a restricted key with Mail Send permission and complete Sender Authentication.",
  mailgun:
    "Enter the sending domain and its matching US or EU region. Sandbox domains restrict recipients.",
  ses: "Choose the region where the sender is verified. In the SES sandbox, verify the recipient too. Use AWS API credentials.",
  mailjet:
    "Use the API key and matching secret from the same account. Verify a sender address or domain.",
  sparkpost:
    "Use a key with Transmissions permission and select its US or EU endpoint.",
  gmail:
    "Use the Gmail send scope and a refresh token for the sending mailbox.",
  microsoft:
    "Grant delegated Mail.Send and offline access to your application.",
};
async function wizard(
  ctx: Context,
  slot: Slot,
  step: number,
): Promise<BlockResponse> {
  const c = (await configuration(ctx, slot)) ?? emptyConfig;
  const p = providers[c.provider];
  const prefix = `${slot}:`;
  const blocks: Block[] = [
    header(
      `${slot === "primary" ? "Primary" : "Backup"} provider · Step ${step} of 5`,
    ),
  ];
  if (step === 1) {
    blocks.push(
      section(
        "Already use an email service? Select it below. For a new account, Resend, Brevo and Postmark offer a simple API key setup. For an SMTP host and port, use EmDash Settings → Email.",
      ),
      {
        type: "fields",
        fields: [
          {
            label: "1 · Connect",
            value: "Choose a provider and save credentials",
          },
          {
            label: "2 · Verify",
            value: "Set a verified sender and send a test",
          },
          {
            label: "3 · Activate",
            value: "Select QuixMail in Settings → Email",
          },
        ],
      },
      section(
        slot === "backup"
          ? "Choose a separate account. Backup runs only after a safe rejection. A timeout never triggers a second send."
          : "Have your provider credentials and a verified sending address ready.",
      ),
      form(
        [
          {
            type: "select",
            action_id: "provider",
            label: "Email provider",
            options: [...providerIds]
              .sort((a, b) => rank(a) - rank(b))
              .map((id) => ({
                label: providers[id].label,
                value: id,
              })),
            initial_value: c.provider,
          },
        ],
        "Continue",
        `${prefix}provider`,
      ),
    );
  }
  if (step === 2) {
    blocks.push(
      section(p.label + " · " + (setupTips[c.provider] ?? p.description)),
      {
        type: "actions",
        elements: [
          {
            type: "link",
            label: `${p.label} setup documentation`,
            target: { kind: "external", url: p.docs },
          },
          ...(c.provider === "resend"
            ? [
                {
                  type: "link" as const,
                  label: "Open API Keys",
                  target: {
                    kind: "external" as const,
                    url: "https://resend.com/api-keys",
                  },
                },
              ]
            : []),
        ],
      },
      form(
        [
          {
            type: "secret_input",
            action_id: "key",
            label: credentialLabel(c.provider),
            has_value: !!(await ctx.settings.get(keyName(slot, c.provider))),
          },
          ...(needsSecret(c.provider)
            ? [
                {
                  type: "secret_input" as const,
                  action_id: "secret",
                  label: secondCredentialLabel(c.provider),
                  has_value: !!(await ctx.settings.get(
                    `${slot}_${c.provider}_secret`,
                  )),
                },
              ]
            : []),
          ...(c.provider === "ses"
            ? [
                {
                  type: "secret_input" as const,
                  action_id: "sessionToken",
                  label:
                    "AWS session token (optional; clear credentials to remove)",
                  has_value: !!(await ctx.settings.get(
                    `${slot}_ses_sessionToken`,
                  )),
                },
                {
                  type: "select" as const,
                  action_id: "sesRegion",
                  label: "SES region",
                  initial_value: c.sesRegion ?? "us-east-1",
                  options: sesRegions.map((value) => ({ label: value, value })),
                },
              ]
            : []),
          ...(isOAuth(c.provider)
            ? [
                {
                  type: "text_input" as const,
                  action_id: "clientId",
                  label: "OAuth client ID",
                  initial_value: c.clientId ?? "",
                },
                ...(c.provider === "microsoft"
                  ? [
                      {
                        type: "text_input" as const,
                        action_id: "tenant",
                        label:
                          "Microsoft tenant (UUID, common, organizations or consumers)",
                        initial_value: c.tenant ?? "common",
                      },
                    ]
                  : []),
              ]
            : []),
          ...(c.provider === "smtpcom"
            ? [
                {
                  type: "text_input" as const,
                  action_id: "channel",
                  label: "SMTP.com sender channel",
                  initial_value: c.channel ?? "",
                },
              ]
            : []),
          ...(c.provider === "mailgun" || c.provider === "sparkpost"
            ? [
                ...(c.provider === "mailgun"
                  ? [
                      {
                        type: "text_input" as const,
                        action_id: "domain",
                        label: "Mailgun sending domain",
                        initial_value: c.domain,
                      },
                    ]
                  : []),
                {
                  type: "select" as const,
                  action_id: "region",
                  label: `${p.label} region`,
                  initial_value: c.region,
                  options: [
                    { value: "us", label: "US" },
                    { value: "eu", label: "EU" },
                  ],
                },
              ]
            : []),
        ],
        "Save access & continue",
        `${prefix}access`,
      ),
      {
        type: "context",
        text: "Blank fields keep saved credentials. Access checks use saved values. A send-only key can fail a read check and still send mail.",
      },
      ...(isOAuth(c.provider)
        ? [
            section(
              "Create your own OAuth application and grant delegated send permission plus offline access. Enter its client ID, client secret and refresh token. Obtain initial consent using your provider's developer tooling; QuixMail has no hosted OAuth service. Refresh tokens stay encrypted and access tokens never reach the browser.",
            ),
          ]
        : []),
      action(
        isOAuth(c.provider)
          ? "Check OAuth token exchange"
          : "Check read-only API access",
        `${prefix}check`,
      ),
      {
        type: "actions",
        elements: [
          {
            type: "button",
            label: "Clear saved credential",
            action_id: `${prefix}clear-key`,
            style: "danger",
            confirm: {
              title: "Clear credential?",
              text: "Sending with this provider will stop until you enter a new credential.",
              confirm: "Clear",
              deny: "Keep",
            },
          },
        ],
      },
    );
  }
  if (step === 3) {
    blocks.push(
      section(
        "Use an address on your verified sending domain. The provider may reject an unverified sender. Reply-To on an individual message takes priority over this default.",
      ),
      form(
        [
          {
            type: "text_input",
            action_id: "senderName",
            label: "Sender name",
            initial_value: c.senderName,
          },
          {
            type: "text_input",
            action_id: "senderEmail",
            label: "Sender email",
            initial_value: c.senderEmail,
          },
          {
            type: "text_input",
            action_id: "replyTo",
            label: "Default Reply-To (optional)",
            initial_value: c.replyTo,
          },
        ],
        "Save sender & continue",
        `${prefix}sender`,
      ),
    );
  }
  if (step === 4) {
    blocks.push(
      section(
        `Send a clearly labeled test directly through the ${slot} provider (${p.label}). This verifies provider acceptance independently of EmDash's selected transport. No fallback is used for this test.`,
      ),
      form(
        [
          {
            type: "text_input",
            action_id: "recipient",
            label: "Test recipient",
          },
        ],
        "Send test email",
        `${prefix}test`,
      ),
      action("Continue to activation instructions", `${prefix}step`, 5),
    );
  }
  if (step === 5) {
    blocks.push(
      header("Select QuixMail in EmDash"),
      section(
        "Open Settings → Email and select QuixMail as the active transport, then use EmDash’s Send test email action to test the standard pipeline. If QuixMail is not selected, standard site emails will not use it. This plugin cannot read or change the host selection through its sandbox API.",
      ),
      section(
        "Provider acceptance means queued for processing, not delivered to an inbox. Check your mailbox and provider activity before relying on authentication emails.",
      ),
      action("Return to dashboard", "overview"),
    );
  }
  blocks.push({
    type: "actions",
    elements: [
      {
        type: "button",
        label: "Choose provider",
        action_id: `${prefix}step`,
        value: 1,
      },
      {
        type: "button",
        label: "API access",
        action_id: `${prefix}step`,
        value: 2,
      },
      { type: "button", label: "Sender", action_id: `${prefix}step`, value: 3 },
      { type: "button", label: "Test", action_id: `${prefix}step`, value: 4 },
    ],
  });
  return wrap(blocks);
}
type TestResult = { status: string; provider: string; timestamp: string };
function testSummary(last: TestResult | null | undefined) {
  return last
    ? last.status +
        " · " +
        last.provider +
        " · " +
        last.timestamp.slice(0, 16).replace("T", " ") +
        " UTC"
    : "No test recorded";
}
async function overview(ctx: Context, days = 7): Promise<BlockResponse> {
  const primary = await configuration(ctx, "primary");
  const backup = await configuration(ctx, "backup");
  let status = "Not configured";
  if (primary) {
    try {
      await readyConfig(ctx, "primary");
      status = "Ready for testing";
    } catch {
      status = "Configuration incomplete";
    }
  }
  const last = await ctx.kv.get<{
    status: string;
    provider: string;
    timestamp: string;
  }>("state:lastTest:primary");
  const backupTest = await ctx.kv.get<TestResult>("state:lastTest:backup");
  const seen = await ctx.kv.get<string>("state:lastPipelineInvocation");
  const recent = await ctx.storage.attempts!.query({
    orderBy: { timestamp: "desc" },
    limit: 5,
  });
  const errors = await ctx.storage.attempts!.query({
    where: {
      status: {
        in: [
          "Rejected",
          "Failed temporarily",
          "Failed permanently",
          "Delivery outcome unknown",
        ],
      },
    },
    orderBy: { timestamp: "desc" },
    limit: 3,
  });
  let backupStatus = "Not configured";
  if (backup) {
    try {
      await readyConfig(ctx, "backup");
      backupStatus = "Ready for independent testing";
    } catch {
      backupStatus = "Configuration incomplete";
    }
  }
  return wrap([
    {
      type: "banner",
      variant:
        status === "Ready for testing" && last?.status.includes("Accepted")
          ? "default"
          : "alert",
      title: !primary
        ? "Connect your first provider"
        : status !== "Ready for testing"
          ? "Finish primary setup"
          : !last
            ? "Test your primary provider"
            : last.status.includes("Accepted")
              ? "Primary test accepted"
              : "Review the last primary test",
      description:
        status !== "Ready for testing"
          ? "Save credentials and a verified sender in Setup & providers."
          : !last
            ? "Send a direct test before selecting QuixMail in Settings → Email."
            : last.status.includes("Accepted")
              ? "Confirm inbox receipt, select QuixMail in Settings → Email and run the site test."
              : "Check the attempt details in Logs before trying again.",
    },
    ...(await activity(ctx, days)),
    header("Connections"),
    {
      type: "fields",
      fields: [
        {
          label: "Primary provider",
          value: primary ? providers[primary.provider].label : "Not configured",
        },
        {
          label: "Backup provider",
          value: backup ? providers[backup.provider].label : "None",
        },
        {
          label: "Sender",
          value: primary?.senderEmail
            ? `${primary.senderName} <${primary.senderEmail}>`
            : "Not configured",
        },
        { label: "Configuration", value: status },
        { label: "Backup configuration", value: backupStatus },
        {
          label: "Last primary test",
          value: testSummary(last),
        },
        { label: "Last backup test", value: testSummary(backupTest) },
        { label: "Last pipeline invocation", value: seen ?? "Not observed" },
      ],
    },
    section(
      "Transport selection requires confirmation in Settings → Email. A saved configuration or successful direct test does not activate QuixMail.",
    ),
    {
      type: "actions",
      elements: [
        {
          type: "button",
          label: primary ? "Review setup" : "Start setup",
          action_id: "primary:step",
          value: 1,
        },
        {
          type: "button",
          label: "Test primary",
          action_id: "primary:step",
          value: 4,
        },
        { type: "button", label: "Check sender DNS", action_id: "diagnostics" },
      ],
    },
    header("Recent attempts"),
    logTable(
      recent.items.map((x) => ({
        ...record(x.data),
        details: {
          type: "button",
          label: "Details",
          action_id: "attempt",
          value: x.id,
        },
      })),
      undefined,
      "logs-page",
    ),
    header("Recent errors and unknown outcomes"),
    {
      type: "table",
      columns: [
        { key: "timestamp", label: "Time (UTC)" },
        { key: "provider", label: "Provider" },
        { key: "status", label: "Outcome" },
        { key: "category", label: "Category" },
        { key: "details", label: "Review", format: "element" },
      ],
      rows: errors.items.map((x) => ({
        ...record(x.data),
        details: {
          type: "button",
          label: "Details",
          action_id: "attempt",
          value: x.id,
        },
      })),
      page_action_id: "logs-page",
      empty_text: "No recent errors recorded.",
    },
    section(
      "Accepted means the provider accepted processing. It does not confirm delivery or inbox placement.",
    ),
    {
      type: "actions",
      elements: [
        {
          type: "link",
          label: "EmDash email documentation",
          target: {
            kind: "external",
            url: "https://docs.emdashcms.com/guides/email/",
          },
        },
      ],
    },
  ]);
}
function logTable(
  rows: Record<string, unknown>[],
  cursor?: string,
  actionId = "logs-page",
): Block {
  return {
    type: "table",
    columns: [
      { key: "timestamp", label: "Time (UTC)" },
      { key: "recipientDomain", label: "Recipient domain" },
      { key: "source", label: "Source" },
      { key: "provider", label: "Provider" },
      { key: "status", label: "Attempt" },
      { key: "slot", label: "Connection" },
      { key: "details", label: "Review", format: "element" },
    ],
    rows,
    next_cursor: cursor,
    page_action_id: actionId,
    empty_text:
      "No attempt metadata. Email bodies, subjects and recipient local parts are never stored.",
  };
}
const statuses = [
  "Accepted",
  "Rejected",
  "Failed temporarily",
  "Failed permanently",
  "Delivery outcome unknown",
];
async function logs(
  ctx: Context,
  filters: Record<string, unknown> = {},
  cursor?: string,
): Promise<BlockResponse> {
  const status =
    filters.status === "all" ? "" : string(filters.status ?? "", "Status", 40);
  const provider =
    filters.provider && filters.provider !== "all"
      ? providerId(filters.provider)
      : "";
  const domain = filters.domain ? domainName(filters.domain) : "";
  const days =
    filters.days && filters.days !== "all" ? period(filters.days) : 0;
  const from = days
    ? filters.from
      ? string(filters.from, "Date", 24)
      : since(days)
    : "";
  if (
    from &&
    (!Number.isFinite(Date.parse(from)) ||
      new Date(from).toISOString() !== from)
  )
    throw new InputError("Invalid date.");
  const where = {
    ...(status ? { status } : {}),
    ...(provider ? { provider } : {}),
    ...(domain ? { recipientDomain: domain } : {}),
    ...(from ? { timestamp: { gte: from } } : {}),
  };
  if (status && !statuses.includes(status))
    throw new InputError("Invalid log filter.");
  if (cursor && cursor.length > 4096) throw new InputError("Invalid cursor.");
  const result = await ctx.storage.attempts!.query({
    where,
    orderBy: { timestamp: "desc" },
    limit: 20,
    ...(cursor ? { cursor } : {}),
  });
  return wrap([
    header("Email attempt logs"),
    ...(Object.keys(where).length
      ? [action("Reset filters", "logs-page")]
      : []),
    form(
      [
        {
          type: "select",
          action_id: "status",
          label: "Attempt status",
          initial_value: status || "all",
          options: [
            { value: "all", label: "All attempts" },
            ...statuses.map((value) => ({ value, label: value })),
          ],
        },
        {
          type: "select",
          action_id: "provider",
          label: "Provider",
          initial_value: provider || "all",
          options: [
            { label: "All providers", value: "all" },
            ...providerIds.map((value) => ({
              value,
              label: providers[value].label,
            })),
          ],
        },
        {
          type: "select",
          action_id: "days",
          label: "Time range",
          initial_value: days ? String(days) : "all",
          options: [
            { label: "All retained attempts", value: "all" },
            { label: "Last 24 hours", value: "1" },
            { label: "Last 7 days", value: "7" },
            { label: "Last 30 days", value: "30" },
          ],
        },
        {
          type: "text_input",
          action_id: "domain",
          label: "Recipient domain (optional)",
          initial_value: domain,
        },
      ],
      "Apply filters",
      "logs-filter",
    ),
    logTable(
      result.items.map((x) => ({
        ...record(x.data),
        details: {
          type: "button",
          label: "Details",
          action_id: "attempt",
          value: x.id,
        },
      })),
      result.cursor
        ? JSON.stringify({
            cursor: result.cursor,
            filters: { status, provider, days, from, domain },
          })
        : undefined,
      "logs-page:all",
    ),
    section(
      "Recent errors appear as categories, never raw provider responses. A write-ahead unknown record may represent an interrupted attempt. Consult provider activity before resending.",
    ),
    form(
      [
        {
          type: "number_input",
          action_id: "days",
          label: "Retention in days (0 disables new logs)",
          initial_value: await retentionDays(ctx),
          min: 0,
          max: 30,
        },
      ],
      "Save retention",
      "retention",
    ),
    {
      type: "actions",
      elements: [
        {
          type: "button",
          label: "Clear next 1,000 records",
          action_id: "clear-logs",
          style: "danger",
          confirm: {
            title: "Delete log history?",
            text: "Permanently delete up to 1,000 oldest metadata records. Repeat if more remain. Credentials are kept.",
            confirm: "Delete",
            deny: "Cancel",
          },
        },
      ],
    },
    section(
      "Default retention is 7 days; cleanup runs on sends and the host cron scheduler. A soft 5,000-record cap also trims oldest records. Cleanup is bounded to protect the sandbox.",
    ),
  ]);
}
async function diagnostics(ctx: Context): Promise<BlockResponse> {
  const primary = await configuration(ctx, "primary");
  const backup = await configuration(ctx, "backup");
  const selected = new Set([primary?.provider, backup?.provider]);
  return wrap([
    header("DNS & sender diagnostics"),
    section(
      "Copy DNS records and the DKIM selector from your provider. These read-only checks use Cloudflare DNS over HTTPS. Presence alone cannot verify SPF authorization, DKIM signing, DMARC alignment, or deliverability.",
    ),
    form(
      [
        {
          type: "text_input",
          action_id: "domain",
          label: "Sender domain",
          initial_value: primary?.senderEmail.split("@")[1] ?? "",
        },
        {
          type: "text_input",
          action_id: "selector",
          label: "DKIM selector (optional)",
        },
      ],
      "Check public DNS",
      "dns",
    ),
    section(
      "SPF has a 10 DNS-lookup evaluation limit and must cover the envelope sender. Avoid multiple SPF policies. DKIM must match the provider’s selector and key. DMARC depends on aligned SPF or DKIM. DNS changes may take time to propagate. Provider verification status: not queried; check your provider dashboard.",
    ),
    ...providerIds
      .filter((id) => selected.has(id))
      .map((id) => ({
        type: "actions" as const,
        elements: [
          {
            type: "link" as const,
            label: `${providers[id].label} domain setup`,
            target: { kind: "external" as const, url: providers[id].docs },
          },
        ],
      })),
  ]);
}
async function page(ctx: Context, path: string): Promise<BlockResponse> {
  if (path === "/setup")
    return wrap([
      header("Setup & providers"),
      section(
        "Configure and test primary and backup independently. Returning to setup preserves credentials.",
      ),
      action("Configure primary provider", "primary:step", 1),
      action("Configure backup provider", "backup:step", 1),
      {
        type: "actions",
        elements: [
          {
            type: "button",
            label: "Disable backup",
            action_id: "disable-backup",
            confirm: {
              title: "Disable backup?",
              text: "Backup configuration will be removed. Encrypted credentials are preserved for later setup.",
              confirm: "Disable",
              deny: "Keep",
            },
          },
        ],
      },
    ]);
  if (path === "/test")
    return wrap([
      header("Send a test email"),
      action("Test primary", "primary:step", 4),
      action("Test backup", "backup:step", 4),
      section(
        "After a direct provider test, test the active EmDash transport in Settings → Email. If QuixMail is not selected there, that test will exercise a different transport.",
      ),
    ]);
  if (path === "/logs") return logs(ctx);
  if (path === "/diagnostics") return diagnostics(ctx);
  return overview(ctx);
}
export async function admin(
  route: SandboxedRouteContext,
  ctx: Context,
): Promise<BlockResponse> {
  // The host authorizes settings:manage and performs CSRF before dispatch. Require
  // a bound user too: machine tokens must not turn this into an email relay.
  if (!route.user)
    throw new Error("An authenticated administrator is required.");
  try {
    if (JSON.stringify(route.input).length > 16384)
      throw new InputError("Admin input exceeds 16 KiB.");
    const input = record(route.input);
    if (input.type === "page_load")
      return await page(ctx, string(input.page, "Page", 80));
    if (input.type !== "block_action" && input.type !== "form_submit")
      throw new InputError("Unsupported interaction.");
    const id = string(input.action_id, "Action", 100);
    const values = input.type === "form_submit" ? record(input.values) : {};
    if (id === "overview") return overview(ctx);
    if (id === "activity") return await overview(ctx, period(input.value));
    if (id === "disable-backup") {
      await ctx.settings.delete("backup");
      await ctx.kv.delete("state:lastTest:backup");
      return page(ctx, "/setup");
    }
    if (id === "attempt") {
      const data = await ctx.storage.attempts!.get(
        string(input.value, "Attempt ID", 100),
      );
      if (!data) throw new InputError("This attempt is no longer in the log.");
      const row = record(data);
      const reason =
        typeof row.category === "string" &&
        Object.hasOwn(guidance, row.category)
          ? guidance[row.category as keyof typeof guidance]
          : guidance.unknown;
      return wrap([
        header("Attempt details"),
        {
          type: "banner",
          variant: row.status === "Accepted" ? "default" : "alert",
          title: String(row.status),
          description:
            row.status === "Accepted"
              ? "Check the provider’s activity log for delivery or bounce information."
              : reason,
        },
        {
          type: "fields",
          fields: Object.entries({
            timestamp: "Time (UTC)",
            provider: "Provider",
            slot: "Connection",
            source: "Source",
            recipientDomain: "Recipient domain",
            recipientCount: "Recipients",
            category: "Error category",
            code: "HTTP status",
            messageId: "Provider ID",
            correlationId: "Related attempt group",
            fallbackAttempted: "Automatic backup",
            finalOutcome: "Final outcome",
          }).map(([key, label]) => ({ label, value: String(row[key] ?? "—") })),
        },
        ...(row.fallbackAttempted
          ? [
              section(
                "The primary and backup share a group ID. Review both before resending.",
              ),
            ]
          : []),
        action("View all logs", "logs-page"),
      ]);
    }
    if (id === "logs-filter") return await logs(ctx, values);
    if (id === "logs-page" || id === "logs-page:all") {
      if (!input.value) return await logs(ctx);
      const encoded = string(record(input.value).cursor, "Page cursor", 5000);
      let decoded;
      try {
        decoded = record(JSON.parse(encoded));
      } catch {
        throw new InputError("Invalid log page. Reopen Logs to restart.");
      }
      return await logs(
        ctx,
        record(decoded.filters),
        string(decoded.cursor, "Page cursor", 4096),
      );
    }
    if (id === "retention") {
      const n = values.days;
      if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 30)
        throw new InputError("Retention must be a whole number from 0 to 30.");
      await ctx.settings.set("retentionDays", n);
      await prune(ctx, 10);
      return logs(ctx);
    }
    if (id === "clear-logs") {
      await prune(ctx, 10, true);
      return logs(ctx);
    }
    if (id === "dns") {
      await throttle(ctx, "dns");
      const results = await diagnose(
        ctx,
        string(values.domain, "Domain"),
        string(values.selector ?? "", "Selector", 253),
      );
      return wrap([
        header("DNS observations"),
        ...results.map((x) =>
          section(
            x.check +
              " · " +
              x.result +
              " " +
              (x.result.includes("unavailable") ||
              x.result.startsWith("Record present")
                ? ""
                : x.check === "SPF"
                  ? "Compare your existing SPF policy with the provider’s required entries. Keep a single policy."
                  : x.check === "DKIM"
                    ? "Check the selector and copy the provider’s exact DNS name and value."
                    : "Review the TXT policy at _dmarc on the sending domain."),
          ),
        ),
        ...(!values.selector
          ? [
              section(
                "DKIM was skipped. Enter your provider’s selector to include it.",
              ),
            ]
          : []),
        section(
          "Verified sender domain: not confirmed. Review the provider dashboard. DNS propagation and record correctness require additional checks.",
        ),
        action("Run another check", "diagnostics"),
      ]);
    }
    if (id === "diagnostics") return diagnostics(ctx);
    const [slotRaw, operation] = id.split(":");
    const slot = slotId(slotRaw);
    const old = (await configuration(ctx, slot)) ?? { ...emptyConfig };
    if (operation === "step") {
      const n = input.value;
      if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 5)
        throw new InputError("Invalid setup step.");
      return await wizard(ctx, slot, n);
    }
    if (operation === "provider") {
      const provider = providerId(values.provider);
      await ctx.settings.set(slot, { ...old, provider });
      await ctx.kv.delete(`state:lastTest:${slot}`);
      return await wizard(ctx, slot, 2);
    }
    if (operation === "clear-key") {
      await ctx.settings.delete(keyName(slot, old.provider));
      if (needsSecret(old.provider))
        await ctx.settings.delete(`${slot}_${old.provider}_secret`);
      if (old.provider === "ses")
        await ctx.settings.delete(`${slot}_ses_sessionToken`);
      await ctx.kv.delete(`state:lastTest:${slot}`);
      return await wizard(ctx, slot, 2);
    }
    if (operation === "access") {
      const key = string(values.key ?? "", "API credential", 4096);
      if (key && !/^[\x21-\x7e]+$/.test(key))
        throw new InputError(
          "API credential must contain printable ASCII without spaces.",
        );
      let c: Configuration = old;
      if (old.provider === "mailgun" || old.provider === "sparkpost") {
        if (values.region !== "us" && values.region !== "eu")
          throw new InputError("Select a US or EU region.");
        c = {
          ...old,
          domain:
            old.provider === "mailgun" ? domainName(values.domain) : old.domain,
          region: values.region,
        };
      }
      if (isOAuth(old.provider))
        c = {
          ...c,
          clientId: string(values.clientId, "OAuth client ID"),
          ...(old.provider === "microsoft"
            ? { tenant: string(values.tenant, "Tenant", 100) }
            : {}),
        };
      if (old.provider === "smtpcom")
        c = { ...c, channel: string(values.channel, "Sender channel", 100) };
      if (old.provider === "ses")
        c = { ...c, sesRegion: string(values.sesRegion, "SES region", 40) };
      validateProviderOptions(c);
      const secret = needsSecret(old.provider)
        ? string(values.secret ?? "", "Secret credential", 4096)
        : "";
      const sessionToken =
        old.provider === "ses"
          ? string(values.sessionToken ?? "", "Session token", 4096)
          : "";
      if (
        [secret, sessionToken].some(
          (value) => value && !/^[\x21-\x7e]+$/.test(value),
        )
      )
        throw new InputError(
          "Credentials must contain printable ASCII without spaces.",
        );
      if (
        needsSecret(old.provider) &&
        !secret &&
        !(await ctx.settings.get(`${slot}_${old.provider}_secret`))
      )
        throw new InputError("Enter the second secret credential.");
      if (!key && !(await ctx.settings.get(keyName(slot, old.provider))))
        throw new InputError("Enter an API credential.");
      if (secret)
        await ctx.settings.set(`${slot}_${old.provider}_secret`, secret);
      if (sessionToken)
        await ctx.settings.set(`${slot}_ses_sessionToken`, sessionToken);
      if (key) await ctx.settings.set(keyName(slot, old.provider), key);
      await ctx.settings.set(slot, c);
      await ctx.kv.delete(`state:lastTest:${slot}`);
      return await wizard(ctx, slot, 3);
    }
    if (operation === "sender") {
      const c = {
        ...old,
        senderEmail: address(values.senderEmail, "Sender email"),
        senderName: string(values.senderName ?? "", "Sender name", 100),
        replyTo: values.replyTo ? address(values.replyTo, "Reply-To") : "",
      };
      await ctx.settings.set(slot, c);
      await ctx.kv.delete(`state:lastTest:${slot}`);
      return await wizard(ctx, slot, 4);
    }
    if (operation === "check") {
      await throttle(ctx);
      const key = await ctx.settings.get<string>(keyName(slot, old.provider));
      if (!key)
        throw new InputError("Save an API credential before checking access.");
      const message = await checkAccess(ctx, {
        ...old,
        key,
        slot,
        secret:
          (await ctx.settings.get<string>(`${slot}_${old.provider}_secret`)) ??
          undefined,
        sessionToken:
          (await ctx.settings.get<string>(
            `${slot}_${old.provider}_sessionToken`,
          )) ?? undefined,
      });
      const response = await wizard(ctx, slot, 2);
      response.blocks.splice(2, 0, section(message));
      return response;
    }
    if (operation === "test") {
      const recipient = address(values.recipient, "Test recipient");
      await readyConfig(ctx, slot);
      await throttle(ctx);
      const result = await deliver(
        ctx,
        {
          source: "quixmail-test",
          message: {
            to: recipient,
            subject: "QuixMail test email",
            text: "This is a QuixMail test email. Provider acceptance does not guarantee inbox delivery.",
            html: "<p>This is a <strong>QuixMail test email</strong>.</p><p>Provider acceptance does not guarantee inbox delivery.</p>",
          },
        },
        slot,
      );
      await ctx.kv.set(`state:lastTest:${slot}`, {
        status:
          result.status === "Accepted"
            ? "Test succeeded — Accepted"
            : "Test failed — " + result.status,
        provider: old.provider,
        timestamp: new Date().toISOString(),
      });
      const response = await wizard(ctx, slot, 4);
      response.blocks.splice(2, 0, {
        type: "banner",
        variant: result.status === "Accepted" ? "default" : "alert",
        title: `${providers[old.provider].label}: ${result.status}`,
        description:
          result.status === "Accepted"
            ? "Accepted for processing. Check your mailbox and provider activity."
            : guidance[result.category ?? "unknown"],
      });
      return response;
    }
    throw new InputError("Unknown action.");
  } catch (error) {
    return wrap([
      {
        type: "banner",
        variant: "error",
        title: "Action could not complete",
        description:
          error instanceof InputError
            ? error.message
            : error instanceof Error && error.message.startsWith("Please wait")
              ? error.message
              : "Check configuration, encryption-key availability, storage and network permissions. No raw provider details are exposed.",
      },
      action("Return to dashboard", "overview"),
    ]);
  }
}
