import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: { alias: { "server-only": at("./tests/empty.ts"), "@": at("./src") } },
  test: {
    include: ["tests/**/*.test.ts"],
    exclude: process.env.LIVE_AI ? [] : ["tests/live/**"],
    silent: false,
    testTimeout: 10_000,
  },
});
