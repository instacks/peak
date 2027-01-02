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
  test(`${file}: a banner that starts the main (B163)`, async () => {
    const page = await openFixture(browser, "landmarks.html", file);
    const r = await page.evaluate(() => {
      const $ = (id) => document.getElementById(id);
      const [main, band] = [$("main"), $("band")];
      main.classList.add("peak-site-main");
      main.insertAdjacentHTML("afterbegin", '<div class="peak-banner" id="news"><p>News</p></div>');
      const text = Object.assign(document.createElement("p"), { textContent: "Text", id: "after" });
      const box = (e) => e.getBoundingClientRect();
      // Above the banner (or what is first once it is closed), and between the banner and what follows
      const gaps = (next) => {
        $("news").after(next);
        const open = [box($("news")).top - box($("header")).bottom, box(next).top - box($("news")).bottom];
        $("news").hidden = true;
        const closed = box(next).top - box($("header")).bottom;
        $("news").hidden = false;
        return [...open, closed].map(Math.round);
      };
      const spacing = (() => {
        main.append(text);
        const probe = document.createElement("div");
        probe.style.blockSize = "var(--pico-block-spacing-vertical)";
        main.append(probe);
        const size = Math.round(box(probe).height);
        probe.remove();
        return size;
      })();
      const out = { spacing, band: gaps(band), text: gaps(text) };
      band.className = "peak-backdrop peak-full-width";
      out.picture = gaps(band);
      return out;
    });
    assert.ok(r.spacing > 0);
    assert.deepEqual(r.band, [0, 0, 0], "before a band");
    assert.deepEqual(r.picture, [0, 0, 0], "before a picture across the window");
    assert.deepEqual(r.text, [0, r.spacing, r.spacing], "before text");
    await page.close();
  });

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
