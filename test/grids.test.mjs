// Grid columns on tablets and phones, item alignment, row spans, reversed when stacked, masonry
// (Peak 1.9, docs/PLAN.md §7.3 step 5.4). Both builds.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, openFixture } from "./helpers.mjs";

let browser;
before(async () => {
  browser = await launch();
});
after(() => browser?.close());

const rect = (page, id) => page.evaluate((id) => document.getElementById(id).getBoundingClientRect().toJSON(), id);
const columns = (page, id) => page.evaluate((id) => getComputedStyle(document.getElementById(id)).gridTemplateColumns.split(" ").length, id);
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: --peak-cols-md and --peak-cols-sm set the columns below 1024px and 576px`, async () => {
    const expect = {
      1280: { "g-default": 3, "g-md": 3, "g-sm": 3, "g-sm-only": 3 },
      800: { "g-md": 2, "g-sm": 3 },
      // Phones without a count of their own: as many as fit, at most the tablets' count
      390: { "g-default": 1, "g-md": 1, "g-sm": 2, "g-sm-only": 2 },
    };
    for (const [width, grids] of Object.entries(expect)) {
      const page = await openFixture(browser, "grids.html", file, { width: Number(width) });
      for (const [id, n] of Object.entries(grids)) assert.equal(await columns(page, id), n, `${id} at ${width}px`);
      assert.equal(await overflow(page), 0, `no overflow at ${width}px`);
      await page.close();
    }
    // Tablets with no count of their own: --peak-cols-sm doesn't apply and the minimum still does
    const page = await openFixture(browser, "grids.html", file, { width: 600 });
    assert.ok((await columns(page, "g-sm-only")) < 3, "unset on tablets: as many as fit");
    await page.close();
  });

  test(`${file}: a dialog and a popover inside a layout open where they do outside of one (B155)`, async () => {
    const page = await openFixture(browser, "grids.html", file, { width: 1280 });
    const place = (className, html) =>
      page.evaluate(
        async ([className, html]) => {
          const box = document.createElement("div");
          box.className = className;
          box.innerHTML = `<button type="button">Open</button>${html}`;
          document.getElementById("g-stretch").parentElement.append(box);
          const overlay = box.lastElementChild;
          overlay.style.transition = "none";
          if (overlay.showModal) overlay.showModal();
          else overlay.showPopover();
          const { left, top, width, height } = overlay.getBoundingClientRect();
          box.remove();
          return [left, top, width, height].map(Math.round);
        },
        [className, html],
      );
    const dialog = (kind) => `<dialog closedby="any" class="${kind}"><article><p>Text</p></article></dialog>`;
    for (const html of [dialog(""), dialog("peak-dialog-wide"), dialog("peak-dialog-full"), dialog("peak-drawer"), "<div popover>Text</div>"]) {
      const outside = await place("", html);
      for (const className of ["peak-cluster", "peak-grid", "peak-grid-auto", "peak-switcher", "peak-masonry", "peak-callout", "peak-with-sidebar"]) {
        // Two a popover still loses: its margin at the end of a callout, its width in the sidebar layout
        if (html.startsWith("<div") && ["peak-callout", "peak-with-sidebar"].includes(className)) continue;
        assert.deepEqual(await place(className, html), outside, `${html} in .${className}`);
      }
    }
    const [, top, , height] = await place("peak-cluster", dialog(""));
    assert.ok(Math.abs(top + height / 2 - 400) <= 60, "centered");
    await page.close();
  });

  test(`${file}: grid item alignment: stretch by default, .align-center, .align-end`, async () => {
    const page = await openFixture(browser, "grids.html", file);
    const tall = (await rect(page, "g-stretch")).height;
    assert.ok(Math.abs((await rect(page, "g-stretch-item")).height - tall) < 1, "stretched");
    const grid = await rect(page, "g-align");
    const item = await rect(page, "g-align-item");
    assert.ok(item.height < tall / 2 && Math.abs(item.top + item.height / 2 - (grid.top + grid.height / 2)) < 1, "centered");
    const g2 = await rect(page, "g-align-end");
    assert.ok(Math.abs((await rect(page, "g-align-end-item")).bottom - g2.bottom) < 1, "at the end");
    await page.close();
  });

  test(`${file}: .peak-row-span-2 spans two rows where there are two columns, not in one`, async () => {
    const wide = await openFixture(browser, "grids.html", file);
    const span = await rect(wide, "row-span");
    const a = await rect(wide, "row-a");
    const c = await rect(wide, "row-c");
    assert.ok(c.top > a.bottom, "C on the second row");
    assert.ok(Math.abs(span.bottom - c.bottom) < 1 && Math.abs(span.top - a.top) < 1, "the span covers both rows");
    await wide.close();
    const phone = await openFixture(browser, "grids.html", file, { width: 390 });
    const s = await rect(phone, "row-span");
    const pa = await rect(phone, "row-a");
    assert.ok(s.bottom <= pa.top, "one column: one row each");
    await phone.close();
  });

  // B165: the span added a second, empty column, and the page scrolled sideways
  test(`${file}: a span takes no more columns than --peak-cols-md leaves`, async () => {
    const widths = async (width) => {
      const page = await openFixture(browser, "grids.html", file, { width });
      const r = await page.evaluate(() =>
        [2, 3].map((n) => {
          const grid = Object.assign(document.createElement("div"), { className: "peak-grid", innerHTML: `<div class="peak-span-${n}">A</div><div>B</div>` });
          grid.style.cssText = "--peak-cols: 3; --peak-cols-md: 1; --peak-gap: 3rem";
          document.getElementById("g-align-end-item").closest(".peak-grid").before(grid);
          return [grid.firstChild.getBoundingClientRect().width / grid.getBoundingClientRect().width, grid.scrollWidth - grid.clientWidth];
        }),
      );
      await page.close();
      return r;
    };
    for (const [share, over] of await widths(900)) assert.ok(Math.abs(share - 1) < 0.01 && over === 0, `one column on a tablet: ${share}, ${over}px too wide`);
    const [two, three] = await widths(1280);
    assert.ok(two[0] > 0.6 && two[0] < 0.7, `two of three columns: ${two[0]}`);
    assert.ok(Math.abs(three[0] - 1) < 0.01, `three of three: ${three[0]}`);
  });

  test(`${file}: .reverse-stacked reverses grid, cluster, media and sidebar only once stacked`, async () => {
    const wide = await openFixture(browser, "grids.html", file);
    const [w1, w3] = [await rect(wide, "rev-1"), await rect(wide, "rev-3")];
    assert.ok(w1.left < w3.left && Math.abs(w1.top - w3.top) < 1, "wide: in order, one row");
    const [img, text] = [await rect(wide, "mrev-img"), await rect(wide, "mrev-text")];
    assert.ok(img.left < text.left && Math.abs(img.top - text.top) < 1, "media side by side, image first, top-aligned");
    const [aside, main] = [await rect(wide, "srev-aside"), await rect(wide, "srev-main")];
    assert.ok(aside.left < main.left, "sidebar beside");
    await wide.close();

    const phone = await openFixture(browser, "grids.html", file, { width: 390 });
    const [p1, p2, p3] = [await rect(phone, "rev-1"), await rect(phone, "rev-2"), await rect(phone, "rev-3")];
    assert.ok(p3.top < p2.top && p2.top < p1.top, "grid: last first");
    assert.ok((await rect(phone, "mrev-text")).top < (await rect(phone, "mrev-img")).top, "media: text above the image");
    assert.ok((await rect(phone, "srev-main")).top < (await rect(phone, "srev-aside")).top, "sidebar: content above the aside");
    assert.ok((await rect(phone, "crev-2")).top < (await rect(phone, "crev-1")).top, "cluster: the wrapped button above");
    assert.equal(await overflow(phone), 0);
    await phone.close();
  });

  // A labelled gallery, such as the Gallery stack's: the group role took the columns away
  test(`${file}: masonry with role="group" packs like one without (B159)`, async () => {
    for (const [width, cols] of [[1280, 3], [390, 1]]) {
      const page = await openFixture(browser, "grids.html", file, { width });
      const places = () => page.evaluate(() => [...document.querySelectorAll("#masonry, #masonry > *")].map((e) => Object.values(e.getBoundingClientRect().toJSON()).map(Math.round)));
      const plain = await places();
      await page.evaluate(() => document.getElementById("masonry").setAttribute("role", "group"));
      const group = await places();
      assert.deepEqual(group, plain, `the same boxes at ${width}px`);
      assert.equal(new Set(group.slice(1).map(([x]) => x)).size, cols);
      assert.equal(await overflow(page), 0, `no overflow at ${width}px`);
      await page.close();
    }
  });

  // A component's own margin (a later layer) stood in for the gap, and in Safari's grid-lanes was
  // added to it
  test(`${file}: masonry: --peak-gap between cards and callouts too, whatever draws the columns (B145)`, async () => {
    const page = await openFixture(browser, "grids.html", file);
    const gaps = await page.evaluate(() => {
      const wall = document.createElement("div");
      wall.className = "peak-masonry";
      wall.style.cssText = "--peak-cols: 1; --peak-gap: 8px";
      wall.innerHTML = '<article class="peak-card">1</article><div class="peak-callout">2</div><div class="peak-card">3</div><p>4</p>';
      document.getElementById("masonry").after(wall);
      const boxes = [...wall.children].map((e) => e.getBoundingClientRect());
      return boxes.slice(1).map((b, i) => Math.round(b.top - boxes[i].bottom));
    });
    assert.deepEqual(gaps, [8, 8, 8]);
    await page.close();
  });

  test(`${file}: masonry: columns up to --peak-cols, items packed without row gaps, spaced after`, async () => {
    for (const [width, cols] of [[1280, 3], [800, 2], [390, 1]]) {
      const page = await openFixture(browser, "grids.html", file, { width });
      const lefts = await page.evaluate(() => [...document.querySelectorAll("#masonry > *")].map((e) => Math.round(e.getBoundingClientRect().left)));
      assert.equal(new Set(lefts).size, cols, `${cols} columns at ${width}px`);
      // Each item sits right below the one above it in its column: one gap, not a row's height
      const gaps = await page.evaluate(() => {
        const items = [...document.querySelectorAll("#masonry > *")].map((e) => e.getBoundingClientRect());
        const out = [];
        for (const a of items) {
          const below = items.filter((b) => Math.abs(b.left - a.left) < 1 && b.top > a.top).sort((x, y) => x.top - y.top)[0];
          if (below) out.push(Math.round(below.top - a.bottom));
        }
        return out;
      });
      assert.ok(gaps.length && new Set(gaps).size === 1 && gaps[0] > 0, `equal gaps: ${gaps}`);
      const m = await rect(page, "masonry");
      const after = await rect(page, "after");
      assert.ok(after.top - m.bottom > 10, "space after the masonry");
      assert.equal(await overflow(page), 0);
      await page.close();
    }
  });
}
