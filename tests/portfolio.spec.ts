import { test, expect, type Page } from "@playwright/test";

// Made-up numbers: these tests never call the real tracker
const VISITS = [["ID", 40], ["NZ", 12], ["AU", 9], ["US", 5], ["SG", 2], ["DE", 1]] as const;

async function openWith(page: Page, count: number, path = "/") {
    const countries = VISITS.slice(0, count).map(([country, visitors]) => ({ country, visitors, views: visitors * 2 }));
    await page.route("https://portfolio-tracker.*/**", (route) =>
        route.fulfill({ json: { countries }, headers: { "Access-Control-Allow-Origin": "*" } }));
    const answered = page.waitForResponse("**/countries");
    await page.goto(path);
    await answered;
}

test("the portfolio links to the visitor page", async ({ page }) => {
    await openWith(page, 6);
    await page.getByRole("link", { name: "69 visitors from 6 countries See the map" }).click();
    await expect(page.getByRole("heading", { name: "Who visited my portfolio?" })).toBeVisible();
    await page.getByRole("link", { name: "Back to portfolio" }).click();
    await expect(page.locator("#contact")).toBeInViewport();
});

test("the link says 1 country when there is only one", async ({ page }) => {
    await openWith(page, 1);
    await expect(page.locator("#visitor-link")).toContainText("40 visitors from 1 country");
});

test("the link stays hidden with no visitors", async ({ page }) => {
    await openWith(page, 0);
    await expect(page.locator("#visitor-link")).toBeHidden();
});

test("the visitor page shows the totals, the map and every country", async ({ page }) => {
    await openWith(page, 6, "/visitors/");
    await expect(page.locator(".totals dd")).toHaveText(["69", "6", "138"]);
    await expect(page.locator(".countries li")).toHaveText([
        "Indonesia40", "New Zealand12", "Australia9", "United States5", "Singapore2", "Germany1",
    ]);
    await expect(page.locator("path.visited")).not.toHaveCount(0);
    await page.locator('path[data-cc="AU"]').hover();
    await expect(page.locator(".map-tip")).toHaveText("Australia: 9 visitors");
});

test("the visitor page says so when the counter can't be reached", async ({ page }) => {
    await page.route("https://portfolio-tracker.*/**", (route) => route.abort());
    await page.goto("/visitors/");
    await expect(page.getByRole("status")).toHaveText("The map can't load right now. Please try again later.");
});

for (const [old, short] of [
    ["/index.html#contact", "/#contact"],
    ["/visitors/index.html", "/visitors/"],
    ["/bug-hunt/index.html?fixed=1", "/bug-hunt/?fixed=1"],
]) {
    test(`the old link ${old} shows the short address`, async ({ page, baseURL }) => {
        await page.route("https://portfolio-tracker.*/**", (route) => route.abort());
        await page.goto(old);
        await expect(page).toHaveURL(baseURL + short);
    });
}

test("the Buggy Mart card opens the game", async ({ page }) => {
    await openWith(page, 0);
    await page.locator(".row", { hasText: "Buggy Mart" }).hover();
    await page.getByRole("link", { name: "Play Buggy Mart" }).click();
    await expect(page.getByRole("button", { name: "Enter the shop" })).toBeVisible();
});

// Serve the local files under the live address, because only live visits are counted.
// Returns the list of visits the page sends; `online` decides if the tracker answers.
async function goLive(page: Page, online: () => boolean = () => true) {
    const hits: { path: string; event: string; isNew: boolean }[] = [];
    await page.route("https://21ezza.github.io/ezananda-portfolio/**", async (route) => {
        const file = new URL(route.request().url()).pathname.replace("/ezananda-portfolio/", "/");
        await route.fulfill({ path: `.${decodeURIComponent(file)}${file.endsWith("/") ? "index.html" : ""}` });
    });
    await page.route("https://portfolio-tracker.*/**", (route) => {
        if (route.request().url().endsWith("/hit")) hits.push(route.request().postDataJSON());
        if (!online()) return route.abort();
        return route.fulfill({ json: { countries: [] }, headers: { "Access-Control-Allow-Origin": "*" } });
    });
    return hits;
}

const LIVE = "https://21ezza.github.io/ezananda-portfolio/";

for (const path of ["", "bug-hunt/", "visitors/"]) {
    test(`a visit to /${path} on the live site is counted once`, async ({ page }) => {
        const hits = await goLive(page);
        await page.goto(LIVE + path);
        await expect.poll(() => hits).toEqual([{ path: `/ezananda-portfolio/${path}`, event: "view", isNew: true }]);
        await expect.poll(() => page.evaluate(() => localStorage.getItem("visited-view"))).not.toBeNull();
        await page.reload();
        await expect.poll(() => hits.map((hit) => hit.isNew)).toEqual([true, false]);
    });
}

test("a visitor whose first visit was blocked still counts later", async ({ page }) => {
    let online = false;
    const hits = await goLive(page, () => online);
    await page.goto(LIVE);
    await expect.poll(() => hits.length).toBe(1);
    online = true;
    await page.reload();
    await expect.poll(() => hits.map((hit) => hit.isNew)).toEqual([true, true]);
});
