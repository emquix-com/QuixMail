import type { SandboxedPlugin } from "emdash/plugin";
import { admin } from "./admin.js";
import { deliverHook } from "./transport.js";
import { prune } from "./logging.js";
const plugin = {
  hooks: {
    "email:deliver": {
      exclusive: true,
      timeout: 30000,
      errorPolicy: "abort",
      handler: deliverHook,
    },
    "plugin:install": async (_event, ctx) => {
      await ctx.cron?.schedule("retention", { schedule: "0 * * * *" });
    },
    "plugin:activate": async (_event, ctx) => {
      await ctx.cron?.schedule("retention", { schedule: "0 * * * *" });
    },
    "plugin:deactivate": async (_event, ctx) => {
      await ctx.cron?.cancel("retention");
    },
    cron: async (event, ctx) => {
      if (event.name === "retention") await prune(ctx, 10);
    },
  },
  routes: {
    admin: {
      public: false,
      permission: "settings:manage",
      methods: ["POST"],
      handler: admin,
    },
  },
} satisfies SandboxedPlugin;
export default plugin;
