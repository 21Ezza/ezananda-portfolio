/* The game around the shop: reporting, hints, timer, score. Uses BUGS and SPOTS
   from bugs.js, and $, el, FIXED and resetShop from shop.js. */

const SAVE_KEY = "buggy-mart";
const LEVELS = ["Easy", "Medium", "Hard"];
const WRONG_BEFORE_HINT = 2;

let game = load();
let playing = false;
let reporting = false;

function load() {
    const empty = { found: [], seconds: 0, wrong: 0 };
    try {
        const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
        if (!saved || !Array.isArray(saved.found)) return empty;
        return {
            found: saved.found.filter((id) => BUGS.some((b) => b.id === id)),
            seconds: Number(saved.seconds) || 0,
            wrong: Number(saved.wrong) || 0,
        };
    } catch {
        return empty;
    }
}

function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(game)); } catch { /* private mode: play without saving */ }
}

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const isFound = (id) => game.found.includes(id);
const say = (text) => { $("message").textContent = text; };

/* ---------- Screens ---------- */

function show(screen) {
    playing = screen === "shop" && !FIXED;
    setReporting(false);
    document.body.classList.toggle("night", screen === "intro");
    $("intro").hidden = screen !== "intro";
    $("board").hidden = screen !== "shop";
    $("side").hidden = FIXED;
    $("hud").hidden = !playing;
    $("fixed-note").hidden = !FIXED;
    $("results").hidden = screen !== "results";
    renderProgress();
    window.scrollTo(0, 0);
}

function renderProgress() {
    const count = game.found.length;
    $("progress").value = count;
    $("progress-text").textContent = `${count} of ${BUGS.length} bugs`;
    $("timer").textContent = clock(game.seconds);
    $("bug-list").replaceChildren(...LEVELS.map(levelRow));

    const hintReady = game.wrong >= WRONG_BEFORE_HINT;
    $("hint").hidden = !hintReady;
    $("stuck-text").textContent = hintReady ? "Your hint is ready. Click Hint at the top."
        : `A hint unlocks after ${WRONG_BEFORE_HINT} wrong reports.`;

    const latest = BUGS.find((b) => b.id === game.found[count - 1]);
    $("latest-body").replaceChildren(...(latest
        ? [el("p", { class: "latest-name" }, latest.title), ...resultAndTest(latest)]
        : [el("p", {}, "Nothing yet. Your first bug report shows up here.")]));

    // The street: one window for each bug
    document.querySelectorAll("#street .window").forEach((pane, i) => pane.classList.toggle("lit", isFound(BUGS[i].id)));
    $("street-title").textContent = `Buggy Mart at night, with ${count} of ${BUGS.length} windows lit`;
    $("lights").textContent = count ? `${count} of ${BUGS.length} lights on` : "";
}

/* One row for each level. A found bug is a button that opens its report. */
function levelRow(level) {
    const all = BUGS.filter((b) => b.level === level);
    const done = all.filter((b) => isFound(b.id)).length;
    return el("div", { class: "level" },
        el("p", { "data-testid": `level-${level.toLowerCase()}` }, `${level} ${done}/${all.length}`),
        ...all.map((b) => {
            if (!isFound(b.id)) return el("span", { class: "slot", "aria-hidden": "true" });
            const slot = el("button", { type: "button", class: "slot found", "aria-label": `Open report: ${b.title}`, title: b.title, onclick: () => openCard(b) });
            slot.innerHTML = '<svg viewBox="-30 -34 60 62" aria-hidden="true"><use href="#ladybug"/></svg>';
            return slot;
        }));
}

/* ---------- Bug reports ---------- */

function resultAndTest(b) {
    const fact = (name, text) => el("div", {}, el("dt", {}, name), el("dd", {}, text));
    return [
        el("dl", { class: "facts" }, fact("Expected", b.expected), fact("Actual", b.actual)),
        el("h3", {}, "The Playwright test that catches it"),
        el("pre", { tabindex: "0" }, el("code", {}, b.test)),
    ];
}

function reportBody(b) {
    return [
        el("p", { class: "tags" }, el("span", {}, `${b.level} level`), el("span", {}, `${b.severity} severity`)),
        el("h3", {}, "Steps to reproduce"),
        el("ol", {}, ...b.steps.map((step) => el("li", {}, step))),
        ...resultAndTest(b),
    ];
}

function openCard(b, heading = b.title) {
    $("card-title").textContent = heading;
    $("card-body").replaceChildren(...reportBody(b));
    $("card").showModal();
}

/* ---------- Report mode ---------- */

