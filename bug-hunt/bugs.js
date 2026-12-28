/* The 10 bugs: their reports, hints and the test that catches each one.
   The `test` text is shown to visitors. A test in tests/bug-hunt.spec.ts checks that it
   matches the real test code, so the two can't drift apart. */

const BUGS = [
    {
        id: 1, level: "Easy", severity: "Minor", title: "Checkout button is misspelled",
        hint: "Read every button in the cart slowly.",
        steps: ["Add any product to the cart.", "Look at the main button under the total."],
        expected: "The button says \"Checkout\".",
        actual: "The button says \"Chekout\".",
        test: `await addToCart(page, "Debug Mug");
await expect(page.getByTestId("checkout-button")).toHaveText("Checkout");`,
    },
    {
        id: 2, level: "Easy", severity: "Minor", title: "Cart badge counts products, not items",
        hint: "Add the same product a few times and watch the top of the shop.",
        steps: ["Add the Debug Mug to the cart 3 times.", "Look at the number beside \"Cart\"."],
        expected: "The badge shows 3.",
        actual: "The badge shows 1.",
        test: `await addToCart(page, "Debug Mug", 3);
await expect(page.getByTestId("cart-badge")).toHaveText("3");`,
    },
    {
        id: 3, level: "Easy", severity: "Critical", title: "Quantity can go below 1",
        hint: "How low can you go with the minus button?",
        steps: ["Add the Debug Mug to the cart.", "Click the minus button twice."],
        expected: "The quantity stops at 1.",
        actual: "The quantity goes to 0, then -1, and the subtotal turns negative.",
        test: `await addToCart(page, "Debug Mug");
await page.getByRole("button", { name: "Decrease Debug Mug" }).click();
await expect(page.getByTestId("quantity")).toHaveText("1");`,
    },
    {
        id: 4, level: "Medium", severity: "Major", title: "Price sort compares text, not numbers",
        hint: "Sort the products by price. Is the first one really the cheapest?",
        steps: ["Set \"Sort by\" to \"Price: low to high\"."],
        expected: "$9.00, $16.00, $25.00, $100.00.",
        actual: "$100.00 comes first and $9.00 comes last.",
        test: `await page.getByTestId("sort").selectOption("price-asc");
await expect(page.getByTestId("product-price"))
    .toHaveText(["$9.00", "$16.00", "$25.00", "$100.00"]);`,
    },
    {
        id: 5, level: "Medium", severity: "Major", title: "Remove deletes the wrong item",
        hint: "Put two different products in the cart, then remove the first one.",
        steps: ["Add the Rubber Duck.", "Add the Debug Mug.", "Click \"Remove\" on the Rubber Duck."],
        expected: "The Rubber Duck is removed and the Debug Mug stays.",
        actual: "The Debug Mug is removed. The last item always goes, whichever one you click.",
        test: `await addToCart(page, "Rubber Duck");
await addToCart(page, "Debug Mug");
await page.getByRole("button", { name: "Remove Rubber Duck" }).click();
await expect(page.getByTestId("cart-item-name")).toHaveText(["Debug Mug"]);`,
    },
    {
        id: 6, level: "Medium", severity: "Critical", title: "Discount code works more than once",
        hint: "The code says one use per order. Test that promise.",
        steps: ["Add the Clicky Keyboard ($100.00).", "Apply the code QA10.", "Apply QA10 again."],
        expected: "The second try is refused and the discount stays at $10.00.",
        actual: "Every try takes off another $10.00.",
        test: `await addToCart(page, "Clicky Keyboard");
await applyCode(page, "QA10");
await applyCode(page, "QA10");
await expect(page.getByTestId("discount")).toHaveText("-$10.00");`,
    },
    {
        id: 7, level: "Medium", severity: "Major", title: "Email field accepts an incomplete address",
        hint: "Try to check out with an email address that can't be real.",
        steps: ["Add any product and open the checkout.", "Enter a name and the email \"abc@\".", "Click \"Place order\"."],
        expected: "An error asks for a valid email address and no order is placed.",
        actual: "The order is placed. The field only checks for an @ sign.",
        test: `await addToCart(page, "Debug Mug");
await fillCheckout(page, "Test Customer", "abc@");
await page.getByRole("button", { name: "Place order" }).click();
await expect(page.getByTestId("email-error")).toBeVisible();`,
    },
    {
        id: 8, level: "Hard", severity: "Major", title: "No free shipping at exactly $50.00",
        hint: "Read the free shipping rule, then test right on the limit.",
        steps: ["Add 2 Debug Mugs, so the subtotal is exactly $50.00.", "Look at the shipping cost."],
        expected: "Shipping is free, because the rule says \"$50.00 or more\".",
        actual: "Shipping costs $5.00. The code checks for more than $50.00.",
        test: `await addToCart(page, "Debug Mug", 2);
await expect(page.getByTestId("subtotal")).toHaveText("$50.00");
await expect(page.getByTestId("shipping")).toHaveText("Free");`,
    },
    {
        id: 9, level: "Hard", severity: "Major", title: "Total is one cent too high with 3 or more items",
        hint: "Put at least 3 items in the cart and add up the lines yourself.",
        steps: ["Add 3 Rubber Ducks ($27.00).", "Add the shipping ($5.00) and compare with the total."],
        expected: "The total is $32.00.",
        actual: "The total is $32.01.",
        test: `await addToCart(page, "Rubber Duck", 3);
await expect(page.getByTestId("total")).toHaveText("$32.00");`,
    },
    {
        id: 10, level: "Hard", severity: "Critical", title: "Double click places two orders",
        hint: "Some customers are impatient when they click \"Place order\".",
        steps: ["Add any product and fill in valid details.", "Double-click \"Place order\"."],
        expected: "One order is created.",
        actual: "Two orders are created, so the customer would pay twice.",
        test: `await addToCart(page, "Debug Mug");
await fillCheckout(page, "Test Customer", "test@example.com");
await page.getByRole("button", { name: "Place order" }).dblclick();
await expect(page.getByTestId("order-status")).toContainText("Thank you");
await expect(page.getByTestId("order")).toHaveCount(1);`,
    },
];

