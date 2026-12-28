import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

/*
 * Every bug test runs twice (see playwright.config.ts):
 *   fixed: the bugs are switched off, so each test must pass.
 *   buggy: the bugs are on, so each test must FAIL. That proves it really catches its bug.
 */

async function addToCart(page: Page, product: string, times = 1) {
    for (let i = 0; i < times; i++) {
        await page.getByRole("button", { name: `Add ${product} to cart` }).click();
    }
}

async function applyCode(page: Page, code: string) {
    await page.getByLabel("Discount code").fill(code);
    await page.getByRole("button", { name: "Apply" }).click();
}

async function fillCheckout(page: Page, name: string, email: string) {
    await page.getByTestId("checkout-button").click();
    await page.getByLabel("Name", { exact: true }).fill(name);
    await page.getByLabel("Email").fill(email);
}

test.describe("Buggy Mart shop", () => {
    test.beforeEach(async ({ page }, testInfo) => {
        const buggy = testInfo.project.name === "buggy";
        await page.goto(buggy ? "/bug-hunt/" : "/bug-hunt/?fixed=1");
        if (buggy) await page.getByRole("button", { name: "Enter the shop" }).click();
        await expect(page.getByRole("heading", { name: "Buggy Mart", exact: true })).toBeVisible();
        test.fail(buggy, "The bug is switched on, so this test has to fail");
    });

    test("1: checkout button is spelled correctly", async ({ page }) => {
        await addToCart(page, "Debug Mug");
        await expect(page.getByTestId("checkout-button")).toHaveText("Checkout");
    });

    test("2: cart badge counts every item", async ({ page }) => {
        await addToCart(page, "Debug Mug", 3);
        await expect(page.getByTestId("cart-badge")).toHaveText("3");
    });

    test("3: quantity stops at 1", async ({ page }) => {
        await addToCart(page, "Debug Mug");
        await page.getByRole("button", { name: "Decrease Debug Mug" }).click();
        await expect(page.getByTestId("quantity")).toHaveText("1");
    });

    test("4: products sort by price as numbers", async ({ page }) => {
        await page.getByTestId("sort").selectOption("price-asc");
        await expect(page.getByTestId("product-price"))
            .toHaveText(["$9.00", "$16.00", "$25.00", "$100.00"]);
    });

    test("5: remove deletes the clicked item", async ({ page }) => {
        await addToCart(page, "Rubber Duck");
        await addToCart(page, "Debug Mug");
        await page.getByRole("button", { name: "Remove Rubber Duck" }).click();
        await expect(page.getByTestId("cart-item-name")).toHaveText(["Debug Mug"]);
    });

    test("6: discount code works once", async ({ page }) => {
        await addToCart(page, "Clicky Keyboard");
        await applyCode(page, "QA10");
        await applyCode(page, "QA10");
        await expect(page.getByTestId("discount")).toHaveText("-$10.00");
    });

    test("7: incomplete email is rejected", async ({ page }) => {
        await addToCart(page, "Debug Mug");
        await fillCheckout(page, "Test Customer", "abc@");
        await page.getByRole("button", { name: "Place order" }).click();
        await expect(page.getByTestId("email-error")).toBeVisible();
    });

    test("8: shipping is free at exactly $50.00", async ({ page }) => {
        await addToCart(page, "Debug Mug", 2);
        await expect(page.getByTestId("subtotal")).toHaveText("$50.00");
        await expect(page.getByTestId("shipping")).toHaveText("Free");
    });

    test("9: total adds up with 3 items", async ({ page }) => {
        await addToCart(page, "Rubber Duck", 3);
        await expect(page.getByTestId("total")).toHaveText("$32.00");
    });

    test("10: double click places one order", async ({ page }) => {
        await addToCart(page, "Debug Mug");
        await fillCheckout(page, "Test Customer", "test@example.com");
        await page.getByRole("button", { name: "Place order" }).dblclick();
        await expect(page.getByTestId("order-status")).toContainText("Thank you");
        await expect(page.getByTestId("order")).toHaveCount(1);
    });
});

