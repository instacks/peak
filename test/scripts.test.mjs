// The scripts' build (rollup.config.mjs): every script in src/js built the same way into dist/
// (readable, minified with a banner, an ES module, source maps), and peak.js, all of them in one
// file, loaded in <head> without defer. A script that comes twice runs once.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { launch, serve, root } from "./helpers.mjs";

const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const dist = (f) => path.join(root, "dist", f);
const sources = readdirSync(path.join(root, "src", "js")).filter((f) => f.endsWith(".js")).map((f) => f.replace(/\.js$/, ""));

let browser;
let site;
before(async () => {
  browser = await launch();
  site = await serve();
});
after(async () => {
  await browser?.close();
  site?.server.close();
});

test("every script in src/js is built the same way: .js, .min.js and .mjs, each with a source map", () => {
  assert.deepEqual(sources.toSorted(), ["peak", "peak-commands", "peak-copy", "peak-countdown", "peak-csv", "peak-current", "peak-filter", "peak-form", "peak-scheme", "peak-scrollspy", "peak-slider", "peak-toast"]);
  for (const name of sources) {
    for (const f of [`${name}.js`, `${name}.min.js`, `${name}.mjs`]) {
      assert.ok(existsSync(dist(f)), `dist/${f}`);
      assert.match(readFileSync(dist(f), "utf8"), new RegExp(`//# sourceMappingURL=${f.replace(".", "\\.")}\\.map\\n?$`), `${f} points to its map`);
      assert.ok(existsSync(dist(`${f}.map`)), `dist/${f}.map`);
    }
    const banner = `/*! @instacks/peak ${pkg.version} · ${name}.js · MIT License · https://peakcss.com/ */\n`;
    for (const f of [`${name}.js`, `${name}.min.js`, `${name}.mjs`]) assert.ok(readFileSync(dist(f), "utf8").startsWith(banner), `${f}: the banner`);
    const min = readFileSync(dist(`${name}.min.js`), "utf8");
    assert.equal(min.match(/\/\*/g).length, 1, `${name}.min.js: no comment but the banner`);
    // The readable file keeps the script's own header (what it does, how to load it)
    assert.match(readFileSync(dist(`${name}.js`), "utf8"), new RegExp(`/\\*!\\n\\s*\\* ${name}\\.js: `));
  }
});

test("scripts without exports are IIFEs, never UMD (an AMD loader would swallow them); the slider and peak.js are UMD; the toasts an IIFE with a global", () => {
  for (const name of ["peak-scheme", "peak-commands", "peak-csv", "peak-copy", "peak-scrollspy", "peak-current", "peak-filter", "peak-countdown", "peak-form"]) {
    for (const f of [`${name}.js`, `${name}.min.js`]) assert.doesNotMatch(readFileSync(dist(f), "utf8"), /define\.amd/, f);
    assert.doesNotMatch(readFileSync(dist(`${name}.mjs`), "utf8"), /^export /m, `${name}.mjs has no exports`);
  }
  for (const name of ["peak-slider", "peak"]) {
    for (const f of [`${name}.js`, `${name}.min.js`]) assert.match(readFileSync(dist(f), "utf8"), /define\.amd/, f);
    assert.match(readFileSync(dist(`${name}.mjs`), "utf8"), /^export \{ PeakSlider as default \};$/m, `${name}.mjs`);
  }
  for (const f of ["peak-toast.js", "peak-toast.min.js"]) {
    assert.doesNotMatch(readFileSync(dist(f), "utf8"), /define\.amd/, f);
    assert.match(readFileSync(dist(f), "utf8"), /var PeakToast\s*=/, `${f} sets window.PeakToast`);
  }
  assert.match(readFileSync(dist("peak-toast.mjs"), "utf8"), /^export \{ PeakToast as default \};$/m, "peak-toast.mjs");
});

test("package exports: every script and peak.js resolve to built files; the types are there", () => {
  const files = [];
  const walk = (v) => (typeof v === "string" ? files.push(v) : Object.values(v).forEach(walk));
  for (const key of ["./js", "./scheme", "./commands", "./csv", "./copy", "./scrollspy", "./current", "./filter", "./countdown", "./form", "./toast", "./slider"]) {
    assert.ok(pkg.exports[key], key);
    walk(pkg.exports[key]);
  }
  for (const f of files) assert.ok(existsSync(path.join(root, f)), f);
  assert.equal(pkg.exports["./js"].import, "./dist/peak.mjs");
  assert.equal(pkg.exports["./js"].types, "./dist/peak.d.ts");
  assert.equal(pkg.exports["./toast"].types, "./dist/peak-toast.d.ts");
  assert.equal(pkg.exports["./csv"].default, "./dist/peak-csv.js", "a <script> or require() gets the classic script, as before");
  assert.deepEqual(pkg.sideEffects, ["*.css", "./dist/*.js", "./dist/*.mjs"]);
});

