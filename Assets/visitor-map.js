/* Counts visits (portfolio and Buggy Mart) and draws the visitor map above the footer.
   Data comes from a Cloudflare Worker. No cookies, no IP addresses stored. */

(() => {
    const API = "https://portfolio-tracker.zarunda21.workers.dev";
    const LIVE_HOST = "21ezza.github.io";
    const MIN_COUNTRIES = 1; // the map stays hidden until this many countries have visited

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
        const link = event.target.closest("a");
        if (link && /resume/i.test(link.textContent)) send("resume");
    });

    /* ---------- Draw the map ---------- */

    const box = document.getElementById("visitor-map");
    const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

    async function drawMap() {
        const { countries } = await (await fetch(`${API}/countries`)).json();
        // XX and T1 are Cloudflare's codes for "unknown" and Tor
        const list = countries.filter((c) => c.visitors > 0 && !["XX", "T1"].includes(c.country));
        if (list.length < MIN_COUNTRIES) return;

        const map = await fetch("./Assets/world.svg");
        if (!map.ok) return;
        box.querySelector(".visitor-map-drawing").innerHTML = await map.text();

        const visitors = new Map(list.map((c) => [c.country, c.visitors]));
        const most = Math.max(...visitors.values());
        const total = list.reduce((sum, c) => sum + c.visitors, 0);
        const tip = box.querySelector(".visitor-map-tip");

        box.querySelectorAll("path").forEach((path) => {
            const count = visitors.get(path.dataset.cc) || 0;
            if (count) {
                path.classList.add("visited");
                path.style.fillOpacity = 0.4 + 0.6 * Math.log(count + 1) / Math.log(most + 1);
            }
            path.addEventListener("mousemove", (event) => {
                const area = box.getBoundingClientRect();
                tip.textContent = `${path.dataset.name}: ${plural(count, "visitor", "visitors")}`;
                tip.hidden = false;
                const left = event.clientX - area.left + 12;
                tip.style.left = `${Math.max(0, Math.min(left, area.width - tip.offsetWidth))}px`;
                tip.style.top = `${event.clientY - area.top + 14}px`;
            });
            path.addEventListener("mouseleave", () => { tip.hidden = true; });
        });

        const names = new Intl.DisplayNames(["en"], { type: "region" });
        box.querySelector("h2").textContent = `${plural(total, "visitor", "visitors")} from ${plural(list.length, "country", "countries")}`;
        box.querySelector(".visitor-map-top").replaceChildren(...list.slice(0, 5).map((c) => {
            const item = document.createElement("li");
            const count = document.createElement("b");
            count.textContent = c.visitors;
            item.append(`${names.of(c.country)} `, count);
            return item;
        }));
        box.hidden = false;
    }

    // The map is an extra: if the Worker can't be reached, the page just doesn't show it
    if (box) drawMap().catch(() => {});
})();
