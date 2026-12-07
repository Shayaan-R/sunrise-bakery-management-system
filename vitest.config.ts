import path from "path";
import { defineConfig } from "vitest/config";

// The business-rule tests run against a separate database (sbms_test), never the working data.
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? "mysql://sbms:sbms@localhost:3306/sbms_test";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: "tests/setup.ts",
    fileParallelism: false,
    testTimeout: 30000,
    env: { DATABASE_URL: TEST_DATABASE_URL, SESSION_SECRET: "test-secret-test-secret-test-secret-1234" },
  },
});
