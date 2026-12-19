// .peak-reveal (src/utilities.css), in the global and scoped builds: a scroll-driven fade and rise,
// done once fully in view (or 8rem of a tall one), the modifiers and RTL, .items for each child,
// .peak-lift on the same card, and nothing with reduced motion or in print.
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

async function open(build, options = {}) {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 }, reducedMotion: "no-preference", ...options });
  await page.goto(site.url(`/test/fixtures/reveal.html${build === "scoped" ? "?build=scoped" : ""}`));
  await page.waitForLoadState("load");
  return page;
}
const frame = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
// The element's top this many px above the window's bottom
const at = async (page, id, fromBottom) => {
  // Measured without the animation: getBoundingClientRect() includes its translate
  await page.evaluate(
    ([id, d]) => {
      const el = document.getElementById(id);
      el.style.animation = "none";
      const top = el.getBoundingClientRect().top;
      el.style.animation = "";
      scrollBy(0, top - (innerHeight - d));
    },
    [id, fromBottom],
  );
  await frame(page);
};
const style = (page, id) => page.$eval(`#${id}`, (e) => { const s = getComputedStyle(e); return { opacity: Number(s.opacity), translate: s.translate, scale: s.scale }; });

for (const build of ["global", "scoped"]) {
  test(`${build}: hidden below the window, fades in as it enters, done once fully in; in view at the start: shown`, async () => {
    const page = await open(build);
    assert.equal((await style(page, "top")).opacity, 1, "in view when the page opens");
    assert.equal((await style(page, "plain")).opacity, 0, "below the window");
    const height = await page.$eval("#plain", (e) => e.offsetHeight);
    await at(page, "plain", height / 2);
    const half = await style(page, "plain");
    assert.ok(half.opacity > 0.3 && half.opacity < 0.7, `half in: ${half.opacity}`);
    assert.notEqual(half.translate, "none", "still rising");
    await at(page, "plain", height + 2);
    assert.deepEqual(await style(page, "plain"), { opacity: 1, translate: "0px", scale: "1" });
    await page.close();
  });

  test(`${build}: a tall section is done once 8rem of it is in view; the last item on the page finishes`, async () => {
    const page = await open(build);
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    await at(page, "tall", 8 * rem + 2);
    assert.equal((await style(page, "tall")).opacity, 1);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await frame(page);
    assert.equal((await style(page, "last")).opacity, 1);
    await page.close();
  });

  test(`${build}: .fade, .scale, .start and .end (RTL flips the side), --peak-reveal-distance`, async () => {
    const page = await open(build);
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    await at(page, "plain", 1);
    const from = {};
    for (const id of ["plain", "fade", "scale", "start", "end", "rtl-start"]) from[id] = await style(page, id);
    // Just entering: nearly the "from" keyframe
    const xy = (t) => (t === "none" ? [0, 0] : [parseFloat(t.split(" ")[0]), parseFloat(t.split(" ")[1] ?? "0")]);
    assert.ok(xy(from.plain.translate)[1] > 0.5 * 1.5 * rem, `rises from below: ${from.plain.translate}`);
    assert.deepEqual(xy(from.fade.translate), [0, 0], "fade doesn't move");
    assert.ok(Number(from.scale.scale) < 1, `scale grows: ${from.scale.scale}`);
    assert.ok(xy(from.start.translate)[0] < 0, `start comes from the left: ${from.start.translate}`);
    assert.ok(xy(from.end.translate)[0] > 1.5 * rem, `end from the right, 3rem: ${from.end.translate}`);
    assert.ok(xy(from["rtl-start"].translate)[0] > 0, `start in RTL comes from the right: ${from["rtl-start"].translate}`);
    await page.close();
  });

  test(`${build}: .items reveals each child by its own place; .peak-lift on the same card still lifts`, async () => {
    const page = await open(build);
    await at(page, "g1", 200);
    assert.equal((await style(page, "g1")).opacity, 1, "the first child is in");
    assert.equal((await style(page, "g2")).opacity, 0, "the second, far below, not yet");
    assert.equal((await style(page, "grid")).opacity, 1, "the grid itself doesn't fade");
    await at(page, "lift", 300);
    await page.hover("#lift");
    await page.waitForTimeout(400);
    const lift = await page.$eval("#lift", (e) => getComputedStyle(e).transform);
    assert.notEqual(lift, "none", "the lift's transform applies with the reveal's translate");
    await page.close();
  });

  test(`${build}: reduced motion and print: shown, no animation`, async () => {
    const page = await open(build, { reducedMotion: "reduce" });
    assert.deepEqual(await style(page, "plain"), { opacity: 1, translate: "none", scale: "none" });
    await page.close();
    const print = await open(build);
    await print.emulateMedia({ media: "print" });
    assert.equal((await style(print, "plain")).opacity, 1);
    await print.close();
  });
}
