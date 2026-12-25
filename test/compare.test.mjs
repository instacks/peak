// .peak-compare (src/components/compare.css), in the global and scoped builds: the second image
// starts at the range's thumb (anchor positioning, no script) and follows the keyboard, a click and
// a drag; each compare anchors to its own range; right to left; the handle sits on the line; the
// second image keeps the first one's scale however narrow its <picture>.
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

async function open(build) {
  const page = await browser.newPage({ viewport: { width: 900, height: 1400 } });
  await page.goto(site.url(`/test/fixtures/compare.html${build === "scoped" ? "?build=scoped" : ""}`));
  await page.waitForLoadState("load");
  return page;
}

// Where the line is, as a share of the compare's width from its left edge, and the handle's center
const split = (page, id) =>
  page.$eval(`#${id}`, (c) => {
    const r = c.getBoundingClientRect();
    const pic = c.querySelector("picture").getBoundingClientRect();
    const img = c.querySelector("picture > img").getBoundingClientRect();
    // The handle's inset is its center (a negative margin of half its size moves it back)
    const handle = getComputedStyle(c, "::after");
    const rtl = getComputedStyle(c).direction === "rtl";
    const center = rtl ? r.width - parseFloat(handle.right) : parseFloat(handle.left);
    return {
      line: (rtl ? pic.right - r.left : pic.left - r.left) / r.width,
      handle: center / r.width,
      img: [Math.round(img.left - r.left), Math.round(img.width), Math.round(r.width)],
    };
  });
const near = (actual, expected, what) => assert.ok(Math.abs(actual - expected) < 0.01, `${what}: ${actual} ≈ ${expected}`);

for (const build of ["global", "scoped"]) {
  test(`${build}: the line starts at the range's value, the handle on it; each compare its own`, async () => {
    const page = await open(build);
    const one = await split(page, "one");
    near(one.line, 0.5, "no value: the middle");
    near(one.handle, 0.5, "the handle on the line");
    const two = await split(page, "two");
    near(two.line, 0.25, "value 25");
    near(two.handle, 0.25, "its handle on its line, not the first compare's");
    assert.deepEqual(two.img, [0, two.img[2], two.img[2]], "the second image as wide as the compare, at its start: the same scale as the first");
    await page.close();
  });

  test(`${build}: the arrow keys, a click anywhere and a drag move the line`, async () => {
    const page = await open(build);
    await page.focus("#one-range");
    for (let i = 0; i < 10; i++) await page.keyboard.press("ArrowRight");
    near((await split(page, "one")).line, 0.6, "ten steps right");
    const box = await page.$eval("#one", (c) => c.getBoundingClientRect().toJSON());
    await page.mouse.click(box.x + box.width * 0.8, box.y + 10);
    near((await split(page, "one")).line, 0.8, "a click near the top edge, at 80 %");
    await page.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.1, box.y + box.height / 2, { steps: 5 });
    await page.mouse.up();
    const dragged = await split(page, "one");
    near(dragged.line, 0.1, "dragged to 10 %");
    near(dragged.handle, 0.1, "the handle followed");
    assert.equal(await page.$eval("#one-range", (r) => r.value), "10");
    await page.close();
  });

  test(`${build}: right to left, the first image is on the right`, async () => {
    const page = await open(build);
    const rtl = await split(page, "rtl");
    near(rtl.line, 0.75, "value 25, from the right");
    near(rtl.handle, 0.75, "the handle on the line");
    const box = await page.$eval("#rtl", (c) => c.getBoundingClientRect().toJSON());
    await page.mouse.click(box.x + box.width * 0.6, box.y + box.height / 2);
    near((await split(page, "rtl")).line, 0.6, "a click moves it there");
    assert.equal(await page.$eval("#rtl-range", (r) => r.value), "40");
    await page.close();
  });
}

// Firefox anchors nothing to a range's thumb: the range and the handle were there and moved nothing
// (B142). Run with PEAK_BROWSER=firefox to see it fail without the rule.
test("the range either moves the line or isn't shown (B142)", async () => {
  const page = await open("global");
  const r = await page.evaluate(async () => {
    const compare = document.querySelector(".peak-compare");
    const range = compare.querySelector("input");
    const line = () => compare.querySelector("picture").getBoundingClientRect().width;
    const at = async (value) => {
      range.value = value;
      await new Promise((resolve) => setTimeout(resolve, 100));
      return line();
    };
    const moved = (await at(20)) !== (await at(80));
    return { moved, range: range.checkVisibility(), handle: getComputedStyle(compare, "::after").display !== "none" };
  });
  assert.deepEqual([r.range, r.handle], [r.moved, r.moved]);
  await page.close();
});
