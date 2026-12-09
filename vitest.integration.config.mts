import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Integration tests against a real Postgres (TEST_DATABASE_URL, an admin URL;
// each run creates and drops its own database). Run with `pnpm test:integration`.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: { include: ["tests/integration/**/*.test.ts"], environment: "node", testTimeout: 30_000, hookTimeout: 60_000 },
});
