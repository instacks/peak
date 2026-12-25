// peak-copy.js (src/js/) and its button (src/components/copy.css), in the global and scoped builds:
// a button in each code block that stays in its corner while the code scrolls, the text it copies,
// the words (and where they come from), command buttons, the fallback when the browser refuses.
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

async function open(build, { clipboard = true, touch = false } = {}) {
  // hasTouch: a phone, (hover: none)
  const context = await browser.newContext({ viewport: { width: 700, height: 900 }, hasTouch: touch });
  if (clipboard) await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const page = await context.newPage();
  await page.goto(site.url(`/test/fixtures/copy.html${build === "scoped" ? "?build=scoped" : ""}`));
  await page.waitForLoadState("load");
  return page;
}
const clipboard = (page) => page.evaluate(() => navigator.clipboard.readText());

for (const build of ["global", "scoped"]) {
  test(`${build}: a button in every code block asked for, none twice, none in CSV, none with "off"`, async () => {
    const page = await open(build);
    const buttons = await page.evaluate(() =>
      Object.fromEntries([...document.querySelectorAll("pre")].map((pre) => [pre.id, [...pre.querySelectorAll(":scope > .peak-copy > button")].map((b) => b.textContent)])),
    );
    assert.deepEqual(buttons, {
      long: ["Copy"],
      plain: ["Copy"],
      rtl: ["Copy"],
      hidden: ["Copy"],
      "cms-1": ["Kopieren"],
      "cms-2": ["Kopieren"],
      off: [],
      "grid-a": ["Copy"],
      "grid-b": ["Copy"],
    });
    // CSV still became a table, without a button's word in it
    assert.deepEqual(await page.$$eval("#csv td", (tds) => tds.map((td) => td.textContent)), ["Basic", "9.00"]);
    // The grid still has two items: the button sits inside each block
    assert.equal(await page.$eval("#grid", (g) => g.children.length), 2);
    await page.context().close();
  });

  test(`${build}: the button stays in the block's top end corner while the code scrolls both ways; RTL at the left`, async () => {
    const page = await open(build);
    const corner = (id) =>
      page.$eval(`#${id}`, (pre) => {
        const p = pre.getBoundingClientRect();
        const b = pre.querySelector(".peak-copy > button").getBoundingClientRect();
        return { top: Math.round(b.top - p.top), end: Math.round(p.right - b.right), start: Math.round(b.left - p.left), size: Math.round(b.width) };
      });
    const before = await corner("long");
    assert.ok(before.top > 0 && before.top < 16 && before.end > 0 && before.end < 16, JSON.stringify(before));
    await page.$eval("#long", (pre) => pre.scrollTo(pre.scrollWidth, 60));
    assert.ok(await page.$eval("#long", (pre) => pre.scrollLeft > 200 && pre.scrollTop > 20), "the block scrolled");
    assert.deepEqual(await corner("long"), before, "same place after scrolling");
    const rtl = await corner("rtl");
    assert.ok(rtl.start > 0 && rtl.start < 16 && rtl.top > 0, JSON.stringify(rtl));
    // It takes no room: the first line starts where it did, the block is no wider
    assert.equal(await page.$eval("#plain", (pre) => pre.scrollWidth <= pre.clientWidth), true);
    // Hidden with its block
    assert.equal(await page.$eval("#hidden .peak-copy > button", (b) => b.getClientRects().length), 0);
    await page.context().close();
  });

  test(`${build}: a one-line block without <code> has room for the button`, async () => {
    const page = await open(build);
    const fit = await page.$eval("#plain", (pre) => {
      const p = pre.getBoundingClientRect();
      const b = pre.querySelector(".peak-copy > button").getBoundingClientRect();
      return b.bottom <= p.bottom;
    });
    assert.equal(fit, true);
    await page.context().close();
  });

  test(`${build}: it copies the code without the button; "Copied", data-peak-copied and a status message, then back`, async () => {
    const page = await open(build);
    await page.hover("#long");
    await page.click("#long .peak-copy > button");
    assert.equal(await clipboard(page), "@layer blades, peak.tokens, peak.base, peak.layout, peak.components, peak.utilities; /* a long line that scrolls sideways, far beyond the block */\n:root {\n  --peak-hue: 250;\n  --peak-chroma: 0.16;\n  --peak-radius: 0.375rem;\n}");
    const button = page.locator("#long .peak-copy > button");
    assert.equal(await button.textContent(), "Copied");
    assert.equal(await button.getAttribute("data-peak-copied"), "");
    await page.waitForFunction(() => document.querySelector('[role="status"]')?.textContent === "Copied");
    await page.click("#plain .peak-copy > button");
    assert.equal(await clipboard(page), "no code element");
    await page.click("#cms-2 .peak-copy > button");
    assert.equal(await clipboard(page), "two");
    assert.equal(await page.textContent("#cms-2 .peak-copy > button"), "Kopiert");
    await page.waitForFunction(() => document.querySelector("#long .peak-copy > button").textContent === "Copy", null, { timeout: 4000 });
    assert.equal(await button.getAttribute("data-peak-copied"), null);
    await page.context().close();
  });

  test(`${build}: command buttons copy their target's text, a field's value, or their own value; markup stays`, async () => {
    const page = await open(build);
    await page.click("#copy-mail");
    assert.equal(await clipboard(page), "hello@example.com");
    assert.equal(await page.textContent("#copy-mail"), "Copied");
    await page.click("#copy-value");
    assert.equal(await clipboard(page), "SPRING24");
    assert.equal(await page.$eval("#copy-value", (b) => [b.querySelector("span") !== null, b.hasAttribute("data-peak-copied")].join()), "true,true", "an icon button keeps its markup and gets data-peak-copied");
    await page.fill("#area", "typed in the field");
    await page.click("#copy-area");
    assert.equal(await clipboard(page), "typed in the field");
    await page.context().close();
  });

  test(`${build}: with a mouse the button shows on hover and focus; without hover always`, async () => {
    const page = await open(build);
    const opacity = () => page.$eval("#cms-1 .peak-copy > button", (b) => getComputedStyle(b).opacity);
    await page.mouse.move(0, 0);
    await page.waitForTimeout(300);
    assert.equal(await opacity(), "0");
    await page.hover("#cms-1");
    await page.waitForTimeout(300);
    assert.equal(await opacity(), "1");
    await page.mouse.move(0, 0);
    await page.focus("#cms-1 .peak-copy > button");
    await page.waitForTimeout(300);
    assert.equal(await opacity(), "1", "keyboard focus shows it");
    await page.context().close();
    const touch = await open(build, { touch: true });
    assert.equal(await touch.evaluate(() => matchMedia("(hover: none)").matches), true);
    await touch.mouse.move(0, 0);
    assert.equal(await touch.$eval("#cms-1 .peak-copy > button", (b) => getComputedStyle(b).opacity), "1");
    // The code starts below the button
    const below = await touch.$eval("#cms-1", (pre) => {
      const b = pre.querySelector(".peak-copy > button").getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(pre.querySelector("code"));
      return range.getClientRects()[0].top >= b.bottom;
    });
    assert.equal(below, true);
    await touch.context().close();
  });
}