function setReporting(on) {
    reporting = on;
    document.body.classList.toggle("reporting", on);
    $("report").setAttribute("aria-pressed", String(on));
    $("report").textContent = on ? "Cancel report" : "Report bug";
    // Let keyboard users reach every part of the shop while reporting
    document.querySelectorAll("#shop [data-spot]").forEach((spot) => {
        if (on && !spot.matches("button")) spot.setAttribute("tabindex", "0");
        else spot.removeAttribute("tabindex");
    });
    if (on) say("Now pick the part that looks wrong.");
}

function pick(spot) {
    setReporting(false);
    say("");
    $("pick-options").replaceChildren(...SPOTS[spot].map(([text, id]) =>
        el("button", {
            type: "button", class: "option",
            onclick: () => { $("pick").close(); judge(id); },
        }, text)));
    $("pick").showModal();
}

function judge(id) {
    if (!id) {
        game.wrong += 1;
        say(game.wrong >= WRONG_BEFORE_HINT
            ? "That works as expected. Keep looking, or use a hint."
            : "That works as expected. Keep looking.");
    } else if (isFound(id)) {
        say("You already found that one. Keep looking.");
    } else {
        game.found.push(id);
        const left = BUGS.length - game.found.length;
        say(left ? `Bug found! ${left} to go.` : "You found all 10 bugs!");
        const b = BUGS.find((entry) => entry.id === id);
        openCard(b, `Bug found: ${b.title}`);
    }
    save();
    renderProgress();
}

function onShopEvent(event) {
    if (!reporting) return;
    if (event.type === "keydown" && event.key !== "Enter" && event.key !== " ") return;
    const spot = event.target.closest("[data-spot]");
    // While reporting, a click must never use the shop itself
    event.preventDefault();
    event.stopPropagation();
    if (spot) pick(spot.dataset.spot);
}

/* ---------- Results ---------- */

function showResults(onlyAnswers = false) {
    const count = game.found.length;
    $("results-title").textContent = onlyAnswers ? "All 10 bugs, explained"
        : `You found ${count} of ${BUGS.length} bugs in ${clock(game.seconds)}`;
    $("results-text").textContent = onlyAnswers
        ? "Open any bug to read the report and the test that catches it."
        : count === BUGS.length ? "A perfect run. You would make a great tester."
            : "Open any bug to see what you caught and what slipped through.";
    $("resume").hidden = !onlyAnswers && count === BUGS.length;
    $("resume").textContent = onlyAnswers ? "Play the game" : "Keep looking";
    $("restart").hidden = onlyAnswers;
    $("results-list").replaceChildren(...BUGS.map((b) => {
        const status = onlyAnswers ? b.level : isFound(b.id) ? "Found" : "Missed";
        return el("details", { "data-testid": "result" },
            el("summary", {}, el("span", {}, `${b.id}. ${b.title}`), el("span", { class: `status ${status.toLowerCase()}` }, status)),
            ...reportBody(b));
    }));
    $("results-street").hidden = onlyAnswers;
    if (!onlyAnswers) $("results-street").append($("street"));
    show("results");
    $("results-title").focus({ preventScroll: true });
}

/* ---------- Wiring ---------- */

$("start").addEventListener("click", () => { say(""); show("shop"); });
$("answers").addEventListener("click", () => showResults(true));
$("report").addEventListener("click", () => {
    if (reporting) say("");
    setReporting(!reporting);
});
$("hint").addEventListener("click", () => {
    const next = BUGS.find((b) => !isFound(b.id));
    say(next ? `Hint (${next.level}): ${next.hint}` : "No hints left. You found them all.");
});
$("finish").addEventListener("click", () => showResults());
$("resume").addEventListener("click", () => { say(""); show("shop"); });
$("restart").addEventListener("click", () => {
    game = { found: [], seconds: 0, wrong: 0 };
    save();
    say("");
    resetShop();
    show("shop");
});

$("shop").addEventListener("click", onShopEvent, true);
$("shop").addEventListener("keydown", onShopEvent, true);
document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && reporting) { setReporting(false); say(""); $("report").focus(); }
});
document.querySelectorAll("[data-close]").forEach((button) =>
    button.addEventListener("click", () => button.closest("dialog").close()));
$("card").addEventListener("close", () => {
    if (playing && game.found.length === BUGS.length) showResults();
});

setInterval(() => {
    if (!playing || document.hidden || $("card").open) return; // reading a report doesn't cost time
    game.seconds += 1;
    $("timer").textContent = clock(game.seconds);
    save();
}, 1000);

if (game.found.length > 0) $("start").textContent = `Continue (${game.found.length} of ${BUGS.length} found)`;
show(FIXED ? "shop" : "intro");
