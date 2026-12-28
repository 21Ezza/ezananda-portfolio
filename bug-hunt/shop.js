/* Buggy Mart: the shop itself. Open index.html?fixed=1 to switch all 10 bugs off.
   Prices are in cents. Each bug is marked with "BUG n". */

const FIXED = new URLSearchParams(location.search).get("fixed") === "1";
const bug = () => !FIXED;

const FREE_SHIPPING_FROM = 5000;
const SHIPPING = 500;
const ORDER_DELAY = 700;

const art = (inner) => `<svg viewBox="0 0 96 72" aria-hidden="true" focusable="false">${inner}</svg>`;
const PRODUCTS = [
    { id: "mug", name: "Debug Mug", price: 2500, art: art('<path d="M66 28h7a10 10 0 0 1 0 22h-7" fill="none" stroke="#1f6f5c" stroke-width="6"/><path d="M26 16h42v36a10 10 0 0 1-10 10H36a10 10 0 0 1-10-10z" fill="#2f9e83"/><path d="M36 30h22M36 39h15" stroke="#fff" stroke-width="4" stroke-linecap="round"/>') },
    { id: "keyboard", name: "Clicky Keyboard", price: 10000, art: art('<rect x="8" y="20" width="80" height="36" rx="6" fill="#3b4256"/><path d="M16 30h64M16 38h64" stroke="#e9ecf5" stroke-width="5" stroke-dasharray="6 3"/><path d="M30 47h36" stroke="#e5484d" stroke-width="5"/>') },
    { id: "duck", name: "Rubber Duck", price: 900, art: art('<path d="M14 40c8 4 16 4 22 0 8-4 16-2 24-2h14c6 0 8-4 8-8 4 18-6 34-28 34H40c-16 0-26-8-26-24z" fill="#ffc531"/><circle cx="36" cy="26" r="15" fill="#ffc531"/><path d="M22 27 10 31l12 5z" fill="#f2762e"/><circle cx="32" cy="22" r="2.6" fill="#222"/>') },
    { id: "spray", name: "Bug Spray", price: 1600, art: art('<rect x="34" y="26" width="28" height="40" rx="5" fill="#e5484d"/><rect x="40" y="12" width="16" height="14" rx="3" fill="#8b2226"/><path d="M36 16 24 10M36 19H22M36 22l-12 6" stroke="#8a93a8" stroke-width="3" stroke-linecap="round"/><circle cx="48" cy="46" r="8" fill="#fff"/><path d="m43 41 10 10" stroke="#e5484d" stroke-width="3"/>') },
];

const $ = (id) => document.getElementById(id);
const money = (cents) => (cents < 0 ? "-$" : "$") + (Math.abs(cents) / 100).toFixed(2);

/* Small element builder. Text always goes in as text, never as HTML. */
function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
        if (key === "onclick") node.addEventListener("click", value);
        else node.setAttribute(key, value);
    }
    node.append(...children);
    return node;
}

let cart = [];          // [{ product, quantity }]
let discountUses = 0;
let pendingOrders = 0;
let orderNumber = 1000;

function totals() {
    const items = cart.reduce((sum, line) => sum + line.quantity, 0);
    const subtotal = cart.reduce((sum, line) => sum + line.quantity * line.product.price, 0);
    const discount = Math.round(subtotal * 0.1) * discountUses;
    // BUG 8: "more than" instead of "at least"
    const free = bug() ? subtotal > FREE_SHIPPING_FROM : subtotal >= FREE_SHIPPING_FROM;
    const shipping = free ? 0 : SHIPPING;
    let total = subtotal - discount + shipping;
    if (bug() && items >= 3) total += 1; // BUG 9: one cent too much
    return { items, subtotal, discount, shipping, total };
}

function sortedProducts() {
    const list = [...PRODUCTS];
    const order = $("sort").value;
    if (order === "name-asc") list.sort((a, b) => a.name.localeCompare(b.name));
    if (order === "price-asc") {
        // BUG 4: without a compare function, sort() compares prices as text
        if (bug()) list.sort((a, b) => (String(a.price) < String(b.price) ? -1 : 1));
        else list.sort((a, b) => a.price - b.price);
    }
    return list;
}

function renderProducts() {
    $("products").replaceChildren(...sortedProducts().map((product) => {
        const picture = el("div", { class: "picture" });
        picture.innerHTML = product.art;
        return el("li", { class: "product", "data-spot": "product" },
            picture,
            el("h4", {}, product.name),
            el("p", { class: "price", "data-testid": "product-price" }, money(product.price)),
            el("button", {
                type: "button", class: "shop-btn", "aria-label": `Add ${product.name} to cart`,
                onclick: () => add(product),
            }, "Add to cart"));
    }));
}

