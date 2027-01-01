// Real AI answers for invented people. Example: npm run test:ai nurse-germany
import { spawnSync } from "node:child_process";

spawnSync(process.execPath, ["node_modules/vitest/vitest.mjs", "run", "tests/live"], {
  stdio: "inherit",
  env: { ...process.env, LIVE_AI: process.argv[2] ?? "all" },
});
