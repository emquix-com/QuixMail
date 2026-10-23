import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
export default defineConfig({
  root: "dev/ui",
  plugins: [tailwindcss()],
  server: {
    host: "127.0.0.1",
    port: 4173,
    fs: { allow: [fileURLToPath(new URL("../..", import.meta.url))] },
  },
});
