// Truncate and clamp, skeletons, counters, meta line, table of contents, timeline (Peak 1.9,
// docs/PLAN.md §7.3 step 5.8). Both builds.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, openFixture, contrast } from "./helpers.mjs";

let browser;
before(async () => {
  browser = await launch();
});
after(() => browser?.close());

const rect = (page, id) => page.evaluate((id) => document.getElementById(id).getBoundingClientRect().toJSON(), id);
const style = (page, id, prop, pseudo) =>
  page.evaluate(([id, prop, pseudo]) => getComputedStyle(document.getElementById(id), pseudo)[prop], [id, prop, pseudo ?? null]);
const lineHeight = (page, id) => style(page, id, "lineHeight").then(parseFloat);
const rgb = (page, id, prop) =>
  page.evaluate(([id, prop]) => {
    const c = document.createElement("canvas").getContext("2d");
    c.fillStyle = getComputedStyle(document.getElementById(id))[prop];
    c.fillRect(0, 0, 1, 1);
    const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
    return { r, g, b };
  }, [id, prop]);

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: .peak-truncate cuts one line; .peak-clamp shows --peak-lines lines`, async () => {
    const page = await openFixture(browser, "content.html", file);
    const lh = await lineHeight(page, "truncate");
    assert.ok((await rect(page, "truncate")).height < lh * 1.5, "one line");
    assert.equal(await style(page, "truncate", "textOverflow"), "ellipsis");
    assert.ok(await page.evaluate(() => document.getElementById("truncate").scrollWidth > document.getElementById("truncate").clientWidth));
    const clh = await lineHeight(page, "clamp");
    assert.ok(Math.abs((await rect(page, "clamp")).height - 2 * clh) < 2, "two lines");
    assert.ok((await rect(page, "unclamped")).height > 3 * clh, "the same text runs longer unclamped");
    await page.close();
  });

  test(`${file}: skeletons: a box at --peak-ratio, lines of text, a circle; shimmer only with motion`, async () => {
    for (const reducedMotion of ["no-preference", "reduce"]) {
      const page = await openFixture(browser, "content.html", file, { reducedMotion });
      const box = await rect(page, "sk-box");
      assert.ok(Math.abs(box.width / box.height - 16 / 9) < 0.01, "16 / 9");
      const lh = await lineHeight(page, "sk-text");
      assert.ok(Math.abs((await rect(page, "sk-text")).height - 3 * lh) < 1, "three lines");
      assert.notEqual(await style(page, "sk-text", "maskImage"), "none", "drawn as bars");
      const circle = await rect(page, "sk-circle");
      assert.ok(Math.abs(circle.width - circle.height) < 0.5 && circle.width > 20);
      assert.equal(await style(page, "sk-circle", "borderRadius"), "50%");
      assert.equal(await style(page, "sk-h", "visibility"), "hidden", "content inside isn't shown");
      assert.ok((await rect(page, "sk-content")).height >= (await rect(page, "sk-h")).height, "but keeps its size");
      const animation = await style(page, "sk-box", "animationName");
      assert.equal(animation, reducedMotion === "reduce" ? "none" : "peak-skeleton");
      await page.close();
    }
  });

  test(`${file}: a counter sits on the top end corner, readable, a dot when empty; mirrored in RTL`, async () => {
    for (const dir of ["ltr", "rtl"]) {
      const page = await openFixture(browser, "content.html", file);
      await page.evaluate((dir) => document.documentElement.setAttribute("dir", dir), dir);
      const [btn, c] = [await rect(page, "btn"), await rect(page, "counter")];
      const cornerX = dir === "ltr" ? btn.right : btn.left;
      assert.ok(Math.abs(c.left + c.width / 2 - cornerX) < 1.5 && Math.abs(c.top + c.height / 2 - btn.top) < 1.5, `${dir}: centered on the corner`);
      assert.ok(c.width >= c.height, "at least round");
      const ratio = contrast(await rgb(page, "counter", "color"), await rgb(page, "counter", "backgroundColor"));
      assert.ok(ratio >= 4.5, `contrast ${ratio.toFixed(2)}`);
      const dot = await rect(page, "dot");
      assert.ok(dot.width < 12 && Math.abs(dot.width - dot.height) < 0.5, "empty: a dot");
      assert.equal(await style(page, "btn", "position"), "relative");
      await page.close();
    }
  });

  test(`${file}: meta line: muted items with dots between, none after the avatar; the name in the text color`, async () => {
    const page = await openFixture(browser, "content.html", file);
    const before = (id) => style(page, id, "content", "::before");
    assert.equal(await before("meta-name"), "none", "no dot after the avatar");
    assert.match(await before("meta-date"), /·/);
    assert.match(await before("meta-time"), /·/);
    const [name, date] = [await rect(page, "meta-name"), await rect(page, "meta-date")];
    assert.ok(Math.abs(name.top + name.height / 2 - (date.top + date.height / 2)) < 2, "one row");
    assert.notEqual(await style(page, "meta-name", "color"), await style(page, "meta-date", "color"));
    assert.ok((await rect(page, "meta-avatar")).height < 40, "a small avatar");
    await page.close();
  });

  test(`${file}: TOC: a column of links, nested levels indented, the current one marked`, async () => {
    const page = await openFixture(browser, "content.html", file);
    const [a, b, c] = [await rect(page, "toc-a"), await rect(page, "toc-b"), await rect(page, "toc-c")];
    assert.ok(a.top < b.top && b.top < c.top, "stacked");
    assert.ok(b.left > a.left + 5, "nested is indented");
    assert.ok(Math.abs(a.left - c.left) < 1);
    assert.notEqual(await style(page, "toc-b", "color"), await style(page, "toc-a", "color"), "current marked");
    assert.notEqual(await style(page, "toc-b", "borderLeftColor"), await style(page, "toc-a", "borderLeftColor"));
    await page.close();
  });

  test(`${file}: timeline: a dot on each point, centered on the line`, async () => {
    const page = await openFixture(browser, "content.html", file, { width: 390 });
    for (const [dt, dd] of [["t-dt1", "t-dd1"], ["t-dt2", "t-dd2"]]) {
      const dot = await page.evaluate((id) => {
        const el = document.getElementById(id);
        const s = getComputedStyle(el, "::before");
        const r = el.getBoundingClientRect();
        return { left: r.left + parseFloat(s.left), width: parseFloat(s.width) };
      }, dt);
      const ddRect = await rect(page, dd);
      const line = parseFloat(await style(page, dd, "borderLeftWidth"));
      assert.ok(line >= 2, "a line");
      assert.ok(Math.abs(dot.left + dot.width / 2 - (ddRect.left + line / 2)) < 0.75, `${dt}: dot over the line`);
      const text = await page.evaluate((id) => {
        const el = document.getElementById(id);
        const s = getComputedStyle(el);
        return el.getBoundingClientRect().left + parseFloat(s.borderLeftWidth) + parseFloat(s.paddingLeft);
      }, dd);
      const dtText = await page.evaluate((id) => {
        const el = document.getElementById(id);
        return el.getBoundingClientRect().left + parseFloat(getComputedStyle(el).paddingLeft);
      }, dt);
      assert.ok(Math.abs(text - dtText) < 1, "entry text lines up with the point's text");
    }
    await page.close();
  });
}
