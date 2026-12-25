// .peak-slider and .peak-lightbox (src/components/slider.css), in both builds: the track's size
// and the knobs, CSS carousel buttons and dots (off where real ones are in the markup), .below,
// figure captions, and the lightbox filling the viewport over a dark backdrop.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, fixtureUrl } from "./helpers.mjs";

let browser;
before(async () => {
  browser = await launch();
});
after(() => browser?.close());

async function open(file, viewport = { width: 900, height: 800 }) {
  const page = await browser.newPage({ viewport });
  await page.goto(fixtureUrl("slider.html"));
  await page.evaluate(async (file) => {
    if (file.includes("scoped")) document.documentElement.classList.add("peak");
    const link = document.querySelector("link[rel=stylesheet]");
    if (link.getAttribute("href").endsWith(file)) return;
    await new Promise((resolve) => {
      link.onload = resolve;
      link.href = `../../dist/${file}`;
    });
  }, file);
  return page;
}

const rect = (page, id) => page.evaluate((id) => document.getElementById(id).getBoundingClientRect().toJSON(), id);

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: the track is 2:1, one slide per view, snapping; media cover it with square corners`, async () => {
    const page = await open(file);
    const track = await rect(page, "plain-track");
    const slide = await rect(page, "plain-1");
    assert.equal(Math.round(track.width / track.height), 2);
    assert.equal(slide.width, track.width);
    assert.equal(slide.height, track.height);
    const style = await page.evaluate(() => {
      const t = getComputedStyle(document.getElementById("plain-track"));
      const img = getComputedStyle(document.getElementById("plain-1"));
      return { snap: t.scrollSnapType, overflow: t.overflowX, fit: img.objectFit, radius: img.borderRadius };
    });
    assert.deepEqual(style, { snap: "x mandatory", overflow: "auto", fit: "cover", radius: "0px" });
    await page.close();
  });

  test(`${file}: --peak-slider-per-view and --peak-slider-gap; --peak-slider-min widens slides on a phone`, async () => {
    const page = await open(file);
    const track = await page.evaluate(() => document.getElementById("row-track").clientWidth);
    assert.ok(Math.abs((await rect(page, "row-1")).width - (track - 24) / 3) < 0.5);
    await page.setViewportSize({ width: 390, height: 800 });
    await page.evaluate(() => document.getElementById("row").style.setProperty("--peak-slider-min", "15rem"));
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    assert.equal((await rect(page, "row-1")).width, 15 * rem);
    await page.close();
  });

  test(`${file}: CSS carousel buttons scroll by one slide, dots are labelled; real parts turn them off`, async () => {
    const page = await open(file);
    const css = await page.evaluate(() => {
      const plain = document.getElementById("plain-track");
      const parts = document.getElementById("parts-track");
      return {
        supported: CSS.supports("selector(::scroll-button(*))") && CSS.supports("selector(::scroll-marker)"),
        prev: getComputedStyle(plain, "::scroll-button(inline-start)").content,
        next: getComputedStyle(plain, "::scroll-button(inline-end)").content,
        group: getComputedStyle(plain).scrollMarkerGroup,
        partsButton: getComputedStyle(parts, "::scroll-button(inline-end)").content,
        partsGroup: getComputedStyle(parts).scrollMarkerGroup,
      };
    });
    if (!css.supported) return; // CSS carousels are Chromium 135+
    assert.equal(css.prev, '"" / "Previous slide"');
    assert.equal(css.next, '"" / "Next slide"');
    assert.match(css.group, /^after/);
    assert.match(css.partsButton, /^(none|normal)$/, "not generated");
    assert.equal(css.partsGroup, "none");

    const track = await rect(page, "plain-track");
    await page.mouse.click(track.x + track.width - 30, track.y + track.height / 2);
    await page.waitForFunction(() => document.getElementById("plain-track").scrollLeft > 0);
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate(() => document.getElementById("plain-track").scrollLeft), track.width);

    // Pseudo-elements aren't in the DOM: read their names from the browser's accessibility tree
    const cdp = await page.context().newCDPSession(page);
    const { nodes } = await cdp.send("Accessibility.getFullAXTree");
    const names = nodes.map((n) => `${n.role?.value} ${n.name?.value}`);
    for (const name of ["button Previous slide", "button Next slide", "link Slide 1", "link Slide 3"]) {
      assert.ok(names.includes(name), name);
    }
    await page.close();
  });

  test(`${file}: the script's parts sit on the slider; .below puts buttons and dots under the track`, async () => {
    const page = await open(file);
    const slider = await rect(page, "parts");
    const next = await rect(page, "parts-next");
    assert.ok(Math.abs(next.y + next.height / 2 - (slider.y + slider.height / 2)) < 1, "next is centered vertically");
    assert.ok(Math.abs(next.right - slider.right) < 20, "next is at the inline end");
    const playIcon = await page.evaluate(() => getComputedStyle(document.getElementById("parts-play")).backgroundImage);
    assert.match(playIcon, /rect/, "data-peak-playing shows the pause icon");

    const row = await rect(page, "row-track");
    const rowSlider = await rect(page, "row");
    assert.ok(rowSlider.bottom - row.bottom >= 44, "room for the controls below the track");
    await page.close();
  });

  test(`${file}: a figure's caption is on its slide`, async () => {
    const page = await open(file);
    const caption = await page.evaluate(() => getComputedStyle(document.getElementById("plain-caption")).position);
    assert.equal(caption, "absolute");
    const figure = await rect(page, "plain-3");
    const box = await rect(page, "plain-caption");
    assert.ok(box.bottom <= figure.bottom && box.top >= figure.top);
    await page.close();
  });

  test(`${file}: thumbnails line up at the top of a grid row, also next to a figure with a caption (B42)`, async () => {
    const page = await open(file);
    const thumb = await rect(page, "thumb");
    const img = await rect(page, "thumb-img");
    const other = await rect(page, "thumb-figure-img");
    assert.equal(img.top, other.top, "both images start at the row's top");
    assert.equal(thumb.height, img.height, "the button isn't stretched to the row's height");
    assert.equal(Math.round(img.width), Math.round(img.height), "square by default");
    await page.close();
  });

  test(`${file}: the lightbox fills the viewport over a dark backdrop and shows whole images`, async () => {
    const page = await open(file);
    await page.click("#thumb");
    await page.waitForTimeout(300);
    const box = await rect(page, "lightbox");
    assert.deepEqual([box.x, box.y, box.width, box.height], [0, 0, 900, 800]);
    const style = await page.evaluate(() => {
      const d = document.getElementById("lightbox");
      const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d");
      ctx.fillStyle = getComputedStyle(d, "::backdrop").backgroundColor;
      ctx.fillRect(0, 0, 1, 1);
      return {
        backdrop: [...ctx.getImageData(0, 0, 1, 1).data],
        fit: getComputedStyle(document.getElementById("lightbox-1")).objectFit,
        trackHeight: document.getElementById("lightbox-track").getBoundingClientRect().height,
      };
    });
    assert.ok(style.backdrop.slice(0, 3).every((v) => v < 40), `dark backdrop: ${style.backdrop}`);
    assert.equal(style.fit, "contain");
    assert.equal(style.trackHeight, 800);
    const close = await rect(page, "lightbox-close");
    assert.ok(close.right > 840 && close.top < 20, "close button in the top inline-end corner");
    await page.click("#lightbox-close");
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => document.getElementById("lightbox").open), false);
    await page.close();
  });
}
