// Blades 3.1.5 and later pad a header, a main and a footer directly in the body. Peak's site header
// keeps its height, and a main that starts or ends with a band meets the header or the footer.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, openFixture } from "./helpers.mjs";

let browser;
before(async () => {
  browser = await launch();
});
after(() => browser?.close());

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: the block padding of a header, a main and a footer in the body`, async () => {
    const page = await openFixture(browser, "landmarks.html", file);
    const r = await page.evaluate(() => {
      const $ = (id) => document.getElementById(id);
      const pad = (id) => {
        const s = getComputedStyle($(id));
        return [parseFloat(s.paddingTop) > 0, parseFloat(s.paddingBottom) > 0];
      };
      const out = { header: pad("header"), band: pad("main"), gap: $("band").getBoundingClientRect().top - $("header").getBoundingClientRect().bottom };
      $("main").append($("band"));
      out.bandLast = pad("main");
      $("main").classList.add("peak-site-main");
      out.siteMainLast = pad("main");
      $("main").prepend($("band"));
      out.siteMainFirst = pad("main");
      $("band").className = "peak-backdrop peak-full-width";
      out.picture = pad("main");
      $("band").className = "peak-backdrop";
      out.narrowPicture = pad("main");
      $("band").className = "peak-band primary";
      // Beside a sidebar
      const main = $("main");
      const layout = document.createElement("div");
      layout.className = "peak-with-sidebar";
      main.before(layout);
      layout.append(main, document.createElement("aside"));
      out.sidebar = pad("main");
      layout.replaceWith(main);
      $("band").remove();
      out.siteMainText = pad("main");
      main.classList.remove("peak-site-main");
      out.plain = pad("main");
      return out;
    });
    assert.deepEqual(r.header, [false, false], ".peak-site-header: only its nav's padding");
    assert.ok(Math.abs(r.gap) < 0.5, `the band meets the header: ${r.gap}`);
    assert.equal(r.band[0], false, "a band first");
    assert.equal(r.bandLast[1], false, "a band last");
    assert.deepEqual(r.siteMainFirst, [false, true], "a band first in .peak-site-main");
    assert.deepEqual(r.siteMainLast, [true, false], "a band last in .peak-site-main");
    assert.deepEqual(r.picture, [false, true], "a picture across the window first in .peak-site-main");
    assert.deepEqual(r.narrowPicture, [true, true], "a picture in the container keeps its distance");
    assert.deepEqual(r.sidebar, [true, true], ".peak-site-main beside a sidebar keeps its padding");
    assert.deepEqual(r.siteMainText, [true, true], ".peak-site-main that starts and ends with text");
    // The global build only: in the scoped one Blades' rule can't reach the body from inside .peak
    if (file === "peak.css") assert.deepEqual([r.band[1], r.bandLast[0], ...r.plain], [true, true, true, true], "elsewhere Blades' padding");
    await page.close();
  });
}
