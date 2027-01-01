// What stays clear of a sticky header (B93, --peak-header-height), an overlay header over the
// first picture (B92), and a sticky tab navigation in the page (.peak-tab-nav.sticky). Both builds.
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
const near = (a, b, msg, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const H = 900;

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: under a sticky header the cover fits the screen below it, the aside and the tab nav stop below it`, async () => {
    const page = await openFixture(browser, "header.html", file, { height: H });
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    near((await rect(page, "cover")).height, H - 4 * rem, "the cover: the screen less 4rem");
    assert.equal(await style(page, "tabs", "position"), "sticky");
    // Scrolled far down: the tab nav sticks 0.5rem higher than the header's height (its top padding
    // goes under the header), the aside below the tab nav's top plus the spacing
    await page.evaluate(() => window.scrollTo(0, document.getElementById("two").offsetTop));
    near((await rect(page, "tabs")).top, 3.5 * rem, "the tab nav at 4rem less 0.5rem");
    near((await rect(page, "aside")).top, 4 * rem + rem, "the aside below 4rem plus the spacing");
    assert.ok(Number(await style(page, "tabs", "zIndex")) < Number(await style(page, "header", "zIndex")), "the tab nav goes under the header");
    // A jump target keeps room for the header and the tab nav row
    near(parseFloat(await style(page, "two", "scrollMarginTop")), 8 * rem, "4rem + 4rem for the row");
    // --peak-header-height sets the real height
    await page.evaluate(() => document.documentElement.style.setProperty("--peak-header-height", "6rem"));
    near((await rect(page, "tabs")).top, 5.5 * rem, "the tab nav at 6rem less 0.5rem");
    near((await rect(page, "aside")).top, 7 * rem, "the aside at 6rem plus the spacing");
    await page.evaluate(() => window.scrollTo(0, 0));
    near((await rect(page, "cover")).height, H - 6 * rem, "the cover: the screen less 6rem");
    // The explicit offsets still win
    await page.evaluate(() => document.getElementById("cover").style.setProperty("--peak-cover-offset", "0px"));
    near((await rect(page, "cover")).height, H, "--peak-cover-offset: 0px");
    await page.close();
  });

  test(`${file}: without a sticky header nothing is taken off; the tab nav sticks at the top`, async () => {
    const page = await openFixture(browser, "header.html", file, { height: H });
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    await page.evaluate(() => document.getElementById("header").classList.remove("peak-nav-sticky"));
    near((await rect(page, "cover")).height, H, "the cover: the whole screen");
    await page.evaluate(() => window.scrollTo(0, document.getElementById("two").offsetTop));
    near((await rect(page, "tabs")).top, -0.5 * rem, "the tab nav's padding above the screen");
    near((await rect(page, "aside")).top, rem, "the aside at the spacing");
    // A header with a tab nav row assumes 7rem
    await page.evaluate(() => {
      const header = document.getElementById("header");
      header.classList.add("peak-nav-sticky");
      header.append(Object.assign(document.createElement("nav"), { className: "peak-tab-nav", innerHTML: "<ul><li><a href='#one'>One</a></li></ul>" }));
      window.scrollTo(0, 0);
    });
    near((await rect(page, "cover")).height, H - 7 * rem, "the cover: the screen less 7rem");
    await page.close();
  });

  test(`${file}: an overlay header takes nothing off, and main's top padding goes: the cover starts at the top`, async () => {
    const page = await openFixture(browser, "header.html", file, { height: H });
    const before = await rect(page, "cover");
    assert.ok(before.top > 0, "below the header and main's padding first");
    await page.evaluate(() => document.getElementById("header").setAttribute("data-peak-nav-style", "overlay"));
    near(parseFloat(await style(page, "main", "paddingTop")), 0, "no top padding");
    const cover = await rect(page, "cover");
    near(cover.top, 0, "the cover at the top of the page");
    near(cover.height, H, "the whole screen");
    assert.ok(parseFloat(await style(page, "main", "paddingBottom")) > 0, "the bottom padding stays");
    await page.close();
  });
}
