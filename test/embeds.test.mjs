// Embeds and video at a ratio, and an image for each color scheme in a figure (Peak 1.9,
// docs/PLAN.md §7.3 step 5.6). Both builds.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, openFixture } from "./helpers.mjs";

let browser;
before(async () => {
  browser = await launch();
});
after(() => browser?.close());

const rect = (page, id) => page.evaluate((id) => document.getElementById(id).getBoundingClientRect().toJSON(), id);
const shown = (page, id) => page.evaluate((id) => getComputedStyle(document.getElementById(id)).display !== "none", id);
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: .peak-embed: column width at --peak-ratio, whatever the width and height attributes`, async () => {
    for (const width of [1280, 390]) {
      const page = await openFixture(browser, "embeds.html", file, { width });
      const main = await page.evaluate(() => {
        const m = document.getElementById("main");
        const s = getComputedStyle(m);
        return m.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      });
      for (const [id, ratio] of [["iframe", 16 / 9], ["video", 4 / 3], ["wrapper", 1], ["fig-iframe", 16 / 9]]) {
        const r = await rect(page, id);
        assert.ok(Math.abs(r.width - main) < 1, `${id} as wide as the column at ${width}px: ${r.width} vs ${main}`);
        assert.ok(Math.abs(r.width / r.height - ratio) < 0.01, `${id} at ${ratio.toFixed(2)}: ${(r.width / r.height).toFixed(3)}`);
      }
      // The pasted iframe fills its wrapper
      const [w, inner] = [await rect(page, "wrapper"), await rect(page, "wrapped")];
      assert.ok(Math.abs(w.width - inner.width) < 1 && Math.abs(w.height - inner.height) < 1, "the iframe fills the wrapper");
      const audio = await rect(page, "audio");
      assert.ok(Math.abs(audio.width - main) < 1 && audio.height < 100, "audio: full width, its own height");
      // In a figure the caption follows right after it
      const cap = await page.evaluate(() => document.querySelector("#figure-embed figcaption").getBoundingClientRect().top);
      assert.ok(Math.abs(cap - (await rect(page, "fig-iframe")).bottom) < 1);
      assert.equal(await overflow(page), 0);
      await page.close();
    }
  });

  test(`${file}: a figure with an image for each scheme shows one, with one caption, also first in a card`, async () => {
    for (const colorScheme of ["light", "dark"]) {
      const page = await openFixture(browser, "embeds.html", file, { colorScheme });
      const dark = colorScheme === "dark";
      assert.equal(await shown(page, "fig-light"), !dark);
      assert.equal(await shown(page, "fig-dark"), dark);
      const img = await rect(page, dark ? "fig-dark" : "fig-light");
      const cap = await rect(page, "fig-caption");
      assert.ok(cap.top >= img.bottom - 1 && cap.top - img.bottom < 30, "the caption right below the image shown");
      // First in a card the figure runs to the card's edges
      const [card, fig] = [await rect(page, "card"), await rect(page, "card-fig")];
      assert.ok(Math.abs(card.left - fig.left) < 1 && Math.abs(card.top - fig.top) < 1, "edge to edge in the card");
      assert.equal(await shown(page, "card-light"), !dark);
      // data-theme on the page wins over the system
      await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), dark ? "light" : "dark");
      assert.equal(await shown(page, "fig-light"), dark);
      await page.close();
    }
  });
}
