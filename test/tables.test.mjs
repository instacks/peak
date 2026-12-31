// Menu separators and group labels; table wrapper options: scroll, compact, striped, numeric,
// sticky header (Peak 1.9, docs/PLAN.md §7.3 step 5.7). Both builds.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, openFixture } from "./helpers.mjs";

let browser;
before(async () => {
  browser = await launch();
});
after(() => browser?.close());

const rect = (page, id) => page.evaluate((id) => document.getElementById(id).getBoundingClientRect().toJSON(), id);
const style = (page, id, prop) => page.evaluate(([id, prop]) => getComputedStyle(document.getElementById(id))[prop], [id, prop]);
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: menu separators are a thin rule, labels a small heading, in popover menus and dropdowns`, async () => {
    const page = await openFixture(browser, "tables.html", file);
    await page.click("#menu-button");
    const item = await rect(page, "item-1");
    const sep = await rect(page, "sep");
    assert.ok(sep.height <= 3 && sep.height > 0, `separator ${sep.height}px`);
    assert.ok(Math.abs(sep.width - (await rect(page, "menu")).width + 2) < 3, "runs across the menu");
    assert.equal(await style(page, "sep", "borderTopStyle"), "solid");
    assert.ok((await rect(page, "item-3")).top - sep.bottom < item.height, "no item's height of space");
    const [label, link] = [await style(page, "label", "fontSize"), await style(page, "item-1", "fontSize")];
    assert.ok(parseFloat(label) < parseFloat(link), "label is smaller");
    assert.equal(await style(page, "label", "textTransform"), "uppercase");
    assert.notEqual(await style(page, "label", "color"), await style(page, "item-1", "color"), "muted");
    await page.keyboard.press("Escape");

    await page.click("#dropdown summary");
    assert.ok((await rect(page, "d-sep")).height <= 3);
    assert.equal(await style(page, "d-label", "textTransform"), "uppercase");
    await page.close();
  });

  test(`${file}: a list inside a menu item is a second level, without a gap below it (B139)`, async () => {
    const page = await openFixture(browser, "tables.html", file);
    await page.click("#menu-button");
    assert.ok((await rect(page, "sub-1")).left > (await rect(page, "item-2")).left - 1, "not further out than its parent");
    const gap = (a, b) => page.evaluate(([a, b]) => document.getElementById(b).getBoundingClientRect().top - document.getElementById(a).getBoundingClientRect().bottom, [a, b]);
    const normal = await gap("item-1", "item-2");
    assert.ok(Math.abs((await gap("item-2", "sub-1")) - normal) < 1, "the sub-items follow their parent as any item");
    assert.ok(Math.abs((await gap("sub-1", "sub-2")) - normal) < 1);
    assert.ok(Math.abs((await gap("sub-2", "item-4")) - normal) < 1, `no gap after them (${await gap("sub-2", "item-4")}, others ${normal})`);
    await page.keyboard.press("Escape");
    await page.click("#dropdown summary");
    assert.ok(Math.abs((await gap("d-sub-1", "d-3")) - (await gap("d-1", "d-sub-1"))) < 1, "nor in a details dropdown");
    await page.close();
  });

  test(`${file}: .peak-table scrolls a wide table in its box; compact, striped, numeric`, async () => {
    for (const width of [1280, 390]) {
      const page = await openFixture(browser, "tables.html", file, { width });
      assert.equal(await overflow(page), 0, `the page doesn't scroll at ${width}px`);
      assert.ok(await page.evaluate(() => document.getElementById("wide").scrollWidth > document.getElementById("wide").clientWidth), "the wrapper does");
      await page.close();
    }
    const page = await openFixture(browser, "tables.html", file);
    const pad = (id) => style(page, id, "paddingTop").then(parseFloat);
    assert.ok((await pad("opts-td1")) < (await pad("plain-td")), "compact");
    assert.notEqual(await style(page, "opts-td1", "backgroundColor"), await style(page, "plain-td", "backgroundColor"), "striped");
    assert.equal(await style(page, "opts-td2", "textAlign"), "end");
    assert.equal(await style(page, "opts-th2", "textAlign"), "end", "the header too");
    assert.equal(await style(page, "opts-td2", "fontVariantNumeric"), "tabular-nums");
    assert.equal(await style(page, "opts-td1", "textAlign"), "start", "not the first column");
    assert.equal(await style(page, "opts-group", "textAlign"), "start", "nor a group label");
    assert.equal(await style(page, "plain-num", "textAlign"), "start", "only with .numeric");
    // The table has no margin of its own inside, the wrapper spaces it
    const after = await rect(page, "after");
    assert.ok(after.top - (await rect(page, "sticky")).bottom > 10);
    await page.close();
  });

  test(`${file}: .sticky-header keeps the header row in view inside a box of --peak-table-max-height`, async () => {
    const page = await openFixture(browser, "tables.html", file);
    const box = await rect(page, "sticky");
    assert.ok(Math.abs(box.height - 200) < 1, `capped at 200px: ${box.height}`);
    await page.evaluate(() => (document.getElementById("sticky").scrollTop = 400));
    const th = await rect(page, "sticky-th");
    assert.ok(Math.abs(th.top - box.top) < 1, "header at the top after scrolling");
    // The header covers the rows under it
    const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y).closest("thead") !== null, [th.left + 5, th.top + th.height / 2]);
    assert.ok(hit, "drawn over the rows");
    await page.close();
  });

  test(`${file}: a table in a Stacks built-in stack (Markdown, HTML) inside .peak-table scrolls and keeps its header, as without the wrapper (B44)`, async () => {
    const page = await openFixture(browser, "tables.html", file, { width: 600 });
    assert.equal(await overflow(page), 0, "the page doesn't scroll");
    assert.equal(await style(page, "s-in", "overflow"), "visible", "over Stacks' overflow: hidden");
    const box = await rect(page, "s-sticky");
    assert.ok(Math.abs(box.height - 200) < 1, `capped at 200px: ${box.height}`);
    const m = await page.evaluate(() => {
      const w = document.getElementById("s-sticky");
      w.scrollTop = 400;
      w.scrollLeft = 300;
      return { top: w.scrollTop, left: w.scrollLeft };
    });
    assert.deepEqual(m, { top: 400, left: 300 }, "the wrapper scrolls both ways");
    const th = await rect(page, "s-th");
    assert.ok(Math.abs(th.top - box.top) < 1, `header at the top after scrolling (${th.top} vs ${box.top})`);
    assert.ok(th.left < box.left - 250, "and moved sideways with the table");
    assert.equal(await style(page, "s-table", "marginBottom"), "0px", "no margin of its own inside");
    await page.close();
  });

  test(`${file}: in .peak-prose, .peak-table scrolls, not the table inside it; a table of its own still does (B152)`, async () => {
    const page = await openFixture(browser, "tables.html", file, { width: 600 });
    assert.equal(await overflow(page), 0, "the page doesn't scroll");
    assert.equal(await style(page, "p-table", "overflowX"), "visible", "one scroll box, the one that takes the focus");
    const m = await page.evaluate(() => {
      const w = document.getElementById("p-sticky");
      w.scrollTop = 400;
      w.scrollLeft = 300;
      return { top: w.scrollTop, left: w.scrollLeft };
    });
    assert.deepEqual(m, { top: 400, left: 300 }, "the wrapper scrolls both ways");
    const box = await rect(page, "p-sticky");
    const th = await rect(page, "p-th");
    assert.ok(Math.abs(th.top - box.top) < 1, `header at the top after scrolling (${th.top} vs ${box.top})`);
    assert.equal(await style(page, "p-bare", "overflowX"), "auto", "a table without the wrapper scrolls on its own");
    await page.close();
  });
}
