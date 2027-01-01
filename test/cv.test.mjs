// What the CV example found (docs/PLAN.md B83–B89, §7.3): a meter in the theme's colors, a list
// of labelled meters, a compact timeline, a sidebar layout that stays in two columns on paper,
// lists in an aside, page breaks, link addresses outside prose, a print command, and what printing
// does to sections, timelines and bars. Both builds.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, serve, pixel } from "./helpers.mjs";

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

async function open(build, { width = 1280, height = 900, colorScheme = "light", media } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme, reducedMotion: "reduce" });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e)));
  if (media) await page.emulateMedia({ media });
  await page.goto(site.url(`/test/fixtures/cv.html?build=${build}`));
  await page.waitForLoadState("load");
  page.done = () => context.close();
  return page;
}

const rect = (page, id) => page.evaluate((id) => document.getElementById(id).getBoundingClientRect().toJSON(), id);
const style = (page, id, prop, pseudo) =>
  page.evaluate(([id, prop, pseudo]) => getComputedStyle(document.getElementById(id), pseudo)[prop], [id, prop, pseudo ?? null]);
const px = (value) => parseFloat(value);
const rem = (page) => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
const near = (a, b, tolerance = 12) => a.every((c, i) => Math.abs(c - b[i]) <= tolerance);

