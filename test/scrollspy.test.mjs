// peak-scrollspy.js (src/js/), in the global and scoped builds: the link of the section being read
// gets aria-current="true" (a table of contents, the site nav), below a sticky header; the end of
// the page, a clicked link and a #hash; a table of contents that scrolls; content in a box of its
// own; aria-current="page" left alone. Peak's styles for the mark.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, serve } from "./helpers.mjs";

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

async function open(build, hash = "") {
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  await page.goto(site.url(`/test/fixtures/scrollspy.html${build === "scoped" ? "?build=scoped" : ""}${hash}`));
  await page.waitForLoadState("load");
  return page;
}
// The marked link of each nav, by its text
const marks = (page) =>
  page.evaluate(() =>
    Object.fromEntries([...document.querySelectorAll("[data-peak-scrollspy]")].map((nav) => [nav.id, [...nav.querySelectorAll('a[aria-current="true"]')].map((a) => a.textContent)])),
  );
// Scrolls the page so the element's top is `y` px below the window's top, and waits a frame
const place = async (page, id, y) => {
  await page.evaluate(
    ([id, y]) => {
      document.documentElement.style.scrollBehavior = "auto";
      scrollBy(0, document.getElementById(id).getBoundingClientRect().top - y);
    },
    [id, y],
  );
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
};

for (const build of ["global", "scoped"]) {
  test(`${build}: above the first section nothing is marked; aria-current="page" stays`, async () => {
    const page = await open(build);
    // The box scrolls on its own: its first section is at its top
    assert.deepEqual(await marks(page), { site: [], boxnav: ["Box one"], toc: [] });
    assert.equal(await page.getAttribute('#site a[href="scrollspy.html"]', "aria-current"), "page");
    await page.close();
  });

  test(`${build}: a section counts once its heading passes a line a quarter down, below the sticky header`, async () => {
    const page = await open(build);
    // The sticky header's scroll-margin (5rem) plus a quarter of the rest of the 800px window
    const margin = await page.$eval("#usage", (h) => parseFloat(getComputedStyle(h).scrollMarginTop));
    assert.ok(margin > 70, `scroll-margin ${margin}`);
    const line = margin + (800 - margin) / 4;
    await place(page, "intro", 100);
    assert.deepEqual((await marks(page)).toc, ["Intro"]);
    assert.deepEqual((await marks(page)).site, ["Intro"], "the site nav too");
    await place(page, "usage", line + 20);
    assert.deepEqual((await marks(page)).toc, ["Intro"], "Usage below the line");
    await place(page, "usage", line - 20);
    assert.deepEqual(await marks(page), { site: ["Usage"], boxnav: ["Box one"], toc: ["Usage"] });
    await place(page, "a b", 10);
    assert.deepEqual((await marks(page)).toc, ["Spaces"], "an id with a space, linked as %20");
    assert.deepEqual((await marks(page)).site, ["Usage"], "the site nav has no link to it: still the last of its own");
    // Back above the first: unmarked again
    await place(page, "intro", 500);
    assert.deepEqual((await marks(page)).toc, []);
    await page.close();
  });

  test(`${build}: at the end of the page the last section counts; a clicked short section stays marked`, async () => {
    const page = await open(build);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForFunction(() => document.querySelector('#toc a[href="#last"]').getAttribute("aria-current") === "true");
    assert.deepEqual((await marks(page)).toc, ["Last"]);
    await place(page, "before", 0);
    await page.click('#toc a[href="#short1"]');
    await page.waitForFunction(() => document.querySelector('#toc a[href="#short1"]').getAttribute("aria-current") === "true");
    await page.waitForTimeout(400);
    assert.deepEqual((await marks(page)).toc, ["Short one"], "the clicked one, though the page is at its end");
    // Scrolling on one's own ends that
    await page.mouse.move(300, 400);
    await page.mouse.wheel(0, 40);
    await page.waitForFunction(() => document.querySelector('#toc a[href="#last"]').getAttribute("aria-current") === "true");
    await page.close();
  });

  test(`${build}: a #hash opened marks its link; the table of contents scrolls to show it`, async () => {
    const page = await open(build, "#last");
    await page.waitForFunction(() => document.querySelector('#toc a[href="#last"]').getAttribute("aria-current") === "true");
    const shown = await page.$eval("#toc", (toc) => {
      const a = toc.querySelector('a[href="#last"]').getBoundingClientRect();
      const b = toc.getBoundingClientRect();
      return { scrolled: toc.scrollTop > 0, inside: a.top >= b.top - 1 && a.bottom <= b.bottom + 1 };
    });
    assert.deepEqual(shown, { scrolled: true, inside: true });
    await page.close();
  });

  test(`${build}: content in a box of its own (an app shell's main) is followed too`, async () => {
    const page = await open(build);
    await place(page, "box", 120);
    await page.$eval("#box", (box) => (box.scrollTop = 0));
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    assert.deepEqual((await marks(page)).boxnav, ["Box one"]);
    await page.$eval("#box", (box) => box.scrollTo(0, document.getElementById("b2").offsetTop - box.offsetTop - 10));
    await page.waitForFunction(() => document.querySelector('#boxnav a[href="#b2"]').getAttribute("aria-current") === "true");
    assert.deepEqual((await marks(page)).boxnav, ["Box two"]);
    await page.close();
  });

  test(`${build}: Peak marks it: the table of contents in the primary color, the site nav in bold`, async () => {
    const page = await open(build);
    await place(page, "usage", 100);
    const style = await page.evaluate(() => {
      const css = (sel) => getComputedStyle(document.querySelector(sel));
      return {
        toc: css('#toc a[href="#usage"]').color === css('#toc a[href="#intro"]').color ? "same" : "marked",
        site: css('#site a[href="#usage"]').fontWeight,
        siteOther: css('#site a[href="#intro"]').fontWeight,
      };
    });
    assert.equal(style.toc, "marked");
    assert.equal(style.site, "700");
    assert.notEqual(style.siteOther, "700");
    await page.close();
  });
}

test("sidebar nav: a section in view is marked like the table of contents, the page link stays bold", async () => {
  const page = await browser.newPage();
  await page.goto(site.url("/test/fixtures/scrollspy.html"));
  const style = await page.evaluate(() => {
    document.body.insertAdjacentHTML("beforeend", '<nav class="peak-sidebar-nav" id="side"><ul><li><a href="#x" aria-current="page">Page</a></li><li><a href="#y" aria-current="true">Section</a></li><li><a href="#z">Other</a></li></ul></nav>');
    const css = (sel) => getComputedStyle(document.querySelector(sel));
    return { page: css('#side [href="#x"]').fontWeight, section: [css('#side [href="#y"]').color === css('#side [href="#x"]').color, css('#side [href="#y"]').fontWeight], other: css('#side [href="#z"]').color === css('#side [href="#x"]').color };
  });
  assert.deepEqual(style, { page: "600", section: [true, "400"], other: false });
  await page.close();
});
