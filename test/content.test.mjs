// Truncate and clamp, skeletons, counters, meta line, table of contents, timeline (Peak 1.9,
// docs/PLAN.md §7.3 step 5.8). Both builds.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, openFixture, contrast, pixel } from "./helpers.mjs";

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
      assert.equal(await style(page, "loading", "display", "::before"), "none", "no spinner over the skeletons (B53)");
      assert.notEqual(await style(page, "busy-plain", "display", "::before"), "none", "a busy region without them keeps Pico's");
      const animation = await style(page, "sk-box", "animationName");
      assert.equal(animation, reducedMotion === "reduce" ? "none" : "peak-skeleton");
      await page.close();
    }
  });

  test(`${file}: truncate and clamp reach a built-in Text stack through Stacks' wrappers (B47)`, async () => {
    const page = await openFixture(browser, "content.html", file);
    const lh = await lineHeight(page, "s-truncate");
    assert.ok((await rect(page, "s-truncate")).height < lh * 1.5, "one line");
    assert.equal(await style(page, "s-truncate-in", "textOverflow"), "ellipsis", "the ellipsis on the wrapper that holds the text");
    assert.ok(Math.abs((await rect(page, "s-clamp")).height - 2 * lh) < 2, `two lines, across the Text stack's paragraphs: ${(await rect(page, "s-clamp")).height / lh}`);
    await page.close();
  });

  test(`${file}: empty state: a centered column, a large muted icon (a size class still wins), spaced in a card`, async () => {
    const page = await openFixture(browser, "content.html", file);
    const [card, icon, h, p, buttons] = await Promise.all(["empty-card", "empty-icon", "empty-h", "empty-p", "empty-buttons"].map((id) => rect(page, id)));
    const mid = card.left + card.width / 2;
    for (const [name, r] of Object.entries({ icon, h, p })) assert.ok(Math.abs(r.left + r.width / 2 - mid) < 2, `${name} centered`);
    const button = await page.evaluate(() => document.querySelector("#empty-buttons button").getBoundingClientRect().toJSON());
    assert.ok(Math.abs(button.left + button.width / 2 - mid) < 2, "the buttons centered");
    assert.ok(icon.top < h.top && h.top < p.top && p.top < buttons.top, "icon, heading, text, buttons");
    const fs = await style(page, "empty", "fontSize").then(parseFloat);
    assert.ok(Math.abs(icon.width - 2.5 * fs) < 1, `a 2.5em icon: ${icon.width}`);
    assert.notEqual(await style(page, "empty-icon", "color"), await style(page, "empty-h", "color"), "muted icon");
    assert.equal(await style(page, "empty-p", "color"), await style(page, "empty-icon", "color"), "muted text");
    assert.ok(icon.top - card.top > 40 && icon.top - card.top < 120, `spaced, not a hero's padding: ${icon.top - card.top}`);
    const lg = await rect(page, "empty-icon-lg");
    assert.ok(Math.abs(lg.width - 1.75 * fs) < 1, `.lg (1.75em) wins over the default: ${lg.width}`);
    await page.close();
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
      const labelled = await rect(page, "dot-label");
      assert.ok(Math.abs(labelled.width - dot.width) < 0.5 && Math.abs(labelled.height - dot.height) < 0.5, ".dot with a hidden label: the same dot");
      assert.equal(await style(page, "btn", "position"), "relative");
      await page.close();
    }
  });

  test(`${file}: a counter on an icon shows (the icon's mask moves to ::before), and the icon still does`, async () => {
    const page = await openFixture(browser, "content.html", file);
    await page.locator("#icon-counter").scrollIntoViewIfNeeded();
    const [icon, c] = [await rect(page, "icon-counter"), await rect(page, "icon-count")];
    assert.ok(c.right > icon.right + 4 && c.top < icon.top, "on the top end corner, partly outside the icon's box");
    // Pixels: the counter's red at its center, the icon's blue inside the square glyph
    const [r1, g1, b1] = await pixel(page, Math.round(c.right - 3), Math.round(c.top + c.height / 2));
    const [r2, g2, b2] = await pixel(page, Math.round(icon.left + icon.width / 3), Math.round(icon.top + icon.height * 0.66));
    const red = { r: r1, g: g1, b: b1 };
    const blue = { r: r2, g: g2, b: b2 };
    assert.ok(red.r > 120 && red.g < 100 && red.b < 100, `the counter shows: ${JSON.stringify(red)}`);
    assert.ok(blue.b > 200 && blue.r < 60, `the icon shows: ${JSON.stringify(blue)}`);
    await page.close();
  });

  test(`${file}: .peak-icon.menu and .close: built-in shapes, 1.25em, centered on the label; an own --peak-icon wins`, async () => {
    const page = await openFixture(browser, "content.html", file);
    const mask = (id) => style(page, id, "maskImage");
    assert.match(await mask("icon-menu"), /M4 6h16M4 12h16M4 18h16/);
    assert.match(await mask("icon-close"), /M18 6 6 18M6 6l12 12/);
    assert.match(await mask("icon-own"), /rect/, "an inline --peak-icon replaces the shape");
    await page.locator("#menu-button").scrollIntoViewIfNeeded();
    const [icon, button] = [await rect(page, "icon-menu"), await rect(page, "menu-button")];
    const em = parseFloat(await style(page, "menu-button", "fontSize"));
    assert.ok(Math.abs(icon.width - 1.25 * em) < 0.5 && Math.abs(icon.height - 1.25 * em) < 0.5, `1.25em: ${icon.width}`);
    assert.ok(Math.abs(icon.top + icon.height / 2 - (button.top + button.height / 2)) < 2, "centered in the button");
    // Pixels: the middle bar in the text color, the gap between the bars empty
    const [r, g, b] = await pixel(page, Math.round(icon.left + icon.width / 2), Math.round(icon.top + icon.height / 2));
    assert.ok(b > r + 40, `the middle bar shows in the text color: ${[r, g, b]}`);
    await page.close();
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

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: leaders: the value at the end on the name's last line, a dotted line between, the description below`, async () => {
    const page = await openFixture(browser, "content.html", file);
    const list = await rect(page, "leaders");
    for (const [dt, dd] of [["l-dt1", "l-dd1"], ["l-dt2", "l-dd2"]]) {
      const [n, v] = [await rect(page, dt), await rect(page, dd)];
      assert.ok(Math.abs(v.right - list.right) < 1, `${dd} at the end`);
      assert.ok(Math.abs(v.bottom - n.bottom) < 2, `${dd} on the name's last line`);
      assert.ok(v.left > n.right + 20, `${dd}: room for the leader`);
    }
    assert.ok((await rect(page, "l-dt2")).height > (await rect(page, "l-dd2")).height * 1.5, "a long name wraps beside the value");
    assert.equal(await style(page, "l-row1", "borderBottomStyle", "::after"), "dotted");
    assert.equal(await style(page, "l-row3", "borderBottomStyle", "::after"), "dashed", "--peak-leader-style");
    const [d, n] = [await rect(page, "l-desc1"), await rect(page, "l-dt1")];
    assert.ok(d.top >= n.bottom && Math.abs(d.left - list.left) < 1, "the description on a line of its own");
    assert.ok(parseFloat(await style(page, "l-desc1", "fontSize")) < parseFloat(await style(page, "l-dt1", "fontSize")), "smaller");
    await page.setViewportSize({ width: 320, height: 800 });
    await page.evaluate(() => (document.getElementById("leaders").style.inlineSize = "auto"));
    const fits = await page.evaluate(() => [...document.querySelectorAll("#leaders, #leaders *")].every((e) => e.getBoundingClientRect().right <= innerWidth + 0.5));
    assert.ok(fits, "the list and its rows fit a phone");
    const [n2, v2] = [await rect(page, "l-dt2"), await rect(page, "l-dd2")];
    assert.ok(Math.abs(v2.bottom - n2.bottom) < 2 && v2.left > n2.right, "the value stays beside the name");
    await page.close();
  });
}
