import { defineConfig } from "@playwright/test";

// E2E runs the real app against a throwaway SQL Server (docker locally, a
// service container in CI). Auth is Azure Easy Auth in prod; here we send the
// same x-ms-client-principal header Easy Auth would inject.
const sqlEnv = {
  SQL_SERVER: process.env.SQL_SERVER || "localhost",
  SQL_PORT: process.env.SQL_PORT || "14333",
  SQL_USER: process.env.SQL_USER || "sa",
  SQL_PASSWORD: process.env.SQL_PASSWORD || "E2e-Local-Only-1",
  SQL_DATABASE: "billing_e2e",
};

const principal = Buffer.from(JSON.stringify({ claims: [
  { typ: "oid", val: "e2e-user" }, { typ: "name", val: "E2E Admin" },
  { typ: "preferred_username", val: "e2e@example.test" }, { typ: "roles", val: "Billing.Admin" },
] })).toString("base64");

const port = 3100;
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  timeout: 60_000,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${port}`, extraHTTPHeaders: { "x-ms-client-principal": principal }, trace: "retain-on-failure" },
  webServer: {
    command: `node e2e/reset-db.mjs && npx next start -p ${port}`,
    url: `http://localhost:${port}/api/health`,
    timeout: 120_000,
    reuseExistingServer: !process.env.CI,
    env: { ...sqlEnv, RUN_BILLING_MIGRATIONS: "1", ENFORCE_BILLING_ROLES: "1" },
  },
});
