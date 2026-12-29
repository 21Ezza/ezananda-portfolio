import { test, expect, type Page } from "@playwright/test";

// Made-up numbers: these tests never call the real tracker
const VISITS = [["ID", 40], ["NZ", 12], ["AU", 9], ["US", 5], ["SG", 2], ["DE", 1]] as const;

async function openWith(page: Page, count: number) {
    const countries = VISITS.slice(0, count).map(([country, visitors]) => ({ country, visitors }));
    await page.route("https://portfolio-tracker.*/**", (route) =>
        route.fulfill({ json: { countries }, headers: { "Access-Control-Allow-Origin": "*" } }));
    const answered = page.waitForResponse("**/countries");
    await page.goto("/");
    await answered;
}

test("the map shows visitors for each country", async ({ page }) => {
    await openWith(page, 6);
    await expect(page.getByRole("heading", { name: "69 visitors from 6 countries" })).toBeVisible();
    await expect(page.locator("#visitor-map path.visited")).not.toHaveCount(0);
    await page.locator('#visitor-map path[data-cc="AU"]').hover();
    await expect(page.locator(".visitor-map-tip")).toHaveText("Australia: 9 visitors");
});

test("the map stays hidden with fewer than 5 countries", async ({ page }) => {
    await openWith(page, 4);
    await expect(page.locator("#visitor-map")).toBeHidden();
});

test("the Buggy Mart card opens the game", async ({ page }) => {
    await openWith(page, 0);
    await page.locator(".row", { hasText: "Buggy Mart" }).hover();
    await page.getByRole("link", { name: "Play Buggy Mart" }).click();
    await expect(page.getByRole("button", { name: "Enter the shop" })).toBeVisible();
});

// Serve the local files under the live address, because only live visits are counted.
// Returns the list of visits the page sends; `online` decides if the tracker answers.
async function goLive(page: Page, baseURL: string, online: () => boolean = () => true) {
    const hits: { path: string; event: string; isNew: boolean }[] = [];
    await page.route("https://21ezza.github.io/ezananda-portfolio/**", async (route) => {
        const file = new URL(route.request().url()).pathname.replace("/ezananda-portfolio/", "/");
        await route.fulfill({ response: await route.fetch({ url: `${baseURL}${file}` }) });
    });
    await page.route("https://portfolio-tracker.*/**", (route) => {
        if (route.request().url().endsWith("/hit")) hits.push(route.request().postDataJSON());
        if (!online()) return route.abort();
        return route.fulfill({ json: { countries: [] }, headers: { "Access-Control-Allow-Origin": "*" } });
    });
    return hits;
}

const LIVE = "https://21ezza.github.io/ezananda-portfolio/";

for (const path of ["", "bug-hunt/index.html"]) {
    test(`a visit to /${path} on the live site is counted once`, async ({ page, baseURL }) => {
        const hits = await goLive(page, baseURL!);
        await page.goto(LIVE + path);
        await expect.poll(() => hits).toEqual([{ path: `/ezananda-portfolio/${path}`, event: "view", isNew: true }]);
        await expect.poll(() => page.evaluate(() => localStorage.getItem("visited-view"))).not.toBeNull();
        await page.reload();
        await expect.poll(() => hits.map((hit) => hit.isNew)).toEqual([true, false]);
    });
}

test("a visitor whose first visit was blocked still counts later", async ({ page, baseURL }) => {
    let online = false;
    const hits = await goLive(page, baseURL!, () => online);
    await page.goto(LIVE);
    await expect.poll(() => hits.length).toBe(1);
    online = true;
    await page.reload();
    await expect.poll(() => hits.map((hit) => hit.isNew)).toEqual([true, true]);
});
