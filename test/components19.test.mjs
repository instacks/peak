// Banner, horizontal steps, tab navigation, input prefix and suffix (Peak 1.9, docs/PLAN.md §7.3
// step 5.9). Both builds. Closing a banner: test/commands.test.mjs. A banner sits in a container,
// as a band does, and reaches past it to the viewport edges.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, openFixture, pixel, contrast } from "./helpers.mjs";

let browser;
before(async () => {
  browser = await launch();
});
after(() => browser?.close());

const rect = (page, id) => page.evaluate((id) => document.getElementById(id).getBoundingClientRect().toJSON(), id);
const style = (page, id, prop) => page.evaluate(([id, prop]) => getComputedStyle(document.getElementById(id))[prop], [id, prop]);
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const rgb = (page, id, prop) =>
  page.evaluate(([id, prop]) => {
    const c = document.createElement("canvas").getContext("2d");
    c.fillStyle = getComputedStyle(document.getElementById(id))[prop];
    c.fillRect(0, 0, 1, 1);
    const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
    return { r, g, b };
  }, [id, prop]);

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: banner: a full-width bar, readable text and links, the close button at the end`, async () => {
    const page = await openFixture(browser, "components19.html", file, { width: 1600 });
    const banner = await rect(page, "banner");
    const [r, g, b] = await pixel(page, 2, Math.round(banner.top + banner.height / 2));
    const bg = { r, g, b };
    const fill = await rgb(page, "banner", "backgroundColor");
    assert.ok(Math.abs(bg.r - fill.r) < 4 && Math.abs(bg.b - fill.b) < 4, "the bar reaches the viewport edge");
    for (const id of ["banner-p", "banner-a"]) {
      const ratio = contrast(await rgb(page, id, "color"), fill);
      assert.ok(ratio >= 4.5, `${id}: ${ratio.toFixed(2)}`);
    }
    const close = await rect(page, "banner-close");
    assert.ok(close.width >= 44 && close.height >= 44, "a 2.75rem target");
    assert.ok(close.right <= banner.right + 0.5 && close.right > banner.right - 2, "at the end");
    assert.equal(await style(page, "banner-close", "backgroundColor"), "rgba(0, 0, 0, 0)");
    // Content in a block, or in Stacks' wrappers: the text centered in the bar like a bare <p> (B48)
    for (const id of ["banner", "banner-div", "banner-stacks"]) {
      const bar = await rect(page, id);
      const text = await rect(page, `${id}-p`);
      const above = text.top - bar.top;
      const below = bar.bottom - text.bottom;
      assert.ok(Math.abs(above - below) < 1, `${id}: as much space above the text as below (${above}, ${below})`);
    }
    await page.evaluate(() => (document.getElementById("banner").hidden = true));
    assert.equal(await style(page, "banner", "display"), "none", "[hidden] hides it");
    assert.equal(await overflow(page), 0);
    await page.close();
  });

  test(`${file}: horizontal steps: a row with the line between the numbers; a column when narrow`, async () => {
    const wide = await openFixture(browser, "components19.html", file);
    const [s1, s2, s4] = [await rect(wide, "s1"), await rect(wide, "s2"), await rect(wide, "s4")];
    assert.ok(Math.abs(s1.top - s4.top) < 1 && s1.left < s2.left, "one row");
    assert.ok(Math.abs(s1.width - s4.width) < 1, "equal widths");
    const geometry = await wide.evaluate(() => {
      const li = document.getElementById("s1");
      const r = li.getBoundingClientRect();
      const before = getComputedStyle(li, "::before");
      const afterEl = getComputedStyle(li, "::after");
      return {
        circleCenter: r.left + parseFloat(before.left) + parseFloat(before.width) / 2,
        center: r.left + r.width / 2,
        lineLeft: r.left + parseFloat(afterEl.left),
        lineRight: r.right - parseFloat(afterEl.right),
        lineTop: r.top + parseFloat(afterEl.top),
        circleMid: r.top + parseFloat(before.top) + parseFloat(before.height) / 2,
      };
    });
    assert.ok(Math.abs(geometry.circleCenter - geometry.center) < 1, "number centered over the label");
    const next = s2.left + s2.width / 2;
    assert.ok(geometry.lineLeft > geometry.circleCenter && geometry.lineRight < next, "the line between the two numbers");
    assert.ok(Math.abs(geometry.lineTop - geometry.circleMid) < 2, "at the numbers' middle");
    await wide.close();

    const phone = await openFixture(browser, "components19.html", file, { width: 390 });
    const [p1, p2] = [await rect(phone, "s1"), await rect(phone, "s2")];
    assert.ok(p2.top > p1.top && Math.abs(p1.left - p2.left) < 1, "a column");
    assert.equal(await overflow(phone), 0);
    await phone.close();
  });

  test(`${file}: tab navigation: links in a row, the current one marked; scrolls instead of widening the page`, async () => {
    const page = await openFixture(browser, "components19.html", file, { width: 390 });
    const [t1, t2] = [await rect(page, "tab-1"), await rect(page, "tab-2")];
    assert.ok(Math.abs(t1.top - t2.top) < 1 && t2.left > t1.left, "a row");
    assert.notEqual(await style(page, "tab-2", "color"), await style(page, "tab-1", "color"));
    assert.notEqual(await style(page, "tab-2", "borderBottomColor"), await style(page, "tab-1", "borderBottomColor"));
    assert.equal(await style(page, "tab-1", "textDecorationLine"), "none");
    assert.equal(await overflow(page), 0);
    assert.ok(await page.evaluate(() => document.getElementById("tabnav").scrollWidth > document.getElementById("tabnav").clientWidth), "the tabs scroll");
    await page.close();
  });

  test(`${file}: input with prefix and suffix: as tall as a plain input, one field, focus and invalid on the wrapper`, async () => {
    const page = await openFixture(browser, "components19.html", file);
    const [plain, adorned] = [await rect(page, "plain-input"), await rect(page, "adorned")];
    assert.ok(Math.abs(plain.height - adorned.height) < 0.5, `same height: ${plain.height} vs ${adorned.height}`);
    assert.ok(Math.abs(plain.width - adorned.width) < 0.5, "same width");
    const [pre, input, suf] = [await rect(page, "prefix"), await rect(page, "adorned-input"), await rect(page, "suffix")];
    assert.ok(pre.right <= input.left && input.right <= suf.left, "prefix, input, suffix in a row");
    assert.equal(await style(page, "adorned-input", "borderTopWidth"), "0px", "the input is bare");
    const unfocused = await style(page, "adorned", "boxShadow");
    await page.focus("#adorned-input");
    assert.notEqual(await style(page, "adorned", "boxShadow"), unfocused, "focus ring on the wrapper");
    assert.equal(await style(page, "adorned-input", "boxShadow"), "none", "not on the input");
    assert.notEqual(await style(page, "invalid", "borderTopColor"), await style(page, "adorned", "borderTopColor"), "invalid border");
    await page.close();
  });
}

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: a hint in a label before the field stays in the label's text; a span after the field is a float label (B57)`, async () => {
    const page = await openFixture(browser, "components19.html", file);
    for (const [label, hint, field] of [["hint-label", "hint", "hint-input"], ["hint-label2", "hint2", "hint-textarea"]]) {
      assert.equal(await style(page, hint, "position"), "static", `${hint}: in the flow`);
      const [l, h, f] = [await rect(page, label), await rect(page, hint), await rect(page, field)];
      assert.ok(h.left > l.left + 10, `${hint}: after the label's text, not on its corner`);
      assert.ok(h.bottom <= f.top + 0.5, `${hint}: above the field, not over it`);
      assert.equal(await style(page, hint, "fontSize"), await style(page, label, "fontSize"), `${hint}: the label's size`);
    }
    const placeholder = await page.evaluate(() => getComputedStyle(document.getElementById("hint-input"), "::placeholder").opacity);
    assert.equal(placeholder, "1", "the field's placeholder shows");
    assert.equal(await style(page, "float", "position"), "absolute", "the float label still floats");
    const [fl, fi] = [await rect(page, "float"), await rect(page, "float-input")];
    assert.ok(fl.top >= fi.top - 0.5 && fl.bottom <= fi.bottom + 0.5, "inside the field");
    await page.close();
  });
}
