// Peak's scripts as a page uses them, all of them loaded (peak.js), in the global and scoped builds:
// inside a modal dialog (everything outside it is inert), with content added after the page has
// loaded, two of a kind, targets that aren't there, the keyboard and where the focus goes.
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

async function open(build, { file = "live.html", query = "", ...options } = {}) {
  const page = await browser.newPage(options);
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e)));
  const params = new URLSearchParams(query);
  if (build === "scoped") params.set("build", "scoped");
  await page.goto(site.url(`/test/fixtures/${file}${params.size ? `?${params}` : ""}`));
  return page;
}
const showModal = (page, id) => page.evaluate((id) => document.getElementById(id).showModal(), id);
// Waits until a live region says the text, and gives the dialog it is in ("body" outside of one)
const saidIn = async (page, text) => {
  const region = await page.waitForFunction((t) => [...document.querySelectorAll('[role="status"], [role="alert"]')].find((r) => r.textContent.includes(t)), text, { timeout: 3000 });
  return region.evaluate((r) => r.closest("dialog")?.id ?? "body");
};

for (const build of ["global", "scoped"]) {
  test(`${build}: status messages are in the open modal dialog, the topmost of two, and in the page again after it (B111)`, async () => {
    const page = await open(build);
    await showModal(page, "outer");
    await page.click("#outer-copy");
    assert.equal(await saidIn(page, "Copied"), "outer", "peak-copy.js");
    await page.click("#outer-chip");
    assert.equal(await saidIn(page, "1 of 2 shown"), "outer", "peak-filter.js");
    await page.fill("#outer-note", "1234");
    assert.equal(await saidIn(page, "1 left here"), "outer", "peak-form.js");
    await page.click("#outer-toast");
    assert.equal(await saidIn(page, "Saved."), "outer", "peak-toast.js");

    await page.click("#open-inner");
    await page.click("#inner-copy");
    await page.waitForFunction(() => document.querySelector('#inner [role="status"]')?.textContent === "Copied");
    // Nothing of the inner one has the focus: still the topmost
    await page.evaluate(() => {
      document.activeElement.blur();
      document.querySelector("#inner-toast").dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await page.waitForFunction(() => [...document.querySelectorAll('#inner [role="status"]')].some((r) => r.textContent === "Saved."));

    await page.click("#inner-close");
    await page.click("#outer-close-toast");
    await page.waitForFunction(() => [...document.querySelectorAll('body > [role="status"]')].some((r) => r.textContent === "Saved."), null, { timeout: 3000 });
    assert.deepEqual(page.errors, []);
    await page.close();
  });
}
