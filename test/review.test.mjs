// What the consistency review of the example sites found (docs/PLAN.md B90). Both builds.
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

for (const build of ["global", "scoped"]) {
  test(`${build}: a tab nav as a header's last row leaves no gap below the header (B90)`, async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.goto(site.url(`/test/fixtures/review.html?build=${build}`));
    const gap = await page.evaluate(() => document.getElementById("main").getBoundingClientRect().top - document.getElementById("header").getBoundingClientRect().bottom);
    assert.equal(Math.round(gap), 0, "main starts at the header's bottom");
    const spaced = await page.evaluate(() => document.getElementById("after").getBoundingClientRect().top - document.getElementById("tabs-inline").getBoundingClientRect().bottom);
    assert.ok(spaced > 8, `a tab nav followed by content keeps its margin (${spaced}px)`);
    await page.close();
  });
}
