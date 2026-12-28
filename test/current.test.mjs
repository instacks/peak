// What a page builder's own header needs (2.0.5): peak-current.js, a header inside the main, one link
// color for the bar, a panel in a details that folds with the menu, a search widget in the bar.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, serve } from "./helpers.mjs";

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

const open = async ({ width = 1280, file = "peak.css", path = "/test/fixtures/current.html" } = {}) => {
  const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: "reduce" });
  await page.route("**/dist/peak.css", async (route) => route.fulfill({ response: await page.request.get(site.url(`/dist/${file}`)) }));
  await page.goto(site.url(path));
  return page;
};
const rect = (page, id) => page.evaluate((id) => document.getElementById(id).getBoundingClientRect().toJSON(), id);
const style = (page, id, prop) => page.evaluate(([id, prop]) => getComputedStyle(document.getElementById(id))[prop], [id, prop]);
const near = (a, b, msg) => assert.ok(Math.abs(a - b) <= 1, `${msg}: ${a} vs ${b}`);
const marked = (page) => page.evaluate(() => [...document.querySelectorAll('[aria-current="page"]')].map((a) => a.id));

test("peak-current.js marks the links to this page, and only those", async () => {
  const page = await open();
  assert.deepEqual(await marked(page), ["self", "in-panel"]);
  assert.equal(await page.getAttribute("#own", "aria-current"), "false");
  // A link added later
  await page.evaluate(() => document.querySelector("#menu > ul").insertAdjacentHTML("beforeend", '<li><a href="/test/fixtures/current.html" id="later">Later</a></li>'));
  await page.waitForSelector('#later[aria-current="page"]');
  await page.close();
  const second = await open({ path: "/test/fixtures/current.html?page=2" });
  assert.deepEqual(await marked(second), ["self", "query", "in-panel"], "the same query; a link without one is still this page");
  await second.close();
});

