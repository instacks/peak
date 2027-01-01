// A sticky overlay header (2.0.4): .peak-nav-sticky on a data-peak-nav-style="overlay" header keeps it
// in view, transparent over the first picture, solid in the page's colors once the picture has
// passed under it (a scroll-driven animation on the picture's view timeline). Both builds.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, openFixture } from "./helpers.mjs";

let browser;
before(async () => {
  browser = await launch();
});
after(() => browser?.close());

const H = 800;
const near = (a, b, msg, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

// The header's look at a scroll position: its box, how solid it is, its scheme, the alpha of its
// background color and the colors of the page and the title (after the links' color transition)
async function at(page, y, settle = 0) {
  await page.evaluate((y) => window.scrollTo(0, y), y);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  if (settle) await page.waitForTimeout(settle);
  return page.evaluate(() => {
    const header = document.getElementById("header");
    const cs = getComputedStyle(header);
    const probe = document.createElement("canvas").getContext("2d");
    const rgba = (c) => {
      probe.clearRect(0, 0, 1, 1);
      probe.fillStyle = c;
      probe.fillRect(0, 0, 1, 1);
      return [...probe.getImageData(0, 0, 1, 1).data];
    };
    const page = getComputedStyle(document.querySelector(".peak") ?? document.documentElement).getPropertyValue("--pico-background-color");
    probe.canvas.style.color = page;
    document.body.append(probe.canvas);
    const pageColor = getComputedStyle(probe.canvas).color;
    probe.canvas.remove();
    return {
      top: header.getBoundingClientRect().top,
      position: cs.position,
      solid: Number(cs.getPropertyValue("--_peak-nav-solid")),
      scheme: cs.colorScheme,
      bg: rgba(cs.backgroundColor),
      page: rgba(pageColor),
      title: rgba(getComputedStyle(document.getElementById("title")).color),
    };
  });
}

const lum = ([r, g, b]) => (r + g + b) / 3;

for (const file of ["peak.css", "peak.scoped.css"]) {
  for (const colorScheme of ["light", "dark"]) {
    test(`${file}, ${colorScheme}: stays in view, transparent over the cover, solid in the page's colors below it`, async () => {
      const page = await openFixture(browser, "overlay-sticky.html", file, { height: H, colorScheme });
      const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
      const cover = await page.evaluate(() => document.getElementById("cover").getBoundingClientRect().toJSON());
      near(cover.top, 0, "the cover at the top of the page");
      near(cover.height, H, "the cover keeps the whole screen");
      const top = await at(page, 0);
      assert.equal(top.position, "fixed");
      assert.equal(top.solid, 0);
      assert.equal(top.scheme, "dark");
      assert.equal(top.bg[3], 0, "no background color over the cover");
      assert.ok(lum(top.title) > 180, "light text over the picture");
      // The fade: the last 2rem before the cover's end reaches the header's bottom (4rem)
      const fading = await at(page, H - 4 * rem - rem);
      assert.ok(fading.solid > 0.3 && fading.solid < 0.7, `half solid: ${fading.solid}`);
      const below = await at(page, H - 4 * rem + 2, 600);
      near(below.top, 0, "still at the top");
      assert.equal(below.solid, 1);
      assert.equal(below.scheme, colorScheme === "dark" ? "dark" : "light");
      assert.deepEqual(below.bg, below.page, "the page's background, opaque");
      if (colorScheme === "light") assert.ok(lum(below.title) < 100, "dark text on a light page");
      else assert.ok(lum(below.title) > 180, "light text on a dark page");
      const far = await at(page, 3 * H);
      near(far.top, 0, "far down, still at the top");
      assert.equal(far.solid, 1);
      // Back up: transparent again
      assert.equal((await at(page, 0)).solid, 0);
      await page.close();
    });
  }

  test(`${file}: what stays clear of a sticky header counts it; --peak-header-height moves the switch`, async () => {
    const page = await openFixture(browser, "overlay-sticky.html", file, { height: H });
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    const two = await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById("two")).scrollMarginTop));
    near(two, 5 * rem, "a jump target: 4rem + 1rem");
    await page.evaluate(() => window.scrollTo(0, document.getElementById("two").offsetTop));
    const aside = await page.evaluate(() => document.getElementById("aside").getBoundingClientRect().top);
    assert.ok(aside >= 4 * rem, `the aside below the header: ${aside}`);
    await page.evaluate(() => document.documentElement.style.setProperty("--peak-header-height", "6rem"));
    assert.ok((await at(page, H - 6 * rem + 2)).solid === 1, "solid once the cover's end is 6rem from the top");
    assert.ok((await at(page, H - 8 * rem - 2)).solid === 0, "transparent before the fade");
    await page.close();
  });

  test(`${file}: with reduced motion it switches at once, where the fade would start`, async () => {
    const page = await openFixture(browser, "overlay-sticky.html", file, { height: H, reducedMotion: "reduce" });
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    assert.equal((await at(page, H - 6 * rem - 4)).solid, 0);
    assert.equal((await at(page, H - 6 * rem + 4)).solid, 1);
    await page.close();
  });

  test(`${file}: in print, without .peak-nav-sticky or without a first picture, it lies over the page and scrolls away`, async () => {
    const page = await openFixture(browser, "overlay-sticky.html", file, { height: H, media: "print" });
    assert.equal((await at(page, 0)).position, "absolute", "print");
    await page.emulateMedia({ media: "screen" });
    await page.evaluate(() => document.getElementById("header").classList.remove("peak-nav-sticky"));
    let state = await at(page, H);
    assert.equal(state.position, "absolute", "not sticky");
    assert.ok(state.top < -H / 2, "scrolled away");
    await page.evaluate(() => {
      document.getElementById("header").classList.add("peak-nav-sticky");
      document.getElementById("main").replaceChildren();
    });
    assert.equal((await at(page, 0)).position, "absolute", "no picture to follow");
    await page.close();
  });

  test(`${file}: in forced colors the solid header has an opaque Canvas background`, async () => {
    const page = await openFixture(browser, "overlay-sticky.html", file, { height: H });
    await page.emulateMedia({ forcedColors: "active" });
    const below = await at(page, 2 * H);
    assert.equal(below.bg[3], 255, "opaque");
    await page.close();
  });
}

test("peak.scoped.css: a header that is a scope root of its own can't see the picture: it scrolls away", async () => {
  const page = await openFixture(browser, "overlay-sticky.html", "peak.scoped.css", { height: H });
  await page.evaluate(() => {
    document.documentElement.classList.remove("peak");
    document.getElementById("header").classList.add("peak");
    document.getElementById("cover").classList.add("peak");
  });
  const state = await at(page, H);
  assert.equal(state.position, "absolute");
  assert.ok(state.top < -H / 2, "scrolled away");
  await page.close();
});
