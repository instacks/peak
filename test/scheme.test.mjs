// The light/dark button (src/components/scheme.css, peak-scheme.js): one click changes the scheme,
// and a click back to the scheme the page has anyway forgets the choice. Both builds.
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

async function open(build, { colorScheme = "light", query = "", width = 1280 } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, colorScheme });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e)));
  await page.goto(site.url(`/test/fixtures/scheme.html?build=${build}${query}`));
  page.done = async () => {
    assert.deepEqual(page.errors, []);
    await context.close();
  };
  return page;
}

const state = (page) =>
  page.evaluate(() => ({
    theme: document.documentElement.getAttribute("data-theme"),
    saved: localStorage.getItem("peak-scheme"),
    pressed: document.getElementById("switch").getAttribute("aria-pressed"),
    select: document.getElementById("select").value,
    own: document.getElementById("own").getAttribute("data-theme"),
  }));
// The browser tells the page of the system's change with the next frame
const system = async (page, colorScheme) => {
  await page.emulateMedia({ colorScheme });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
};
const icon = (page) => page.evaluate(() => getComputedStyle(document.getElementById("switch"), "::before").maskImage);

for (const build of ["global", "scoped"]) {
  for (const [colorScheme, other] of [["light", "dark"], ["dark", "light"]]) {
    test(`${build}: on a ${colorScheme} system a click chooses ${other}, the next one follows the system again`, async () => {
      const page = await open(build, { colorScheme });
      const start = { theme: null, saved: null, pressed: String(colorScheme === "dark"), select: "", own: "dark" };
      assert.deepEqual(await state(page), start);
      const first = await icon(page);
      await page.click("#switch");
      const chosen = { theme: other, saved: other, pressed: String(other === "dark"), select: other, own: other };
      assert.deepEqual(await state(page), chosen);
      assert.notEqual(await icon(page), first, "the other icon");
      await page.reload();
      assert.deepEqual(await state(page), chosen, "remembered");
      await page.click("#switch");
      assert.deepEqual(await state(page), start, "nothing is saved, and a part with a scheme of its own has it back");
      await page.done();
    });
  }

  test(`${build}: the button follows the system while the page is open, until a scheme is chosen`, async () => {
    const page = await open(build);
    await system(page, "dark");
    assert.equal((await state(page)).pressed, "true");
    await page.click("#switch");
    await system(page, "light");
    assert.deepEqual([(await state(page)).pressed, (await state(page)).saved], ["false", "light"]);
    await system(page, "dark");
    assert.equal((await state(page)).pressed, "false", "light was chosen");
    await page.done();
  });

  test(`${build}: on a page that is dark by default, light is the choice and dark isn't`, async () => {
    const page = await open(build, { query: "&default=dark" });
    assert.deepEqual([(await state(page)).theme, (await state(page)).pressed], ["dark", "true"]);
    await page.click("#switch");
    assert.deepEqual([(await state(page)).theme, (await state(page)).saved], ["light", "light"]);
    await page.click("#switch");
    assert.deepEqual([(await state(page)).theme, (await state(page)).saved], ["dark", null]);
    await page.done();
  });

  test(`${build}: the button and a select stay in sync, and Auto of the select is the system's scheme`, async () => {
    const page = await open(build, { query: "&default=dark" });
    await page.selectOption("#select", "light");
    assert.equal((await state(page)).pressed, "false");
    await page.selectOption("#select", "");
    assert.deepEqual([(await state(page)).theme, (await state(page)).saved, (await state(page)).pressed], [null, "", "false"]);
    await page.click("#switch");
    assert.deepEqual([(await state(page)).theme, (await state(page)).saved, (await state(page)).pressed], ["dark", null, "true"]);
    await page.done();
  });

  test(`${build}: works with the keyboard, shows its focus, and is hidden without the script`, async () => {
    const page = await open(build);
    await page.focus("#link");
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.id), "switch");
    assert.notEqual(await page.$eval("#switch", (b) => getComputedStyle(b).outlineStyle), "none");
    await page.keyboard.press("Space");
    assert.equal((await state(page)).theme, "dark");
    await page.done();
    const plain = await open(build, { query: "&js=0" });
    assert.equal(await plain.isVisible("#switch"), false);
    await plain.done();
  });

  test(`${build}: other icons with --peak-scheme-light and --peak-scheme-dark, for the page or one button`, async () => {
    const page = await open(build);
    const svg = (name) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' id='${name}'/%3E")`;
    await page.evaluate(([light, dark]) => {
      document.documentElement.style.setProperty("--peak-scheme-light", light);
      document.getElementById("switch").style.setProperty("--peak-scheme-dark", dark);
    }, [svg("bulb"), svg("off")]);
    assert.match(await icon(page), /bulb/);
    await page.click("#switch");
    assert.match(await icon(page), /off/);
    await page.done();
  });

  test(`${build}: a button in the bar is a round target of 40px, level with the links, and makes it no taller`, async () => {
    const page = await open(build);
    const m = await page.evaluate(() => {
      const box = (e) => e.getBoundingClientRect();
      const [b, link, nav] = ["#switch", "#link", ".peak-site-nav"].map((s) => box(document.querySelector(s)));
      const tall = nav.height;
      document.querySelector(".peak-site-scheme").hidden = true;
      return { size: [b.width, b.height], off: b.top + b.height / 2 - (link.top + link.height / 2), tall, without: box(document.querySelector(".peak-site-nav")).height };
    });
    const px = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16);
    assert.deepEqual(m.size, [40 * px, 40 * px]);
    assert.ok(Math.abs(m.off) <= 1, `off by ${m.off}px`);
    assert.ok(Math.abs(m.tall - m.without) <= 1, `the bar is ${m.tall}px tall, ${m.without}px without the button`);
    await page.done();
  });

  test(`${build}: the icon ends where the bar does, and in a folded menu starts where the links do`, async () => {
    const page = await open(build);
    // The icon is centered in its button
    const edges = (id, from = page) => from.evaluate((id) => {
      const b = document.getElementById(id);
      const [box, size] = [b.getBoundingClientRect(), parseFloat(getComputedStyle(b, "::before").inlineSize)];
      const nav = b.closest(".peak-site-nav");
      return { start: box.left + (box.width - size) / 2, end: box.right - (box.width - size) / 2, bar: nav.getBoundingClientRect().right - parseFloat(getComputedStyle(nav).paddingRight) };
    }, id);
    const plain = await edges("switch");
    const folds = await edges("folds-switch");
    assert.ok(Math.abs(folds.end - plain.end) <= 0.5, `with a menu ${folds.end}, without ${plain.end}`);
    for (const { end, bar } of [plain, folds]) assert.ok(bar - end >= -0.5 && bar - end < 8, `${bar - end}px to the edge`);
    await page.evaluate(() => document.getElementById("folds-switch").style.setProperty("--peak-icon-size", "2rem"));
    assert.ok(Math.abs((await edges("folds-switch")).end - folds.end) <= 0.5, "a bigger icon, too");
    await page.evaluate(() => document.getElementById("folds-switch").removeAttribute("style"));

    await page.done();

    // A phone's page of its own: a menu opened right after a resize is measured before it has its place
    const phone = await open(build, { width: 390 });
    await phone.click("#toggle");
    const text = await phone.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById("folds-link")); return r.getBoundingClientRect().left; });
    const menu = await edges("folds-switch", phone);
    assert.ok(Math.abs(menu.start - text) <= 1, `the icon at ${menu.start}, the links at ${text}`);
    await phone.done();
  });
}