test.describe("Buggy Mart game", () => {
    test.beforeEach(async ({ page }, testInfo) => {
        test.skip(testInfo.project.name === "fixed", "The game only runs on the buggy shop");
        await page.goto("/bug-hunt/");
    });

    async function report(page: Page, spot: string, answer: string) {
        await page.getByRole("button", { name: "Report bug" }).click();
        await page.locator(`[data-spot="${spot}"]`).first().click();
        await page.getByRole("button", { name: answer }).click();
    }

    const closeReport = (page: Page) => page.getByRole("button", { name: "Close report" }).click();

    test("all 10 bugs can be reported and give a perfect score", async ({ page }) => {
        await page.getByRole("button", { name: "Enter the shop" }).click();
        await addToCart(page, "Debug Mug");

        const answers: [string, string][] = [
            ["checkout-button", "The text is wrong"],
            ["badge", "It shows the wrong number of items"],
            ["quantity", "It can go below 1"],
            ["sort", "Sorting by price is wrong"],
            ["remove", "It removes the wrong item"],
            ["discount", "The code can be used more than once"],
            ["shipping", "It is charged when it should be free"],
            ["total", "It does not add up exactly"],
        ];
        for (const [spot, answer] of answers) {
            await report(page, spot, answer);
            await expect(page.getByRole("dialog")).toContainText("Bug found");
            await closeReport(page);
        }

        await page.getByTestId("checkout-button").click();
        await report(page, "email-field", "It accepts an invalid address");
        await closeReport(page);
        await report(page, "place-order", "It can place the same order twice");
        await closeReport(page);

        await expect(page.getByRole("heading", { name: "You found 10 of 10 bugs" })).toBeVisible();
    });

    test("reporting does not use the shop, and two wrong answers unlock a hint", async ({ page }) => {
        await page.getByRole("button", { name: "Enter the shop" }).click();
        await addToCart(page, "Debug Mug");
        await expect(page.getByRole("button", { name: "Hint" })).toBeHidden();
        await report(page, "remove", "It does nothing");
        await expect(page.getByTestId("cart-item-name")).toHaveCount(1);
        await report(page, "total", "The discount is ignored");
        await page.getByRole("button", { name: "Hint" }).click();
        await expect(page.getByTestId("message")).toContainText("Hint (Easy)");
        await expect(page.getByTestId("level-easy")).toHaveText("Easy 0/3");
    });

    test("progress is saved, and finishing early shows what was missed", async ({ page }) => {
        await page.getByRole("button", { name: "Enter the shop" }).click();
        await report(page, "sort", "Sorting by price is wrong");
        await closeReport(page);
        await page.reload();
        await expect(page.locator("#street .window.lit")).toHaveCount(1);
        await page.getByRole("button", { name: "Continue (1 of 10 found)" }).click();
        await expect(page.getByTestId("level-medium")).toHaveText("Medium 1/4");
        await expect(page.getByRole("button", { name: "Open report: Price sort" })).toBeVisible();
        await page.getByRole("button", { name: "Finish" }).click();
        await expect(page.getByRole("heading", { name: "You found 1 of 10 bugs" })).toBeVisible();
        await expect(page.getByText("Missed", { exact: true })).toHaveCount(9);
    });

    test("a bug can be reported with only the keyboard", async ({ page }) => {
        await page.getByRole("button", { name: "Enter the shop" }).press("Enter");
        await page.getByRole("button", { name: "Report bug" }).press("Enter");
        await page.locator('[data-spot="sort"]').press("Enter");
        await page.getByRole("button", { name: "Sorting by price is wrong" }).press("Enter");
        await expect(page.getByRole("dialog")).toContainText("Price sort compares text");
    });

    test("the answers page shows the same test code that runs here", async ({ page }) => {
        await page.getByRole("button", { name: "Show me the answers" }).click();
        await expect(page.getByTestId("result")).toHaveCount(10);
        const flat = (text: string) => text.replace(/\s+/g, " ").trim();
        const source = flat(readFileSync(__filename, "utf8"));
        for (const shown of await page.locator("#results-list code").allTextContents()) {
            expect(source).toContain(flat(shown));
        }
    });
});