test("peak-current.js: a folder with and without a slash or index.html is one page", async () => {
  const page = await browser.newPage();
  await page.route("**/*", (route) =>
    route.request().url().endsWith(".js")
      ? route.continue()
      : route.fulfill({ contentType: "text/html; charset=utf-8", body: '<script src="/dist/peak-current.min.js" defer></script><nav data-peak-current><a href="/" id="home">0</a><a href="/caf%C3%A9/" id="a">1</a><a href="/caf%c3%a9" id="b">2</a><a href="/café/index.html" id="c">3</a><a href="/café/index.html/x" id="d">4</a><a href="/%zz/" id="e">5</a></nav>' }),
  );
  const at = async (path) => {
    await page.goto(site.url(path));
    return marked(page);
  };
  for (const path of ["/caf%C3%A9/", "/caf%C3%A9", "/caf%C3%A9/index.html"]) assert.deepEqual(await at(path), ["a", "b", "c"], path);
  for (const path of ["/", "/index.html"]) assert.deepEqual(await at(path), ["home"], path);
  assert.deepEqual(await at("/%zz/"), ["e"], "a malformed escape");
  await page.close();
});

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: a header first in the main starts at the top, with the main's padding below it, and sticks`, async () => {
    const page = await open({ file });
    if (file.includes("scoped")) await page.evaluate(() => document.documentElement.classList.add("peak"));
    near((await rect(page, "header")).top, 0, "no strip above it");
    const gap = (await rect(page, "first")).top - (await rect(page, "header")).bottom;
    near(gap, parseFloat(await style(page, "main", "paddingBottom")), "the main's padding below it");
    assert.ok(gap > 10);
    await page.evaluate(() => window.scrollTo(0, 900));
    near((await rect(page, "header")).top, 0, "sticky");
    await page.close();
  });

  test(`${file}: data-peak-link-style on the nav colors the bar's own links`, async () => {
    const page = await open({ file });
    if (file.includes("scoped")) await page.evaluate(() => document.documentElement.classList.add("peak"));
    const colors = await page.evaluate(() => {
      const probe = (cls) => {
        const a = Object.assign(document.createElement("a"), { href: "#", className: cls });
        document.getElementById("first").append(a);
        return getComputedStyle(a).color;
      };
      const of = (id) => getComputedStyle(document.getElementById(id)).color;
      return { secondary: probe("secondary"), contrast: probe("contrast"), next: of("next"), title: of("title"), own: of("contrast"), toggle: of("panel-toggle"), button: of("button") };
    });
    assert.equal(colors.next, colors.secondary);
    assert.equal(colors.toggle, colors.secondary);
    assert.equal(colors.title, colors.contrast);
    assert.equal(colors.own, colors.contrast);
    assert.notEqual(colors.button, colors.secondary);
    await page.close();
  });

  test(`${file}: a panel in a details lies under the header, and opens in place in the folded menu`, async () => {
    const page = await open({ file });
    if (file.includes("scoped")) await page.evaluate(() => document.documentElement.classList.add("peak"));
    await page.click("#panel-toggle");
    let [panel, header] = [await rect(page, "panel"), await rect(page, "header")];
    near(panel.left, 0, "the window's left");
    near(panel.right, 1280, "the window's right");
    near(panel.top, header.bottom, "under the header");
    assert.notEqual(await style(page, "card-title", "textTransform"), "uppercase");
    assert.equal(await style(page, "label", "textTransform"), "uppercase");
    assert.equal(await page.evaluate(() => document.elementFromPoint(640, document.getElementById("panel").getBoundingClientRect().bottom - 8).closest("#panel")?.id), "panel", "above the page");
    await page.mouse.click(640, 780);
    assert.equal(await page.evaluate(() => document.getElementById("panel-details").open), false, "a click outside closes it");
    await page.close();

    const phone = await open({ file, width: 390 });
    if (file.includes("scoped")) await phone.evaluate(() => document.documentElement.classList.add("peak"));
    await phone.click("#menu-button");
    await phone.click("#panel-toggle");
    const toggle = await rect(phone, "panel-toggle");
    [panel, header] = [await rect(phone, "panel"), await rect(phone, "button")];
    assert.equal(await phone.evaluate(() => document.getElementById("menu").matches(":popover-open")), true, "the menu stays open");
    assert.ok(panel.top >= toggle.bottom - 1, "below its label");
    assert.ok(header.top >= panel.bottom, `the links below it move down: ${header.top} ${panel.bottom}`);
    assert.ok(header.top - panel.bottom < 24, `no gap below the panel (${header.top - panel.bottom})`);
    assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 390);
    await phone.close();
  });
}

test("the search widget gets Peak's colors and keeps its place before its script ran", async () => {
  const page = await open();
  const s = await page.evaluate(() => {
    const cs = getComputedStyle(document.getElementById("search"));
    return { accent: cs.getPropertyValue("--sw-accent"), height: cs.height, width: cs.width };
  });
  assert.ok(s.accent);
  assert.ok(parseFloat(s.height) > 35 && parseFloat(s.width) > 200, JSON.stringify(s));
  await page.close();
  // In a folded menu: room for its results while it has the focus, and nothing above it moves
  const phone = await open({ width: 390 });
  await phone.evaluate(() => (document.getElementById("search").attachShadow({ mode: "open" }).innerHTML = "<input>"));
  await phone.click("#menu-button");
  const [button, menu] = [await rect(phone, "button"), await rect(phone, "menu")];
  await phone.locator("#search input").focus();
  assert.equal((await rect(phone, "button")).top - button.top, (await rect(phone, "menu")).top - menu.top);
  assert.ok(await phone.evaluate(() => { const m = document.getElementById("menu"); return m.scrollHeight - (document.getElementById("search").getBoundingClientRect().bottom - m.getBoundingClientRect().top + m.scrollTop) > 300; }));
  await phone.close();
});
