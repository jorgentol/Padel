import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      include: ["src/domain/**"],
      // Domain logic must stay fully tested (CLAUDE.md).
      thresholds: { lines: 100, functions: 100, statements: 100, branches: 95 },
    },
  },
});
