// What the conference example found (docs/PLAN.md B67–B70, §7.3): a schedule that stacks on a
// phone, a comparison table with a sticky first column, cells at the top and muted rows, vertical
// tabs, unavailable cards, buttons in card footers, outlined accent and contrast badges, and a
// sticky header with a second row, inline items in centered cards in a grid. Both builds.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, openFixture } from "./helpers.mjs";

let browser;
before(async () => {
  browser = await launch();
});
after(() => browser?.close());

const rect = (page, id) => page.evaluate((id) => document.getElementById(id).getBoundingClientRect().toJSON(), id);
const style = (page, id, prop, pseudo) =>
  page.evaluate(([id, prop, pseudo]) => getComputedStyle(document.getElementById(id), pseudo)[prop], [id, prop, pseudo ?? null]);

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: a stacked table is a table on a wide screen, cells at the top, a muted row`, async () => {
    const page = await openFixture(browser, "event.html", file);
    assert.equal(await style(page, "slot", "display"), "table-row");
    const [long, short] = [await rect(page, "cell-long"), await rect(page, "cell-short")];
    assert.equal(Math.round(long.top), Math.round(short.top), "same row");
    assert.equal(await style(page, "cell-short", "verticalAlign"), "top", ".align-start");
    assert.equal(await style(page, "cell-long", "content", "::before"), "none", "no label in the table");
    // The muted row: muted text on the sunken surface, like a flat card
    assert.equal(await style(page, "break-cell", "backgroundColor"), await style(page, "flat", "backgroundColor"));
    assert.notEqual(await style(page, "break-cell", "color"), await style(page, "body-text", "color"));
    await page.close();
  });

  test(`${file}: a stacked table becomes one block per row on a phone, cells labelled`, async () => {
    const page = await openFixture(browser, "event.html", file, { width: 390 });
    const main = await rect(page, "main");
    assert.equal(await style(page, "slot", "display"), "block");
    const [time, long, short] = [await rect(page, "slot-time"), await rect(page, "cell-long"), await rect(page, "cell-short")];
    assert.ok(time.bottom <= long.top + 0.5 && long.bottom <= short.top + 0.5, "the time, then one cell per line");
    assert.ok(Math.abs(long.width - short.width) < 1 && long.right <= main.right + 0.5, "full width, no sideways scroll");
    assert.equal(await style(page, "cell-long", "content", "::before"), '"Main stage"', "the label from data-peak-label");
    assert.equal(await style(page, "cell-long", "display", "::before"), "block");
    // The header row is hidden, but stays for screen readers (not display: none)
    const head = await rect(page, "sched-head");
    assert.ok(head.width <= 1 && head.height <= 1);
    assert.notEqual(await style(page, "sched-head", "display"), "none");
    // The muted row keeps its surface as a block: time and text side by side
    const [bt, bc] = [await rect(page, "break-time"), await rect(page, "break-cell")];
    assert.equal(Math.round(bt.top), Math.round(bc.top));
    assert.equal(await style(page, "break", "backgroundColor"), await style(page, "flat", "backgroundColor"));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.close();
  });

  test(`${file}: a sticky column stays while the table scrolls sideways, on a solid background`, async () => {
    const page = await openFixture(browser, "event.html", file);
    const before = await rect(page, "row-1");
    await page.evaluate(() => (document.getElementById("compare").scrollLeft = 300));
    const after = await rect(page, "row-1");
    assert.ok(Math.abs(before.left - after.left) < 0.5, `the row header stays: ${before.left} → ${after.left}`);
    for (const id of ["row-1", "row-2", "corner"]) {
      const bg = await style(page, id, "backgroundColor");
      assert.ok(!/\/ 0(\.\d+)?\)|rgba\(.*, 0(\.\d+)?\)|transparent/.test(bg), `${id} is solid: ${bg}`);
      assert.equal(await style(page, id, "position"), "sticky");
    }
    assert.notEqual(await style(page, "row-1", "backgroundImage"), "none", "the stripe laid over it");
    assert.notEqual(await style(page, "row-1", "boxShadow"), "none", "a line at its edge");
    assert.ok(+(await style(page, "corner", "zIndex")) >= +(await style(page, "row-1", "zIndex")));
    await page.close();
  });

  test(`${file}: vertical tabs are a column beside the panel from 768px, a list above it below (B91)`, async () => {
    let page = await openFixture(browser, "event.html", file);
    let [t1, t2, t3, p1] = [await rect(page, "tab-1"), await rect(page, "tab-2"), await rect(page, "tab-3"), await rect(page, "panel-1")];
    assert.ok(Math.abs(t1.left - t2.left) < 0.5 && t2.top >= t1.bottom - 0.5 && t3.top >= t2.bottom - 0.5, "a column");
    assert.ok(p1.left > Math.max(t1.right, t2.right, t3.right), "the panel beside the tabs");
    assert.ok(Math.abs(p1.top - t1.top) < 40, "level with the first tab");
    assert.notEqual(await style(page, "tab-1", "borderRightColor"), await style(page, "tab-2", "borderRightColor"), "the open tab is marked at its inline end");
    await page.close();
    page = await openFixture(browser, "event.html", file, { width: 390 });
    [t1, t2, t3, p1] = [await rect(page, "tab-1"), await rect(page, "tab-2"), await rect(page, "tab-3"), await rect(page, "panel-1")];
    assert.ok(Math.abs(t1.left - t2.left) < 0.5 && t2.top >= t1.bottom - 0.5 && t3.top >= t2.bottom - 0.5, "a list, one tab per line");
    assert.ok(p1.top >= t3.bottom - 0.5, "the open panel below the last tab");
    assert.notEqual(await style(page, "tab-1", "borderLeftColor"), await style(page, "tab-2", "borderLeftColor"), "the open tab is marked at its start");
    // Long labels can't push the page sideways (a row couldn't be narrower than its words)
    await page.evaluate(() => document.querySelectorAll("#vtabs summary").forEach((s, i) => (s.textContent = ["Accessibility and access", "Transportation and parking", "Recordings and slides", "Sponsorship packages"][i] ?? s.textContent)));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll with long labels");
    await page.click("#tab-2");
    assert.ok(await page.evaluate(() => document.querySelector("#vtabs > details:nth-of-type(2)").open), "a tab still opens its panel");
    const p2 = await page.evaluate(() => document.querySelector("#vtabs > details:nth-of-type(2) > p").getBoundingClientRect().toJSON());
    assert.ok(p2.top >= (await rect(page, "tab-3")).bottom - 0.5, "the other panel takes the same place");
    await page.close();
  });

  test(`${file}: an unavailable card is flat and muted, its card link takes no clicks, its badge keeps its colors`, async () => {
    const page = await openFixture(browser, "event.html", file);
    assert.equal(await style(page, "sold", "backgroundColor"), await style(page, "flat", "backgroundColor"));
    assert.notEqual(await style(page, "sold-heading", "color"), await style(page, "open-heading", "color"));
    assert.equal(await style(page, "sold-link", "pointerEvents"), "none");
    assert.notEqual(await style(page, "sold-badge", "backgroundColor"), await style(page, "sold", "backgroundColor"));
    await page.close();
  });

  test(`${file}: a button in a card footer has no bottom margin; footers in a row line up (B67)`, async () => {
    const page = await openFixture(browser, "event.html", file);
    assert.equal(await style(page, "sold-button", "marginBottom"), "0px");
    const [fb, fl] = [await rect(page, "footer-button"), await rect(page, "footer-link")];
    assert.ok(Math.abs(fb.top - fl.top) < 1 && Math.abs(fb.height - fl.height) < 1, `same footer: ${fb.top}/${fb.height} and ${fl.top}/${fl.height}`);
    await page.close();
  });

  test(`${file}: a centered card in a grid centers its avatar too (B70)`, async () => {
    const page = await openFixture(browser, "event.html", file);
    const [card, avatar] = [await rect(page, "speaker"), await rect(page, "speaker-avatar")];
    assert.ok(Math.abs(card.left + card.width / 2 - (avatar.left + avatar.width / 2)) < 1, "centered");
    const [end, endAvatar] = [await rect(page, "speaker-end"), await rect(page, "end-avatar")];
    const pad = parseFloat(await style(page, "speaker-end", "paddingRight"));
    assert.ok(Math.abs(end.right - pad - endAvatar.right) < 1, "at the end");
    await page.close();
  });

  test(`${file}: outlined accent and contrast badges take the page's colors (B68)`, async () => {
    for (const colorScheme of ["light", "dark"]) {
      const page = await openFixture(browser, "event.html", file, { colorScheme });
      assert.equal(await style(page, "accent-outline", "color"), await style(page, "accent-text", "color"), colorScheme);
      assert.equal(await style(page, "contrast-outline", "color"), await style(page, "contrast-text", "color"), colorScheme);
      await page.close();
    }
  });

  test(`${file}: a target clears a sticky header with a tab nav row (B69)`, async () => {
    for (const width of [1280, 390]) {
      const page = await openFixture(browser, "event.html", file, { width });
      await page.evaluate(() => document.getElementById("target").scrollIntoView());
      const [header, target] = [await rect(page, "header"), await rect(page, "target")];
      assert.ok(target.top >= header.bottom, `${width}px: the target at ${target.top}, the header ends at ${header.bottom}`);
      await page.close();
    }
  });
}
