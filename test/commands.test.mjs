// peak-commands.js (src/js/): command/commandfor and closedby="any" in browsers without them.
// Chromium has both, so the test removes them before the page loads, as an older browser would
// lack them, and checks the script stands in. With them in place, the script must stay out of the way.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, fixtureUrl } from "./helpers.mjs";

let browser;
before(async () => {
  browser = await launch();
});
after(() => browser?.close());

async function open({ native }) {
  const page = await browser.newPage();
  if (!native) {
    await page.addInitScript(() => {
      delete HTMLButtonElement.prototype.command;
      delete HTMLButtonElement.prototype.commandForElement;
      delete HTMLDialogElement.prototype.closedBy;
      // Without the API the browser ignores the attributes: stop its own handling as well
      document.addEventListener("command", (e) => e.preventDefault(), true);
    });
  }
  await page.goto(fixtureUrl("commands.html"));
  await page.waitForLoadState("load");
  return page;
}

const isOpen = (page) => page.evaluate(() => document.getElementById("dialog").open);

for (const native of [false, true]) {
  test(`dialog opens and closes with command/commandfor (${native ? "native" : "the script stands in"})`, async () => {
    const page = await open({ native });
    if (!native) assert.equal(await page.evaluate(() => "command" in HTMLButtonElement.prototype), false, "API removed");
    await page.click("#open");
    assert.equal(await isOpen(page), true, "opened");
    assert.equal(await page.evaluate(() => document.getElementById("dialog").matches(":modal")), true, "as a modal");
    await page.click("#close");
    assert.equal(await isOpen(page), false, "closed by its button");

    await page.click("#open");
    await page.mouse.click(5, 5);
    assert.equal(await isOpen(page), false, "closedby=any: a click outside closes it");

    await page.click("#toggle");
    assert.equal(await page.evaluate(() => document.getElementById("pop").matches(":popover-open")), true, "toggle-popover");
    await page.close();
  });
}

for (const native of [false, true]) {
  test(`--peak-dismiss hides a banner; data-peak-dismiss="remember" keeps it hidden (${native ? "native" : "the script stands in"})`, async () => {
    const page = await open({ native });
    const shown = (id) => page.evaluate((id) => getComputedStyle(document.getElementById(id)).display !== "none", id);
    await page.evaluate(() => localStorage.clear());
    assert.equal(await shown("banner"), true);
    await page.click("#banner-close");
    assert.equal(await shown("banner"), false, "closed");
    await page.click("#kept-close");
    assert.equal(await shown("kept"), false, "closed");
    await page.reload();
    await page.waitForLoadState("load");
    assert.equal(await shown("banner"), true, "a plain one is back on the next page");
    assert.equal(await shown("kept"), false, "a remembered one stays hidden");
    assert.equal(await page.evaluate(() => document.getElementById("kept").hidden), true);
    await page.evaluate(() => localStorage.clear());
    await page.close();
  });
}

for (const native of [false, true]) {
  test(`--peak-collapse toggles data-peak-collapsed and aria-expanded; data-peak-collapse="remember" keeps it (${native ? "native" : "the script stands in"})`, async () => {
    const page = await open({ native });
    await page.evaluate(() => localStorage.clear());
    const state = (id) => page.evaluate((id) => [document.getElementById(id).hasAttribute("data-peak-collapsed"), document.getElementById(`${id}-toggle`).getAttribute("aria-expanded")], id);
    assert.deepEqual(await state("side"), [false, "true"], "aria-expanded set from the start");
    await page.click("#side-toggle");
    await page.click("#side2-toggle");
    assert.deepEqual(await state("side"), [true, "false"]);
    assert.deepEqual(await state("side2"), [true, "false"]);
    await page.reload();
    await page.waitForLoadState("load");
    assert.deepEqual(await state("side"), [true, "false"], "remembered");
    assert.deepEqual(await state("side2"), [false, "true"], "not remembered");
    await page.click("#side-toggle");
    assert.deepEqual(await state("side"), [false, "true"]);
    await page.reload();
    await page.waitForLoadState("load");
    assert.deepEqual(await state("side"), [false, "true"], "expanded is remembered too");
    await page.evaluate(() => localStorage.clear());
    await page.close();
  });
}

test("Escape closes a tooltip until the pointer and the focus have left; it stays while the pointer is on it (WCAG 1.4.13)", async () => {
  const page = await open({ native: true });
  await page.locator("#tip").scrollIntoViewIfNeeded();
  const shown = () => page.evaluate(() => getComputedStyle(document.getElementById("tip"), "::before").display !== "none");
  const box = await page.locator("#tip").boundingBox();
  const middle = box.x + box.width / 2;
  await page.mouse.move(middle, box.y + box.height / 2);
  assert.equal(await shown(), true, "on hover");
  await page.mouse.move(middle, box.y - 2);
  assert.equal(await shown(), true, "between the button and the bubble");
  await page.mouse.move(middle, box.y - 14);
  assert.equal(await shown(), true, "on the bubble");
  await page.keyboard.press("Escape");
  assert.equal(await shown(), false, "Escape");
  await page.mouse.move(5, 5);
  await page.focus("#tip");
  assert.equal(await shown(), true, "the next time it opens again, by keyboard too");
  await page.keyboard.press("Escape");
  assert.equal(await shown(), false);
  await page.focus("#other");
  await page.focus("#tip");
  assert.equal(await shown(), true);
  await page.close();
});
