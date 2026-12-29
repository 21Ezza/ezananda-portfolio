/* Counts visits on every page, shows the visitor link on the portfolio and the map on /visitors/.
   Data comes from a Cloudflare Worker. No cookies, no IP addresses stored. */

(() => {
    const API = "https://portfolio-tracker.zarunda21.workers.dev";
    const LIVE_HOST = "21ezza.github.io";

    // Old links end in index.html: show the short address instead (files opened from disk keep it)
    if (location.protocol !== "file:" && location.pathname.endsWith("/index.html")) {
        history.replaceState(null, "", location.pathname.slice(0, -"index.html".length) + location.search + location.hash);
    }

    /* ---------- Count the visit (one visitor per browser per day) ---------- */

    async function send(event) {
        if (location.hostname !== LIVE_HOST) return; // never count local or test visits
        const today = new Date().toISOString().slice(0, 10);
        const key = `visited-${event}`;
        let isNew = true;
        try {
            isNew = localStorage.getItem(key) !== today;
        } catch { /* storage blocked: count it as a new visitor */ }
        try {
            // keepalive lets the request finish when the visitor leaves the page right away
            const saved = await fetch(`${API}/hit`, {
                method: "POST",
                body: JSON.stringify({ path: location.pathname, event, isNew }),
                keepalive: true,
                credentials: "omit",
            });
            // Remember the visitor only once the visit is saved, so a failed try can count later
            if (saved.ok) localStorage.setItem(key, today);
        } catch { /* offline or blocked: skip this visit */ }
    }

    send("view");
    document.addEventListener("click", (event) => {
        const clicked = event.target.closest("a");
        if (clicked && /resume/i.test(clicked.textContent)) send("resume");
    });

    /* ---------- Show the visitors ---------- */

    const link = document.getElementById("visitor-link"); // portfolio: small link above the footer
    const box = document.getElementById("visitor-map"); // visitors page: the map and the country list
    const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
    const sum = (list, key) => list.reduce((total, c) => total + c[key], 0);

    async function getCountries() {
        const { countries } = await (await fetch(`${API}/countries`)).json();
        // XX and T1 are Cloudflare's codes for "unknown" and Tor
        return countries.filter((c) => c.visitors > 0 && !["XX", "T1"].includes(c.country));
    }

    async function showLink() {
        const list = await getCountries();
        if (!list.length) return;
        link.querySelector("span").textContent =
            `${plural(sum(list, "visitors"), "visitor", "visitors")} from ${plural(list.length, "country", "countries")}`;
        link.hidden = false;
    }

    async function showMap() {
        const status = document.getElementById("visitors-status");
        const list = await getCountries();
        if (!list.length) {
            status.textContent = "No visitors yet. You could be the first one on the map.";
            return;
        }
        const map = await fetch("../Assets/world.svg");
        if (!map.ok) throw new Error("The map file did not load");
        box.querySelector(".map-drawing").innerHTML = await map.text();

        const totals = { visitors: sum(list, "visitors"), countries: list.length, views: sum(list, "views") };
        box.querySelectorAll("[data-total]").forEach((el) => { el.textContent = totals[el.dataset.total]; });

        const visitors = new Map(list.map((c) => [c.country, c.visitors]));
        const most = Math.max(...visitors.values());
        const area = box.querySelector(".map");
        const tip = box.querySelector(".map-tip");

        box.querySelectorAll("path").forEach((path) => {
            const count = visitors.get(path.dataset.cc) || 0;
            if (count) {
                path.classList.add("visited");
                path.style.fillOpacity = 0.4 + 0.6 * Math.log(count + 1) / Math.log(most + 1);
            }
            path.addEventListener("mousemove", (event) => {
                const edges = area.getBoundingClientRect();
                tip.textContent = `${path.dataset.name}: ${plural(count, "visitor", "visitors")}`;
                tip.hidden = false;
                const left = event.clientX - edges.left + 12;
                tip.style.left = `${Math.max(0, Math.min(left, edges.width - tip.offsetWidth))}px`;
                tip.style.top = `${event.clientY - edges.top + 14}px`;
            });
            path.addEventListener("mouseleave", () => { tip.hidden = true; });
        });

        const names = new Intl.DisplayNames(["en"], { type: "region" });
        box.querySelector("ol").replaceChildren(...list.map((c) => {
            const item = document.createElement("li");
            const count = document.createElement("b");
            count.textContent = c.visitors;
            item.style.setProperty("--share", `${100 * c.visitors / most}%`);
            item.append(names.of(c.country), count);
            return item;
        }));
        status.hidden = true;
        box.hidden = false;
    }

    // The link is an extra: if the Worker can't be reached, the portfolio just doesn't show it
    if (link) showLink().catch(() => {});
    if (box) {
        showMap().catch(() => {
            document.getElementById("visitors-status").textContent = "The map can't load right now. Please try again later.";
        });
    }
})();
