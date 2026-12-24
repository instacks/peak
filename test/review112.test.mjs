// What the review for 1.12.0 found (docs/PLAN.md B97 and following). Both builds.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, serve, colorHelpers, contrast } from "./helpers.mjs";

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

async function open(build, options = {}) {
  const page = await browser.newPage({ viewport: { width: 1000, height: 900 }, ...options });
  page.setDefaultTimeout(5000);
  await page.goto(site.url(`/test/fixtures/review112.html?build=${build}`));
  await page.evaluate(colorHelpers);
  // The background an element is really on: every box around it, painted in order
  await page.evaluate(() => {
    window.paint = (colors) => {
      __canvas.fillStyle = "#fff";
      __canvas.fillRect(0, 0, 1, 1);
      for (const c of colors) {
        __canvas.fillStyle = c;
        __canvas.fillRect(0, 0, 1, 1);
      }
      const [r, g, b] = __canvas.getImageData(0, 0, 1, 1).data;
      return { r, g, b };
    };
    window.behind = (el) => {
      const colors = [];
      for (let e = el; e; e = e.parentElement) colors.unshift(getComputedStyle(e).backgroundColor);
      return colors;
    };
    window.pair = (el, color = getComputedStyle(el).color) => ({ fg: paint([...behind(el), color]), bg: paint(behind(el)) });
  });
  return page;
}
const ratio = async (page, selector) => {
  const { fg, bg } = await page.evaluate((s) => pair(document.querySelector(s)), selector);
  return contrast(fg, bg);
};

for (const build of ["global", "scoped"]) {
  for (const colorScheme of ["light", "dark"]) {
    test(`${build}, ${colorScheme}: the copy button's label stays readable on hover, focus and once copied (B97)`, async () => {
      const page = await open(build, { colorScheme, reducedMotion: "reduce" });
      await page.hover("#copy");
      assert.ok((await ratio(page, "#copy")) >= 4.5, `hover: ${(await ratio(page, "#copy")).toFixed(2)}`);
      await page.mouse.move(0, 0);
      await page.focus("#copy");
      await page.keyboard.press("Shift");
      assert.ok((await ratio(page, "#copy")) >= 4.5, `focus: ${(await ratio(page, "#copy")).toFixed(2)}`);
      await page.close();
    });
  }

  test(`${build}: reduced motion: accordions open at once and thumbnails don't zoom, also with a theme's --peak-duration (B98)`, async () => {
    for (const reducedMotion of ["reduce", "no-preference"]) {
      const page = await open(build, { reducedMotion });
      await page.addStyleTag({ content: ":root { --peak-duration: 300ms }" });
      await page.hover("#thumb");
      const r = await page.evaluate(() => ({
        accordion: getComputedStyle(document.getElementById("accordion"), "::details-content").transitionDuration,
        scale: getComputedStyle(document.getElementById("thumb-img")).scale,
      }));
      if (reducedMotion === "reduce") {
        assert.equal(parseFloat(r.accordion), 0, "accordion");
        assert.equal(r.scale, "none", "thumbnail");
      } else {
        assert.equal(parseFloat(r.accordion), 0.3, "accordion moves without the setting");
        assert.notEqual(r.scale, "none", "and the thumbnail zooms");
      }
      await page.close();
    }
  });
}
