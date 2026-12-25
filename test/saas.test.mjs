// What the SaaS example found (docs/PLAN.md B75–B78, §7.3): a segmented control that switches
// prices without a script, a raised plan card, check and minus marks, a check-mark list, a logo
// wall, a group label in a sticky-column table, wrapped accordion questions, an image and text
// pair stacked on a tablet, a quote with a figcaption. Both builds.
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
const visible = (page, id) => page.evaluate((id) => document.getElementById(id).checkVisibility(), id);
const px = (value) => parseFloat(value);

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: a segmented control: one row of labels on a sunken track, the chosen one raised, the radios hidden but focusable`, async () => {
    const page = await openFixture(browser, "saas.html", file);
    const [track, month, year, main] = [await rect(page, "segmented"), await rect(page, "seg-month"), await rect(page, "seg-year"), await rect(page, "main")];
    assert.ok(track.width < main.width / 2, "as wide as its labels, not the column (Blades' fieldset)");
    assert.ok(Math.abs(month.top - year.top) < 0.5 && year.left > month.right, "side by side");
    assert.notEqual(await style(page, "segmented", "backgroundColor"), await style(page, "seg-month", "backgroundColor"), "the chosen label on its own surface");
    assert.equal(await style(page, "seg-year", "backgroundColor"), "rgba(0, 0, 0, 0)");
    assert.notEqual(await style(page, "seg-year", "color"), await style(page, "seg-month", "color"), "the others muted");
    assert.equal(await style(page, "radio-month", "opacity"), "0");
    await page.click("#seg-year");
    assert.ok(await page.evaluate(() => document.getElementById("radio-year").checked), "a click on the label checks its radio");
    assert.notEqual(await style(page, "seg-year", "backgroundColor"), "rgba(0, 0, 0, 0)");
    await page.keyboard.press("ArrowLeft");
    assert.ok(await page.evaluate(() => document.getElementById("radio-month").checked), "the arrow keys move the choice");
    assert.notEqual(await style(page, "seg-month", "outlineStyle"), "none", "the focus ring is on the label");
    assert.ok(px(await style(page, "seg-off", "opacity")) < 1, "a disabled choice is faded");
    // Blades' radius 0.375rem: the track's corners follow the labels' (inner + padding), and none at radius 0
    assert.ok(px(await style(page, "segmented", "borderTopLeftRadius")) > px(await style(page, "seg-month", "borderTopLeftRadius")));
    await page.evaluate(() => document.documentElement.style.setProperty("--peak-radius", "0rem"));
    assert.equal(await style(page, "segmented", "borderTopLeftRadius"), "0px");
    await page.close();
  });

  test(`${file}: .peak-choice: an element with data-peak-choice shows only while its radio is checked`, async () => {
    const page = await openFixture(browser, "saas.html", file);
    assert.ok(await visible(page, "price-1-month"));
    assert.ok(!(await visible(page, "price-1-year")));
    assert.ok(!(await visible(page, "year-grid")), "any element, a grid too");
    await page.click("#seg-year");
    assert.ok(!(await visible(page, "price-1-month")));
    assert.ok(await visible(page, "price-1-year"));
    assert.equal(await style(page, "year-grid", "display"), "grid", "a shown choice keeps its own display");
    await page.close();
  });

  test(`${file}: a raised card stands taller than the cards beside it, which stay as tall as each other`, async () => {
    const page = await openFixture(browser, "saas.html", file);
    const [a, b, c] = [await rect(page, "plan-1"), await rect(page, "plan-2"), await rect(page, "plan-3")];
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    assert.ok(Math.abs(a.height - c.height) < 0.5, "the others are equal");
    assert.ok(Math.abs(b.top - (a.top - rem)) < 0.5 && Math.abs(b.bottom - (a.bottom + rem)) < 0.5, "1rem above and below");
    assert.ok((await style(page, "plan-2", "boxShadow")).includes("0px 0px 0px"), "with .featured, ringed");
    await page.evaluate(() => document.getElementById("plans").style.setProperty("--peak-card-raise", "2rem"));
    const [a2, b2] = [await rect(page, "plan-1"), await rect(page, "plan-2")];
    assert.ok(Math.abs(b2.top - (a2.top - 2 * rem)) < 0.5, "--peak-card-raise");
    const plain = await page.evaluate(() => getComputedStyle(document.getElementById("plain-1")).marginTop);
    assert.equal(plain, "0px", "a grid without a raised card is untouched");
    await page.close();
  });

  test(`${file}: check and minus marks: built-in icons, in the text color; a check-mark list`, async () => {
    const page = await openFixture(browser, "saas.html", file);
    const check = await style(page, "icon-check", "maskImage");
    const minus = await style(page, "icon-minus", "maskImage");
    assert.match(check, /^url\("data:image\/svg\+xml/);
    assert.match(minus, /^url\("data:image\/svg\+xml/);
    assert.notEqual(check, minus);
    assert.equal(await style(page, "icon-none", "maskImage"), "none");
    assert.equal(await style(page, "icon-check", "backgroundColor"), await style(page, "text", "color"));
    // .checks: the check before each item in the link color, the muted item with a dash
    assert.equal(await style(page, "check-1", "listStyleType"), "none");
    assert.equal(await style(page, "check-1", "backgroundColor", "::before"), await style(page, "link", "color"));
    const [mark, item] = [await page.evaluate(() => { const li = document.getElementById("check-1"); const r = li.getBoundingClientRect(); return { left: r.left }; }), await rect(page, "check-1")];
    assert.ok(mark.left === item.left);
    const itemMask = await style(page, "check-1", "maskImage", "::before");
    assert.match(itemMask, /data:image\/svg\+xml/);
    assert.notEqual(await style(page, "check-2", "maskImage", "::before"), itemMask, "a dash for a muted item");
    assert.notEqual(await style(page, "check-2", "color"), await style(page, "check-1", "color"), "muted text");
    assert.equal(await style(page, "check-2", "backgroundColor", "::before"), await style(page, "check-2", "color"));
    assert.ok(px(await style(page, "check-1", "paddingTop")) < px(await style(page, "file-1", "paddingTop")), "closer together than a list of files");
    assert.equal(await style(page, "check-2", "borderTopStyle"), "solid", "the list's lines stay");
    // The text starts after the mark, on the mark's line
    const text = await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById("check-1")); return r.getBoundingClientRect().toJSON(); });
    assert.ok(text.left > item.left + 10);
    await page.close();
  });

  test(`${file}: a logo wall: even cells, each logo the same height and centered, two to a row on a phone`, async () => {
    for (const width of [1280, 390]) {
      const page = await openFixture(browser, "saas.html", file, { width });
      const tops = await page.evaluate(() => [...document.querySelectorAll("#logos > li")].map((li) => Math.round(li.getBoundingClientRect().top)));
      if (width === 1280) assert.equal(new Set(tops).size, 1, "one row on a wide screen");
      else assert.deepEqual([tops[0] === tops[1], tops[1] < tops[2]], [true, true], "two to a row on a phone");
      const [logo, cell] = [await rect(page, "logo-1"), await rect(page, "logo-cell-1")];
      const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
      assert.ok(Math.abs(logo.height - 2.5 * rem) < 0.5 || logo.width <= cell.width + 0.5, "--peak-logos-height, or the cell's width");
      assert.ok(logo.width <= cell.width + 0.5, "never wider than its cell");
      assert.ok(Math.abs(logo.left + logo.width / 2 - (cell.left + cell.width / 2)) < 1, "centered");
      assert.equal(await style(page, "logo-cell-1", "listStyleType"), "none");
      await page.close();
    }
    const page = await openFixture(browser, "saas.html", file);
    assert.match(await style(page, "logo-1", "filter"), /grayscale\(1\)/, ".muted");
    assert.ok(px(await style(page, "logo-1", "opacity")) < 1);
    await page.hover("#logo-link");
    await page.waitForTimeout(400);
    assert.equal(await style(page, "logo-linked", "filter"), "none", "a linked logo takes its colors back on hover");
    assert.notEqual(await style(page, "boxed-cell", "boxShadow"), "none", ".boxed: a tile");
    await page.close();
  });

  test(`${file}: a group label in a sticky-column table has no line at the table's far end (B75)`, async () => {
    const page = await openFixture(browser, "saas.html", file);
    assert.equal(await style(page, "group", "boxShadow"), "none");
    assert.equal(await style(page, "group", "position"), "static");
    assert.equal(await style(page, "row-head", "position"), "sticky", "the row headers still stay");
    assert.notEqual(await style(page, "row-head", "boxShadow"), "none");
    await page.close();
  });

  test(`${file}: an accordion question that wraps has the text's line height, its chevron at the end of the first line (B76)`, async () => {
    const page = await openFixture(browser, "saas.html", file);
    const lh = px(await style(page, "question", "lineHeight"));
    const fs = px(await style(page, "question", "fontSize"));
    assert.ok(lh > fs * 1.3, `line height ${lh} for ${fs}px text`);
    const [q, short] = [await rect(page, "question"), await rect(page, "question-short")];
    assert.ok(q.height > lh * 1.9, "it wraps");
    const chevron = await page.evaluate(() => {
      const s = getComputedStyle(document.getElementById("question"), "::after");
      return { position: s.position, top: s.top, height: s.height, width: s.width, right: s.right };
    });
    assert.equal(chevron.position, "absolute");
    assert.ok(Math.abs(px(chevron.top) + px(chevron.height) / 2 - lh / 2) < 0.5, "centered on the first line");
    assert.equal(chevron.height, chevron.width, "square, so turned a quarter it stays inside the summary");
    assert.equal(chevron.right, "0px");
    const page390 = await openFixture(browser, "saas.html", file, { width: 390 });
    assert.equal(await page390.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, "no sideways scroll");
    await page390.close();
    // The text doesn't run under the chevron
    const text = await page.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.getElementById("question")); return r.getBoundingClientRect().right; });
    assert.ok(text <= q.right - 16, "room for the chevron");
    assert.ok(Math.abs(short.height - lh) < 0.5, "a short question is one line");
    assert.notEqual(await style(page, "dropdown-summary", "position"), "relative", "dropdowns keep Blades' summary");
    await page.close();
  });

  test(`${file}: an image and text pair stacked by --peak-cols-md: 1 or --peak-cols-sm: 1 starts with the image (B77)`, async () => {
    const order = async (page, a, b) => {
      const [ra, rb] = [await rect(page, a), await rect(page, b)];
      return ra.top < rb.top - 1 || (Math.abs(ra.top - rb.top) < 1 && ra.left < rb.left) ? a : b;
    };
    let page = await openFixture(browser, "saas.html", file, { width: 1280 });
    let [t, i] = [await rect(page, "pair-text"), await rect(page, "pair-image")];
    assert.ok(Math.abs(t.top - i.top) < 1 && t.left < i.left, "side by side, in markup order, on a wide screen");
    await page.close();
    page = await openFixture(browser, "saas.html", file, { width: 800 });
    assert.equal(await order(page, "pair-text", "pair-image"), "pair-image", "stacked on a tablet: the image first");
    [t, i] = [await rect(page, "pair-sm-text"), await rect(page, "pair-sm-image")];
    assert.ok(Math.abs(t.top - i.top) < 1, "--peak-cols-sm only acts below 576px");
    assert.equal(await order(page, "pair-sm-text", "pair-sm-image"), "pair-sm-text");
    await page.close();
    page = await openFixture(browser, "saas.html", file, { width: 500 });
    assert.equal(await order(page, "pair-sm-text", "pair-sm-image"), "pair-sm-image", "stacked on a phone: the last item first");
    await page.close();
  });

  test(`${file}: a quote's figcaption follows it, lined up with its text; the quote's last paragraph adds no space (B78)`, async () => {
    const page = await openFixture(browser, "saas.html", file);
    const [quote, caption] = [await rect(page, "quote"), await rect(page, "quote-caption")];
    assert.ok(Math.abs(caption.top - quote.bottom) < 0.5, "no margin between them");
    const text = await page.evaluate(() => { const r = document.createRange(); const f = (id) => { r.selectNodeContents(document.getElementById(id)); return r.getBoundingClientRect().left; }; return [f("quote-text"), f("quote-caption")]; });
    assert.ok(Math.abs(text[0] - text[1]) < 1, `the caption's text at the quote's text: ${text}`);
    assert.equal(await style(page, "quote-text", "marginBottom"), "0px");
    const pad = await page.evaluate(() => { const q = document.getElementById("quote"); const p = document.getElementById("quote-text"); return [p.getBoundingClientRect().top - q.getBoundingClientRect().top, q.getBoundingClientRect().bottom - p.getBoundingClientRect().bottom]; });
    assert.ok(Math.abs(pad[0] - pad[1]) < 1, `as much space below the text as above: ${pad}`);
    assert.equal(await style(page, "image-caption", "paddingLeft"), "0px", "an image's caption is untouched");
    await page.close();
  });
}
