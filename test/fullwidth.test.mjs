// .peak-full-width: as wide as the page out of a centered container, without 100vw (no sideways
// scroll with a classic scrollbar). Both builds (the scoped one with class peak on <html>).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, openFixture } from "./helpers.mjs";

let browser;
before(async () => {
  // Headless Chromium hides scrollbars; a classic one (as on Windows) is what 100vw gets wrong
  browser = await launch({ ignoreDefaultArgs: ["--hide-scrollbars"] });
});
after(() => browser?.close());

const rect = (page, id) => page.evaluate((id) => document.getElementById(id).getBoundingClientRect().toJSON(), id);
const near = (a, b, msg, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

for (const file of ["peak.css", "peak.scoped.css"]) {
  for (const width of [1280, 390]) {
    test(`${file} at ${width}px: a full-width section, figure and embed span the page, the text stays in the container, no sideways scroll`, async () => {
      const page = await openFixture(browser, "fullwidth.html", file, { width });
      const page_ = await page.evaluate(() => ({ inner: innerWidth, client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
      assert.ok(page_.inner > page_.client, "a classic scrollbar takes room");
      near(page_.scroll, page_.client, "no sideways scroll");
      const full = await rect(page, "full");
      near(full.left, 0, "the section starts at the page's edge");
      near(full.width, page_.client, "as wide as the page, less the scrollbar");
      const slider = await rect(page, "slider");
      near(slider.left, 0, "a full-screen slider at the edge");
      near(slider.width, page_.client, "a full-screen slider as wide as the page");
      const figure = await rect(page, "figure");
      near(figure.left, 0, "the figure too");
      near(figure.width, page_.client, "the figure's width");
      // A component that sets its own width, as .peak-embed does (inline-size: 100%), still goes
      // full width (B94)
      for (const id of ["video", "iframe"]) {
        const embed = await rect(page, id);
        near(embed.left, 0, `a full-width ${id} at the edge`);
        near(embed.width, page_.client, `a full-width ${id} as wide as the page`);
      }
      const text = await rect(page, "text");
      near((await rect(page, "full-text")).left, 0, "its content spans the page too");
      const contained = await rect(page, "contained");
      near(contained.left, 0, ".contained: the box at the edge");
      near(contained.width, page_.client, ".contained: as wide as the page");
      const containedText = await rect(page, "contained-text");
      near(containedText.left, text.left, ".contained: the content in line with the container");
      near(containedText.width, text.width, ".contained: as wide as the container's text");
      if (width === 1280) assert.ok(text.left > 30, "the container is centered with room beside it");
      // In a grid the nearest size container is the grid: no wider than it
      const grid = await rect(page, "grid");
      assert.ok((await rect(page, "in-grid")).width <= grid.width + 1, "inside a grid it stays in the grid");
      // The root as a size container doesn't catch fixed elements: they stay put while scrolling
      await page.evaluate(() => window.scrollTo(0, 600));
      near((await rect(page, "fixed")).top, 10, "a fixed element stays fixed");
      await page.close();
    });
  }
}