for (const build of ["global", "scoped"]) {
  for (const colorScheme of ["light", "dark"]) {
    test(`${build}: a meter is drawn like a progress bar, in the theme's colors (${colorScheme}, B85)`, async () => {
      const page = await open(build, { colorScheme });
      const meter = await rect(page, "meter");
      const progress = await rect(page, "progress");
      assert.equal(Math.round(meter.height), Math.round(progress.height), "the progress bar's height");
      // 60% filled: a point at a quarter is the value, at nine tenths the track
      const value = await pixel(page, meter.x + meter.width * 0.25, meter.y + meter.height / 2);
      const track = await pixel(page, meter.x + meter.width * 0.9, meter.y + meter.height / 2);
      assert.ok(near(value, await pixel(page, progress.x + progress.width * 0.25, progress.y + progress.height / 2)), `value ${value} is the progress color`);
      assert.ok(near(track, await pixel(page, progress.x + progress.width * 0.9, progress.y + progress.height / 2)), `track ${track} is the progress track`);
      const bad = await rect(page, "meter-bad");
      const worse = await pixel(page, bad.x + bad.width * 0.25, bad.y + bad.height / 2);
      assert.ok(!near(worse, value, 30), "a value in the worst range takes another color (danger)");
      await page.done();
    });
  }

  test(`${build}: meters: the label and its value on one line, the bar below at full width; no nav padding in an aside (B87)`, async () => {
    const page = await open(build);
    const item = await rect(page, "meter-item");
    const label = await rect(page, "meter-label");
    const value = await rect(page, "meter-value");
    const bar = await rect(page, "s1");
    assert.ok(Math.abs(label.bottom - value.bottom) < 4, "label and value share a line");
    assert.ok(value.right > item.right - 1, "the value at the end");
    assert.ok(bar.top >= label.bottom - 1, "the bar below");
    assert.equal(Math.round(bar.width), Math.round(item.width), "the bar spans the item");
    assert.equal(Math.round(item.left), Math.round((await rect(page, "meters")).left), "not indented (B87)");
    for (const id of ["meter-item", "tag"]) assert.equal(await style(page, id, "paddingLeft"), "0px", `${id}: no nav padding (B87)`);
    assert.equal(await style(page, "list-item", "paddingLeft"), "0px", "a .peak-list item keeps no inline padding");
    assert.notEqual(await style(page, "list-item", "paddingTop"), "0px", "but its own padding above");
    await page.done();
  });

  test(`${build}: a sidebar layout stays in two columns with a lower --peak-content-min, and drops its columns' trailing margin (B88)`, async () => {
    const page = await open(build);
    const aside = await rect(page, "aside");
    const content = await rect(page, "content");
    assert.ok(content.left > aside.right, "side by side at a printed A4 page's width");
    await page.evaluate(() => document.getElementById("layout").style.removeProperty("--peak-content-min"));
    assert.ok((await rect(page, "content")).top >= (await rect(page, "aside")).bottom, "60% wraps it");
    assert.equal(await style(page, "last", "marginBottom"), "0px", "the column's last section: no margin inside it");
    assert.equal(await style(page, "aside-section", "marginBottom"), "0px");
    assert.ok(px(await style(page, "layout", "marginBottom")) > 0, "the layout itself has space below it");
    await page.done();
  });

  test(`${build}: a compact timeline: entries closer, blocks a quarter line apart, a smaller dot`, async () => {
    const page = await open(build);
    const r = await rem(page);
    assert.equal(await style(page, "dd-heading", "marginTop"), "0px");
    assert.ok(px(await style(page, "dd-text", "marginBottom")) <= 0.3 * r, "a quarter line between blocks");
    assert.equal(await style(page, "dd-last", "paddingBottom"), "0px", "no padding after the last entry");
    assert.ok(px(await style(page, "dt", "width", "::before")) < px(await page.evaluate(() => getComputedStyle(document.querySelector("#timeline-plain dt"), "::before").width)), "a smaller dot");
    assert.equal(await style(page, "dt", "breakAfter"), "avoid", "a date stays with its entry (B86)");
    await page.done();
  });

  test(`${build}: a dot before a link in a meta line is the line's, not the link's (B89)`, async () => {
    const page = await open(build);
    assert.equal(await style(page, "meta-link", "textDecorationLine", "::before"), "none");
    assert.equal(await style(page, "meta-link", "color", "::before"), await style(page, "meta", "color"));
    await page.done();
  });

  test(`${build}: printed: sections closer (B83), dots and bars kept (B84), link addresses, page breaks`, async () => {
    const page = await open(build, { media: "print" });
    const r = await rem(page);
    const spacing = px(await style(page, "spaced", "marginBottom"));
    assert.ok(spacing > 0 && spacing <= 3 * r, `a section's space capped on paper (${spacing}px, B83)`);
    const band = px(await style(page, "band", "paddingTop"));
    assert.ok(band > 0 && band <= 3 * r, `a band's padding capped (${band}px)`);
    assert.equal(await style(page, "last", "marginBottom"), "0px", "a sidebar column's last section still has none (B88)");
    assert.equal(await style(page, "dt", "printColorAdjust", "::before"), "exact", "timeline dots print (B84)");
    assert.equal(await style(page, "s1", "printColorAdjust"), "exact", "meter bars print (B84)");
    assert.equal(await style(page, "progress", "printColorAdjust"), "exact");
    assert.match(await style(page, "url-link", "content", "::after"), /https:\/\/example\.com\/work/, ".peak-print-urls prints the address");
    assert.match(await style(page, "mail-link", "content", "::after"), /^(none|normal)$/, "not for an e-mail link");
    assert.equal(await style(page, "projects", "breakBefore"), "page");
    assert.equal(await style(page, "break-after", "breakAfter"), "page");
    assert.equal(await style(page, "break-avoid", "breakInside"), "avoid");
    await page.done();
  });

  test(`${build}: printed on A4 the page uses the paper between its margins, in two columns (B160)`, async () => {
    // A4 less margins of 10 mm and of 15 mm
    for (const width of [718, 680]) {
      const page = await open(build, { width, media: "print" });
      const main = await rect(page, "main");
      assert.ok(main.right - main.left >= width - 1, `as wide as the paper at ${width}px (${main.right - main.left}px)`);
      assert.ok((await rect(page, "content")).left > (await rect(page, "aside")).right, `side by side at ${width}px`);
      await page.emulateMedia({ media: "screen" });
      const screen = await rect(page, "main");
      assert.ok(screen.right - screen.left < width, "on screen as before");
      await page.done();
    }
  });

  // Only Safari knows the keyword; here the condition is replaced, as if the browser did
  test(`${build}: printed in Safari, where a pixel is a point, text is three quarters as large (B162)`, async () => {
    const page = await open(build);
    const screen = await rem(page);
    await page.emulateMedia({ media: "print" });
    assert.equal(await rem(page), screen, "no other browser takes the rule");
    await page.route(/\.css/, async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, body: (await response.text()).replaceAll(/@supports \(font:\s*-apple-system-body\)/g, "@supports (display: block)") });
    });
    await page.reload();
    assert.ok(Math.abs((await rem(page)) - screen * 0.75) < 0.01, `${await rem(page)}px, on screen ${screen}px`);
    await page.emulateMedia({ media: "screen" });
    assert.equal(await rem(page), screen, "on screen as before");
    await page.done();
  });

  test(`${build}: on screen the sections keep their space, and the address isn't shown`, async () => {
    const page = await open(build);
    assert.equal(px(await style(page, "spaced", "marginBottom")), 8 * (await rem(page)));
    assert.match(await style(page, "url-link", "content", "::after"), /^(none|normal)$/);
    await page.done();
  });

  test(`${build}: a button with command="--peak-print" opens the print dialog`, async () => {
    const page = await open(build);
    await page.evaluate(() => {
      window.printed = 0;
      window.print = () => window.printed++;
    });
    await page.click("#print");
    assert.equal(await page.evaluate(() => window.printed), 1);
    assert.deepEqual(page.errors, []);
    await page.done();
  });
}