function renderCart() {
    const sum = totals();
    const empty = cart.length === 0;
    $("cart-empty").hidden = !empty;
    $("cart-details").hidden = empty;
    if (empty) $("checkout").hidden = true;

    // BUG 2: counts the lines, not the items
    $("badge").textContent = bug() ? cart.length : sum.items;

    $("cart-items").replaceChildren(...cart.map((line) => {
        const name = line.product.name;
        return el("li", { class: "cart-item" },
            el("div", { class: "item-name", "data-spot": "item-name" },
                el("span", { "data-testid": "cart-item-name" }, name),
                el("span", {}, money(line.quantity * line.product.price))),
            el("div", { class: "item-controls" },
                el("div", { class: "quantity", "data-spot": "quantity" },
                    el("button", { type: "button", "aria-label": `Decrease ${name}`, "data-key": `${name}-`, onclick: () => change(line, -1) }, "\u2212"),
                    el("span", { "data-testid": "quantity" }, String(line.quantity)),
                    el("button", { type: "button", "aria-label": `Increase ${name}`, "data-key": `${name}+`, onclick: () => change(line, 1) }, "+")),
                el("button", { type: "button", class: "remove", "data-spot": "remove", "aria-label": `Remove ${name}`, onclick: () => removeLine(line) }, "Remove")));
    }));

    $("subtotal").textContent = money(sum.subtotal);
    $("discount-row").hidden = discountUses === 0;
    $("discount").textContent = money(-sum.discount);
    $("shipping").textContent = sum.shipping === 0 ? "Free" : money(sum.shipping);
    $("total").textContent = money(sum.total);
}

function add(product) {
    const line = cart.find((entry) => entry.product === product);
    if (line) line.quantity += 1;
    else cart.push({ product, quantity: 1 });
    renderCart();
}

function change(line, step) {
    const next = line.quantity + step;
    // BUG 3: no lower limit
    line.quantity = bug() ? next : Math.max(1, next);
    renderCart();
    // The cart was redrawn, so give keyboard users their button back
    document.querySelector(`[data-key="${line.product.name}${step < 0 ? "-" : "+"}"]`)?.focus();
}

function removeLine(line) {
    // BUG 5: removes the last line, not the one that was clicked
    if (bug()) cart.pop();
    else cart = cart.filter((entry) => entry !== line);
    if (cart.length === 0) resetDiscount();
    renderCart();
}

function resetDiscount() {
    discountUses = 0;
    $("code").value = "";
    $("code-message").textContent = "";
}

function applyCode(event) {
    event.preventDefault();
    const code = $("code").value.trim().toUpperCase();
    if (code !== "QA10") {
        $("code-message").textContent = "That code is not valid.";
    } else if (discountUses > 0 && !bug()) { // BUG 6: this check is skipped
        $("code-message").textContent = "This code is already used on your order.";
    } else {
        discountUses += 1;
        $("code-message").textContent = "Discount added.";
    }
    renderCart();
}

function validEmail(value) {
    // BUG 7: only looks for an @ sign
    return bug() ? value.includes("@") : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function placeOrder(event) {
    event.preventDefault();
    if (pendingOrders > 0 && !bug()) return; // BUG 10: nothing stops a second click

    const nameOk = $("name").value.trim() !== "";
    const emailOk = validEmail($("email").value.trim());
    $("name-error").hidden = nameOk;
    $("email-error").hidden = emailOk;
    if (!nameOk || !emailOk) return;

    const { items, total } = totals();
    pendingOrders += 1;
    $("orders-block").hidden = false;
    $("order-status").textContent = "Placing your order...";

    setTimeout(() => {
        orderNumber += 1;
        pendingOrders -= 1;
        $("orders").append(el("li", { "data-testid": "order" },
            `Order ${orderNumber}: ${items} ${items === 1 ? "item" : "items"}, ${money(total)}`));
        if (pendingOrders > 0) return;
        cart = [];
        resetDiscount();
        $("name").value = "";
        $("email").value = "";
        $("order-status").textContent = "Thank you! Your order is placed.";
        renderCart();
    }, ORDER_DELAY);
}

/* Back to an empty shop, used by "Start over" */
function resetShop() {
    cart = [];
    resetDiscount();
    $("sort").value = "featured";
    $("orders").replaceChildren();
    $("orders-block").hidden = true;
    $("checkout").hidden = true;
    $("checkout").reset();
    $("name-error").hidden = true;
    $("email-error").hidden = true;
    renderProducts();
    renderCart();
}

$("checkout-button").textContent = bug() ? "Chekout" : "Checkout"; // BUG 1
$("sort").addEventListener("change", renderProducts);
$("discount-form").addEventListener("submit", applyCode);
$("checkout").addEventListener("submit", placeOrder);
$("checkout-button").addEventListener("click", () => {
    $("checkout").hidden = false;
    $("name").focus();
});
resetShop();