/* What a visitor can say about each part of the shop.
   [text, bug id] is a real bug; [text] works as expected. */
const SPOTS = {
    "shop-name": [["The shop name is misspelled"], ["The name is missing"]],
    "badge": [["It does not update when I add a product"], ["It shows the wrong number of items", 2]],
    "sort": [["Sorting by name is wrong"], ["Sorting by price is wrong", 4], ["Products disappear when I sort"]],
    "product": [["The price is missing"], ["\"Add to cart\" does nothing"], ["The picture does not match the name"]],
    "item-name": [["The wrong product was added"], ["The line price is wrong"]],
    "quantity": [["Plus adds more than one"], ["It can go below 1", 3], ["Plus stops working at 5"]],
    "remove": [["It does nothing"], ["It removes the whole cart"], ["It removes the wrong item", 5]],
    "discount": [["The code can be used more than once", 6], ["It takes off the wrong percentage"], ["It accepts any code"]],
    "subtotal": [["It does not match the lines above"], ["It can turn negative", 3]],
    "shipping": [["It is charged when it should be free", 8], ["It is free when it should be charged"], ["The price changes with every item"]],
    "total": [["The discount is ignored"], ["Shipping is not included"], ["It does not add up exactly", 9]],
    "checkout-button": [["It does nothing"], ["The text is wrong", 1]],
    "name-field": [["It accepts an empty name"], ["It does not accept my name"]],
    "email-field": [["It accepts an invalid address", 7], ["It rejects a valid address"], ["It accepts an empty email"]],
    "place-order": [["It does nothing"], ["It works without a name"], ["It can place the same order twice", 10]],
    "orders": [["The order total is missing"], ["The same order is there twice", 10]],
};