// A page with a piece for each script. `scripts` goes into <head>; a script right after it records
// what was set before the body was parsed (the first paint).
const page = (scripts) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<link rel="stylesheet" href="/dist/peak.css">
${scripts}
<script>window.early = { theme: document.documentElement.getAttribute("data-theme") };</script>
</head>
<body>
<h1 id="top">Scripts</h1>
<div class="peak-banner" id="news" data-peak-dismiss="remember"><p>News</p><button class="peak-banner-close" command="--peak-dismiss" commandfor="news" aria-label="Close">×</button></div>
<script>window.early.banner = getComputedStyle(document.getElementById("news")).display;</script>
<select class="peak-scheme" aria-label="Color scheme"><option value="">Auto</option><option value="light">Light</option><option value="dark">Dark</option></select>
<aside id="side"><button id="side-toggle" command="--peak-collapse" commandfor="side" aria-controls="side" aria-expanded="true" aria-label="Collapse">‹</button></aside>
<div class="peak-table" id="csv" data-peak-csv><pre>Plan,Price
Basic,9.00</pre></div>
<pre id="code" data-peak-copy><code>npm i @instacks/peak</code></pre>
<nav class="peak-toc" id="spy" data-peak-scrollspy aria-label="On this page"><ul><li><a href="#top">Scripts</a></li></ul></nav>
<p id="chips" data-peak-filter="items"><button type="button" id="chip-a" data-peak-filter-value="a" aria-pressed="false">A</button></p>
<ul id="items"><li id="item-a" data-peak-tags="a">A</li><li id="item-b" data-peak-tags="b">B</li></ul>
<p id="countdown" data-peak-countdown="2000-01-01T00:00Z"><span data-peak-countdown-unit="days">9</span></p>
<form id="form" data-peak-validate data-peak-toast="form-toast" onsubmit="return false"><input id="field" required aria-label="Field"><textarea id="text" maxlength="9" data-peak-count aria-label="Text"></textarea><button id="form-send">Send</button></form>
<button type="button" id="toast-button" data-peak-toast="toast">Toast</button>
<div id="toast" class="peak-toast" popover="manual" role="status">Saved.</div>
<div id="form-toast" class="peak-toast" popover="manual" role="status">Sent.</div>
<div class="peak-slider" id="slider" data-peak-slider aria-label="Slides"><div class="peak-slider-track"><div>1</div><div>2</div><div>3</div></div></div>
</body>
</html>`;

async function open(scripts) {
  const p = await browser.newPage();
  const url = site.url("/scripts-test.html");
  await p.route(url, (route) => route.fulfill({ contentType: "text/html", body: page(scripts) }));
  // A saved dark scheme and a closed banner, as a visitor's earlier page left them
  await p.addInitScript(() => {
    localStorage.setItem("peak-scheme", "dark");
    localStorage.setItem("peak-dismissed", JSON.stringify(["news"]));
  });
  await p.goto(url);
  await p.waitForLoadState("load");
  return p;
}

const state = (p) =>
  p.evaluate(() => ({
    early: window.early,
    select: document.querySelector("select.peak-scheme").value,
    banner: document.getElementById("news").hidden,
    table: [...document.querySelectorAll("#csv > table td")].map((td) => td.textContent),
    next: document.querySelectorAll("#slider > .peak-slider-next").length,
    dots: document.querySelectorAll("#slider .peak-slider-dots button, #slider [role='tablist'] button").length,
    global: typeof window.PeakSlider === "function" && typeof window.PeakSlider.Gallery === "function",
    copy: document.querySelectorAll("#code > .peak-copy > button").length,
    spy: document.querySelector("#spy a").getAttribute("aria-current"),
    countdown: document.getElementById("countdown").textContent,
    form: document.getElementById("form").noValidate,
    counters: document.querySelectorAll(".peak-count").length,
    toast: typeof window.PeakToast?.show === "function",
  }));
// One send with an error: one message (two copies would write two); one click: one toast, timed once
const formAndToast = async (p) => {
  await p.click("#form-send");
  await p.click("#toast-button");
  await p.waitForFunction(() => [...document.querySelectorAll('body > [role="status"]')].some((s) => s.textContent === "Saved."));
  // The invalid form isn't sent: its toast stays closed (peak-form.js stops the submit first)
  return p.evaluate(() => [document.querySelectorAll("small[data-peak-error]").length, document.getElementById("toast").matches(":popover-open"), [...document.querySelectorAll('body > [role="status"]')].filter((s) => s.textContent === "Saved.").length, document.getElementById("form-toast").matches(":popover-open")].join());
};
// One click on a filter chip filters once (twice would choose and unchoose it)
const filterOnce = async (p) => {
  await p.click("#chip-a");
  return p.evaluate(() => [document.getElementById("chip-a").getAttribute("aria-pressed"), document.getElementById("item-b").hidden].join());
};

const all = { early: { theme: "dark", banner: "none" }, select: "dark", banner: true, table: ["Basic", "9.00"], next: 1, global: true, copy: 1, spy: "true", countdown: "0", form: true, counters: 1, toast: true };

for (const file of ["peak.js", "peak.min.js"]) {
  test(`${file} in <head> without defer: every script runs, the scheme and a closed banner before the first paint`, async () => {
    const p = await open(`<script src="/dist/${file}"></script>`);
    const s = await state(p);
    const { dots, ...rest } = s;
    assert.deepEqual(rest, all);
    assert.ok(dots >= 1, `dots: ${dots}`);
    // One click toggles the sidebar once
    await p.click("#side-toggle");
    assert.equal(await p.evaluate(() => document.getElementById("side").hasAttribute("data-peak-collapsed")), true);
    assert.equal(await filterOnce(p), "true,true");
    assert.equal(await formAndToast(p), "1,true,1,false");
    await p.close();
  });
}

test("peak.mjs as a module (deferred: no first-paint promise) runs every script and exports the slider", async () => {
  const p = await open(`<script type="module">import PeakSlider from "/dist/peak.mjs"; window.PeakSlider = PeakSlider;</script>`);
  await p.waitForFunction(() => document.querySelector("#csv > table"));
  const { early, dots: _dots, ...rest } = await state(p);
  const { early: _early, ...expected } = all;
  assert.deepEqual(rest, expected);
  assert.equal(early.theme, null, "a module runs after parsing");
  await p.close();
});

test("each script on its own, minified, still works; with an AMD loader on the page too", async () => {
  const p = await open(`<script>window.define = function () {}; window.define.amd = {};</script>
