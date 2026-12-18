// What the design-studio example found (docs/PLAN.md B63–B65, §7.3): layouts on lists, a cluster
// on a nav, large display type, facts as a definition list and images that break out of the
// text column. Both builds.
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
const px = async (page, id, prop) => parseFloat(await style(page, id, prop));
const rootPx = (page) => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
// The content box of an element: where a breakout may reach
const contentBox = (page, id) =>
  page.evaluate((id) => {
    const el = document.getElementById(id);
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return { left: r.left + parseFloat(s.paddingLeft), right: r.right - parseFloat(s.paddingRight) };
  }, id);

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: a layout on a list has no markers and no indent (B63)`, async () => {
    const page = await openFixture(browser, "studio.html", file, { width: 390 });
    for (const id of ["logos", "list-grid"]) assert.equal(await style(page, id, "paddingInlineStart"), "0px", id);
    assert.equal(await style(page, "logo-1", "listStyleType"), "none");
    assert.equal(await style(page, "grid-item", "listStyleType"), "none");
    const [main, logo1, logo2] = [await contentBox(page, "main"), await rect(page, "logo-1"), await rect(page, "logo-2")];
    assert.ok(Math.abs(logo1.left - main.left) < 0.5, "the first item starts at the edge");
    assert.equal(Math.round(logo1.top), Math.round(logo2.top), "two logos fit in one row on a phone");
    await page.close();
  });

  test(`${file}: a cluster on a nav starts at the start (B65)`, async () => {
    const page = await openFixture(browser, "studio.html", file);
    const [main, first, third] = [await contentBox(page, "main"), await rect(page, "chip-1"), await rect(page, "chip-3")];
    assert.ok(Math.abs(first.left - main.left) < 0.5);
    assert.ok(third.right < main.left + 400, "not spread across the row");
    await page.close();
  });

  test(`${file}: display type runs from the minimum to a large maximum, the defaults as before (B64)`, async () => {
    for (const width of [1400, 900, 390]) {
      const page = await openFixture(browser, "studio.html", file, { width });
      const r = await rootPx(page);
      const [big, def] = [await px(page, "display-big", "fontSize"), await px(page, "display-default", "fontSize")];
      if (width === 1400) assert.ok(Math.abs(big - 7 * r) < 0.5, `the maximum on a wide screen: ${big}px (root ${r}px)`);
      if (width === 900) assert.ok(big > 4 * r && big < 6 * r, `in between at 900px: ${big}px`);
      if (width === 390) assert.ok(Math.abs(big - 3 * r) < 0.5, `the minimum on a phone: ${big}px`);
      // The old formula, clamp(min, 1rem + 4vw, max), for the default inputs
      const old = Math.min(3.5 * r, Math.max(2.25 * r, r + 0.04 * width));
      assert.ok(Math.abs(def - old) < 0.5, `the defaults as before at ${width}px: ${def}px, was ${old}px`);
      await page.close();
    }
  });

  test(`${file}: facts put the label above a value in body text`, async () => {
    const page = await openFixture(browser, "studio.html", file);
    const [dt, dd] = [await rect(page, "fact-dt"), await rect(page, "fact-dd")];
    assert.ok(dt.bottom <= dd.top + 0.5, "label first");
    assert.equal(await style(page, "fact-dd", "fontSize"), await style(page, "body-text", "fontSize"));
    assert.equal(await style(page, "fact-dd", "fontWeight"), await style(page, "body-text", "fontWeight"));
    assert.equal(await style(page, "fact-dd", "marginLeft"), "0px", "no indent");
    await page.close();
  });

  test(`${file}: a breakout is as wide as the prose's parent, its image fills it, no sideways scroll`, async () => {
    for (const width of [1280, 390]) {
      const page = await openFixture(browser, "studio.html", file, { width });
      const [main, prose, p, fig, img] = [
        await contentBox(page, "main"),
        await rect(page, "prose"),
        await rect(page, "prose-p"),
        await rect(page, "breakout"),
        await rect(page, "breakout-img"),
      ];
      assert.ok(Math.abs(fig.left - main.left) < 0.5 && Math.abs(fig.right - main.right) < 0.5, `centered prose at ${width}px`);
      assert.ok(Math.abs(img.width - fig.width) < 0.5, "the image fills the figure");
      if (width > 1000) assert.ok(p.width < fig.width - 200, "the text stays in its column");
      assert.ok(Math.abs(prose.left + prose.width / 2 - (main.left + main.right) / 2) < 1, "the prose stays centered");
      const start = await rect(page, "breakout-start");
      assert.ok(Math.abs(start.left - main.left) < 0.5 && Math.abs(start.right - main.right) < 0.5, "start-aligned prose");
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), "no sideways scroll");
      await page.close();
    }
  });
}
