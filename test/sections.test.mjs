// Section backdrop image with a contrast-safe scrim, cover height and seams (Peak 1.9,
// docs/PLAN.md §7.3 step 5.5). Both builds.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, openFixture, pixel, contrast } from "./helpers.mjs";

let browser;
before(async () => {
  browser = await launch();
});
after(() => browser?.close());

const WIDTH = 1600;
const rect = (page, id) => page.evaluate((id) => document.getElementById(id).getBoundingClientRect().toJSON(), id);
const show = (page, id) => page.evaluate((id) => document.getElementById(id).scrollIntoView({ block: "center" }), id);
const rgb = (page, id, prop = "color") =>
  page.evaluate(([id, prop]) => {
    const c = document.createElement("canvas").getContext("2d");
    c.fillStyle = getComputedStyle(document.getElementById(id))[prop];
    c.fillRect(0, 0, 1, 1);
    return [...c.getImageData(0, 0, 1, 1).data.slice(0, 3)];
  }, [id, prop]);
const toObj = ([r, g, b]) => ({ r, g, b });
const near = (a, b, d = 6) => a.every((v, i) => Math.abs(v - b[i]) <= d);
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: backdrop: text passes 4.5:1 over a white image; .light over a black one; full-bleed as a band`, async () => {
    const page = await openFixture(browser, "sections.html", file, { width: WIDTH });
    await show(page, "backdrop");
    const band = await rect(page, "backdrop");
    const bg = await pixel(page, Math.round(band.right - 30), Math.round(band.top + 10));
    for (const id of ["backdrop-h", "backdrop-p", "backdrop-a"]) {
      const ratio = contrast(toObj(await rgb(page, id)), toObj(bg));
      assert.ok(ratio >= 4.5, `${id}: ${ratio.toFixed(2)} on ${bg}`);
    }
    // Out to the viewport edges, beyond the container
    assert.ok(band.left > 50, "the band's box is inside the container");
    assert.ok(near(await pixel(page, 2, Math.round(band.top + 10)), bg), "the image and scrim reach the left edge");
    assert.ok(near(await pixel(page, WIDTH - 3, Math.round(band.top + 10)), bg), "and the right edge");
    assert.ok(!near(await pixel(page, 2, Math.round(band.top - 6)), bg), "not above the band");
    assert.equal(await overflow(page), 0, "no horizontal scroll");

    await show(page, "backdrop-light");
    const light = await rect(page, "backdrop-light");
    const lbg = await pixel(page, Math.round(light.right - 30), Math.round(light.top + 10));
    for (const id of ["light-h", "light-p"]) {
      const ratio = contrast(toObj(await rgb(page, id)), toObj(lbg));
      assert.ok(ratio >= 4.5, `light ${id}: ${ratio.toFixed(2)} on ${lbg}`);
    }

    // Not a band: the image stays in the box; a lower overlay shows more of it
    await show(page, "backdrop-card");
    const card = await rect(page, "backdrop-card");
    const inCard = await pixel(page, Math.round(card.left + 10), Math.round(card.top + 10));
    assert.ok(inCard[0] > 100 && inCard[1] < 60, `red through a 0.3 scrim: ${inCard}`);
    assert.ok(!near(await pixel(page, 2, Math.round(card.top + 10)), inCard), "not outside the card");
    await page.close();
  });

  test(`${file}: .peak-cover is the screen's height less --peak-cover-offset, content centered or at the end`, async () => {
    const page = await openFixture(browser, "sections.html", file, { width: WIDTH, height: 800 });
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    const cover = await rect(page, "cover");
    assert.ok(Math.abs(cover.height - (800 - 4 * rem)) < 1, `height ${cover.height}`);
    const hero = await rect(page, "cover-hero");
    assert.ok(Math.abs(hero.top + hero.height / 2 - (cover.top + cover.height / 2)) < 2, "centered");
    const end = await rect(page, "cover-end");
    assert.ok(Math.abs(end.height - 800) < 1);
    const p = await rect(page, "cover-end-p");
    assert.ok(p.bottom > end.bottom - 40, "at the end");
    await page.close();
  });

  test(`${file}: seams cut the bottom edge across the viewport and keep the band's bleed`, async () => {
    const page = await openFixture(browser, "sections.html", file, { width: WIDTH });
    const fill = await rgb(page, "seam-slant", "backgroundColor");
    const isFill = (px) => near(px, fill, 10);

    await show(page, "seam-slant");
    let r = await rect(page, "seam-slant");
    const y = (r, d) => Math.round(r.bottom - d);
    assert.ok(isFill(await pixel(page, 2, y(r, 60))), "bleed above the seam");
    assert.ok(isFill(await pixel(page, 3, y(r, 3))), "slant: down to the bottom at the left edge");
    assert.ok(!isFill(await pixel(page, WIDTH - 4, y(r, 3))), "slant: cut at the right edge");
    assert.ok(!isFill(await pixel(page, WIDTH / 2 + 200, y(r, 3))), "slant: cut right of center at the bottom");

    await show(page, "seam-curve");
    r = await rect(page, "seam-curve");
    assert.ok(isFill(await pixel(page, WIDTH / 2, y(r, 3))), "curve: down to the bottom at the center");
    assert.ok(!isFill(await pixel(page, 4, y(r, 3))), "curve: cut at the left edge");
    assert.ok(!isFill(await pixel(page, WIDTH - 5, y(r, 3))), "curve: cut at the right edge");

    await show(page, "seam-wave");
    r = await rect(page, "seam-wave");
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    const depth = 2 * rem;
    // Along the wave's middle line some columns are filled and some cut, also outside the box
    const row = Math.round(r.bottom - depth / 2);
    const samples = [];
    for (let x = 2; x < r.left - 2; x += Math.max(1, Math.floor((r.left - 4) / 12))) samples.push(isFill(await pixel(page, x, row)));
    for (let x = Math.round(r.left); x < r.right; x += 37) samples.push(isFill(await pixel(page, x, row)));
    assert.ok(samples.includes(true) && samples.includes(false), `wave: ${samples.map(Number).join("")}`);
    assert.ok(isFill(await pixel(page, 3, Math.round(r.bottom - depth - 2))), "wave: the bleed is kept above it");
    assert.ok(!isFill(await pixel(page, 3, Math.round(r.bottom - 1))), "wave: nothing at the very bottom");

    // Content isn't cut: the text stays above the seam
    assert.ok((await rect(page, "seam-wave")).bottom - (await page.evaluate(() => document.querySelector("#seam-wave p").getBoundingClientRect().bottom)) >= depth);
    assert.equal(await overflow(page), 0);
    await page.close();
  });
}