test("refused by the browser: the code is selected for the visitor and the button says how to copy", async () => {
  const page = await open("global", { clipboard: false });
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("denied")) } });
    document.execCommand = () => false;
  });
  await page.click("#cms-1 .peak-copy > button");
  assert.equal(await page.textContent("#cms-1 .peak-copy > button"), "Press Ctrl+C");
  assert.equal(await page.getAttribute("#cms-1 .peak-copy > button", "data-peak-copied"), "failed");
  assert.equal(await page.evaluate(() => getSelection().toString()), "one");
  await page.context().close();
});

test("no Clipboard API (a page on plain http): the older copy command is used", async () => {
  const page = await open("global", { clipboard: false });
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
    window.copied = [];
    document.execCommand = (name) => {
      window.copied.push([name, document.activeElement.value]);
      return true;
    };
  });
  await page.click("#cms-2 .peak-copy > button");
  assert.deepEqual(await page.evaluate(() => window.copied), [["copy", "two"]]);
  assert.equal(await page.textContent("#cms-2 .peak-copy > button"), "Kopiert");
  assert.equal(await page.evaluate(() => document.querySelectorAll("textarea").length), 1, "the helper field is gone");
  await page.context().close();
});

test("print: no copy buttons", async () => {
  const page = await open("global");
  await page.emulateMedia({ media: "print" });
  assert.equal(await page.$eval("#long .peak-copy", (s) => getComputedStyle(s).display), "none");
  await page.context().close();
});
