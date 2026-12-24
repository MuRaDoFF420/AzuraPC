import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";
const check=process.env.AZURA_CHECK_COPY;
if(check && !/^check-completion-[A-Za-z0-9]{6}$/.test(check)) throw Error("Invalid test copy");

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: process.env.TEST_BROWSER_URL ?? "http://127.0.0.1:3000",
    browserName: "chromium",
    // CI uses Playwright's managed browser; local disposable validation may opt into an installed Chrome.
    launchOptions: { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH },
    trace: check?"off":"retain-on-failure",
  },
  projects: [
    {
      name: "mobile",
      testIgnore: ["**/auth-flow.spec.ts"],
      use: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true },
    },
    {
      name: "tablet",
      testIgnore: ["**/auth-flow.spec.ts"],
      use: { viewport: { width: 768, height: 1024 } },
    },
    { name: "desktop", use: { viewport: { width: 1440, height: 1000 } } },
  ],
  webServer: {
    ...(check?{cwd:resolve("../.releases",check),env:{TEST_DATABASE_URL:"",TEST_RUNTIME_DATABASE_URL:"",MIGRATION_DATABASE_URL:""}}:{}),
    command: `npm run start -- --hostname 127.0.0.1 --port ${process.env.TEST_BROWSER_URL ? new URL(process.env.TEST_BROWSER_URL).port : "3000"}`,
    url: process.env.TEST_BROWSER_URL ?? "http://127.0.0.1:3000",
    reuseExistingServer: false,
    timeout: 60000,
  },
});
