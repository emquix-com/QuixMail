import { defineConfig } from "vitest/config";
const modules: Record<string, string> = {
  "virtual:emdash/config": "export default {};",
  "virtual:emdash/object-cache":
    "export const createObjectCacheBackend = null;",
  "virtual:emdash/wait-until": "export const waitUntil = undefined;",
  "virtual:emdash/scheduler": "export const createScheduler = null;",
  "virtual:emdash/env": "export const env = undefined;",
  "virtual:emdash/build": "export const buildTime=0;",
};
export default defineConfig({
  plugins: [
    {
      name: "emdash-test-host-bindings",
      resolveId(id) {
        return id in modules ? "\0" + id : null;
      },
      load(id) {
        return id.startsWith("\0") ? modules[id.slice(1)] : null;
      },
    },
  ],
  test: {
    include: ["tests/**/*.node.test.ts"],
    testTimeout: 60000,
    hookTimeout: 60000,
    server: { deps: { inline: ["emdash"] } },
  },
});