<script src="/dist/peak-scheme.min.js"></script>
<script src="/dist/peak-commands.min.js"></script>
<script src="/dist/peak-csv.min.js" defer></script>
<script src="/dist/peak-copy.min.js" defer></script>
<script src="/dist/peak-scrollspy.min.js" defer></script>
<script src="/dist/peak-filter.min.js" defer></script>
<script src="/dist/peak-countdown.min.js" defer></script>
<script src="/dist/peak-form.min.js" defer></script>
<script src="/dist/peak-toast.min.js" defer></script>`);
  const s = await state(p);
  assert.deepEqual([s.early, s.select, s.banner, s.table, s.copy, s.spy, s.countdown, s.form, s.counters, s.toast], [all.early, "dark", true, ["Basic", "9.00"], 1, "true", "0", true, 1, true]);
  assert.equal(await formAndToast(p), "1,true,1,false");
  assert.equal(await filterOnce(p), "true,true");
  await p.click("#side-toggle");
  assert.equal(await p.evaluate(() => document.getElementById("side").hasAttribute("data-peak-collapsed")), true);
  await p.close();
});

test("a script that comes twice (on its own and in peak.js) runs once: one toggle per click, one set of slider buttons", async () => {
  const p = await open(`<script src="/dist/peak.min.js"></script>
<script src="/dist/peak-commands.js" defer></script>
<script src="/dist/peak-slider.min.js" defer></script>
<script src="/dist/peak-csv.js" defer></script>
<script src="/dist/peak-scheme.js"></script>
<script src="/dist/peak-copy.js" defer></script>
<script src="/dist/peak-scrollspy.min.js" defer></script>
<script src="/dist/peak-filter.js" defer></script>
<script src="/dist/peak-countdown.js" defer></script>
<script src="/dist/peak-form.js" defer></script>
<script src="/dist/peak-toast.min.js" defer></script>`);
  const s = await state(p);
  assert.equal(s.next, 1, "one next button");
  assert.equal(s.counters, 1, "one counter");
  assert.equal(await formAndToast(p), "1,true,1,false", "one message, one toast");
  assert.equal(await filterOnce(p), "true,true", "one click chooses the chip once");
  assert.equal(s.copy, 1, "one copy button");
  assert.equal(s.spy, "true");
  assert.deepEqual(s.table, ["Basic", "9.00"], "one table");
  assert.equal(await p.evaluate(() => document.querySelectorAll("#csv table").length), 1);
  await p.click("#side-toggle");
  assert.equal(await p.evaluate(() => document.getElementById("side").hasAttribute("data-peak-collapsed")), true, "collapsed after one click, not toggled back");
  assert.equal(await p.getAttribute("#side-toggle", "aria-expanded"), "false");
  await p.close();
});
