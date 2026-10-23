import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    exclude: ["tests/**/*.sandbox.test.ts", "tests/**/*.node.test.ts"],
    testTimeout: 20000,
  },
});
