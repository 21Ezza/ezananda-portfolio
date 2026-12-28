import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;

export default defineConfig({
    testDir: "./tests",
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
    expect: { timeout: 3000 },
    use: {
        baseURL: `http://127.0.0.1:${PORT}`,
        trace: "retain-on-failure",
    },
    projects: [
        { name: "site", testMatch: "portfolio.spec.ts", use: { ...devices["Desktop Chrome"] } },
        { name: "fixed", testMatch: "bug-hunt.spec.ts", use: { ...devices["Desktop Chrome"] } },
        { name: "buggy", testMatch: "bug-hunt.spec.ts", use: { ...devices["Desktop Chrome"] } },
    ],
    webServer: {
        command: `npx http-server . -a 127.0.0.1 -p ${PORT} -c-1 --silent`,
        url: `http://127.0.0.1:${PORT}/bug-hunt/`,
        reuseExistingServer: !process.env.CI,
    },
});
