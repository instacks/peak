// What the photographer example found (docs/PLAN.md B79–B82, §7.3): a header that lies over a
// full-screen slider, a backdrop whose image is an <img> or <picture> (responsive sources) with a
// fading scrim and a ratio, a lightbox thumbnail with a picture, the lightbox loading the large
// file of a srcset, a section that is a grid, thumbnails in a masonry wall, and a page that is
// dark until the visitor picks a scheme. Both builds.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, serve, luminance } from "./helpers.mjs";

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

async function open(build, fixture = "photo.html", { width = 1280, height = 900, colorScheme = "light", init } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme, reducedMotion: "reduce" });
  if (init) await context.addInitScript(init.fn, init.arg);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e)));
  await page.goto(site.url(`/test/fixtures/${fixture}?build=${build}`));
  await page.waitForLoadState("load");
  page.done = () => context.close();
  return page;
}

const rect = (page, id) => page.evaluate((id) => document.getElementById(id).getBoundingClientRect().toJSON(), id);
const style = (page, id, prop, pseudo) =>
  page.evaluate(([id, prop, pseudo]) => getComputedStyle(document.getElementById(id), pseudo)[prop], [id, prop, pseudo ?? null]);
const px = (value) => parseFloat(value);
const rem = (page) => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
// A computed color as sRGB channels (light-dark() and oklch resolved by painting it)
const rgb = (page, id, prop) =>
  page.evaluate(
    ([id, prop]) => {
      const c = document.createElement("canvas").getContext("2d");
      c.fillStyle = getComputedStyle(document.getElementById(id))[prop];
      c.fillRect(0, 0, 1, 1);
      const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
      return { r, g, b };
    },
    [id, prop],
  );

for (const build of ["global", "scoped"]) {
  test(`${build}: a header with data-peak-nav-style="overlay" lies over a full-screen slider, in the dark scheme's colors`, async () => {
    const page = await open(build);
    const [header, cover, track] = [await rect(page, "header"), await rect(page, "cover"), await rect(page, "cover-track")];
    assert.equal(await style(page, "header", "position"), "absolute");
    assert.equal(header.top, 0);
    assert.equal(Math.round(header.width), await page.evaluate(() => document.documentElement.clientWidth), "the header spans the viewport");
    assert.equal(cover.top, 0, "the slider starts at the top of the page, under the header");
    assert.ok(px(await style(page, "header", "zIndex")) > 1, "above the slider's buttons");
    assert.equal(await style(page, "header", "colorScheme"), "dark");
    assert.ok(luminance(await rgb(page, "title", "color")) > 0.6, "a light title on the light page");
    assert.ok(luminance(await rgb(page, "nav-link", "color")) > 0.3, "light links");
    assert.ok(luminance(await rgb(page, "scheme", "backgroundColor")) < 0.1, "a dark select");
    assert.match(await style(page, "header", "backgroundImage"), /linear-gradient/, "on a dark fade");
    assert.equal(Math.round(track.height), 900);
    await page.done();
  });

  test(`${build}: a .cover slider fills the screen with square corners, a section's space below, and the pause button at the bottom`, async () => {
    const page = await open(build);
    const track = await rect(page, "cover-track");
    assert.equal(Math.round(track.height), 900, "as tall as the viewport");
    assert.equal(Math.round(track.width), await page.evaluate(() => document.documentElement.clientWidth), "outside .container: the full width");
    assert.equal(await style(page, "cover-track", "borderTopLeftRadius"), "0px");
    const spacing = await page.evaluate(() => {
      const section = document.getElementById("cover").insertAdjacentElement("afterend", document.createElement("section"));
      const value = getComputedStyle(section).marginBottom;
      section.remove();
      return value;
    });
    assert.equal(await style(page, "cover", "marginBottom"), spacing, "spaced like a section");
    const play = await page.evaluate(() => document.querySelector("#cover .peak-slider-play").getBoundingClientRect().toJSON());
    assert.ok(play.top > track.height / 2, "the autoplay toggle at the bottom, clear of an overlay header");
    await page.evaluate(() => document.getElementById("cover").style.setProperty("--peak-cover-offset", "100px"));
    assert.equal(Math.round((await rect(page, "cover-track")).height), 800, "less --peak-cover-offset");
    assert.deepEqual(page.errors, []);
    await page.done();
  });

  test(`${build}: a backdrop's image can be an img: it fills the card under a scrim layer, --peak-backdrop-ratio sizes the card`, async () => {
    const page = await open(build);
    const [card, img, flat, flatImg] = [await rect(page, "card"), await rect(page, "card-img"), await rect(page, "card-flat"), await rect(page, "card-flat-img")];
    for (const [box, picture] of [[card, img], [flat, flatImg]]) {
      for (const side of ["top", "left", "width", "height"]) assert.ok(Math.abs(box[side] - picture[side]) < 1, `the image covers the card (${side})`);
    }
    assert.ok(Math.abs(card.height - (card.width * 5) / 4) < 1, "4 / 5");
    assert.equal(await style(page, "card-img", "position"), "absolute");
    assert.equal(await style(page, "card-img", "objectFit"), "cover");
    assert.equal(await style(page, "card-img", "zIndex"), "-1");
    assert.equal(await style(page, "card-flat", "content", "::after"), '""', "the scrim is a layer over the image");
    assert.match(await style(page, "card-flat", "backgroundImage", "::after"), /linear-gradient/);
    assert.ok(luminance(await rgb(page, "card-link", "color")) > 0.8, "white text over it, as on any backdrop");
    // Clicked anywhere, the linked card still follows its link
    await page.locator("#card").click({ position: { x: card.width / 2, y: 20 } });
    assert.match(page.url(), /#$/);
    await page.done();
  });

  test(`${build}: .fade: the scrim fades out toward the top and the content sits at the bottom, also with a background image`, async () => {
    const page = await open(build);
    const [card, title] = [await rect(page, "card"), await rect(page, "card-title")];
    assert.ok(title.bottom > card.bottom - 3 * (await rem(page)), "the title at the bottom of the card");
    assert.match(await style(page, "card", "backgroundImage", "::after"), /linear-gradient\(to top/);
    const [bg, text] = [await rect(page, "bg-fade"), await rect(page, "bg-fade-text")];
    assert.ok(Math.abs(bg.height - bg.width / 3) < 1 || bg.height > bg.width / 3, "3 / 1, or taller for its content");
    assert.ok(text.bottom > bg.bottom - 3 * (await rem(page)), "the text at the bottom");
    assert.equal(await style(page, "bg-fade", "boxShadow"), "none", "the flat scrim gives way to the fading layer");
    assert.notEqual(await style(page, "bg-plain", "boxShadow"), "none", "a plain backdrop keeps its inset scrim");
    assert.match(await style(page, "bg-plain", "content", "::after"), /^(none|normal)$/);
    await page.done();
  });

  test(`${build}: a band's picture runs to the viewport edges and fills the band; the portrait source on a phone`, async () => {
    const page = await open(build);
    const [band, img, title, container] = [await rect(page, "band"), await rect(page, "band-img"), await rect(page, "band-title"), await rect(page, "container")];
    const viewport = await page.evaluate(() => document.documentElement.clientWidth);
    assert.equal(Math.round(img.left), 0);
    assert.equal(Math.round(img.width), viewport);
    assert.ok(Math.abs(img.top - band.top) < 1 && Math.abs(img.height - band.height) < 1, "as tall as the band");
    assert.ok(title.left >= container.left, "the text stays in the container");
    assert.ok(Math.abs(band.height - (900 - 400)) < 1, ".peak-cover less the offset");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, "no sideways scroll");
    await page.done();
    const phone = await open(build, "photo.html", { width: 390, height: 800 });
    assert.match(await phone.evaluate(() => document.getElementById("band-img").currentSrc), /photo-fjord-tall\.svg$/, "the phone crop");
    assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0);
    await phone.done();
  });

  test(`${build}: a lightbox thumbnail whose image is in a picture is sized, square-cornered and zooms like one with an img (B79)`, async () => {
    const page = await open(build);
    for (const prop of ["aspectRatio", "objectFit", "borderTopLeftRadius", "display"]) {
      assert.equal(await style(page, "thumb-img", prop), await style(page, "thumb-plain-img", prop), prop);
    }
    assert.equal(Math.round((await rect(page, "thumb-img")).height), Math.round((await rect(page, "thumb-img")).width), "square by default");
    // The page opens with reduced motion, where thumbnails don't zoom (B98)
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.hover("#thumb");
    await page.waitForFunction(() => getComputedStyle(document.getElementById("thumb-img")).scale === "1.04");
    await page.done();
  });

  test(`${build}: a gallery of pictures: thumbnails in the masonry wall keep its gap (B82), the lightbox loads the large file (B80)`, async () => {
    const page = await open(build);
    await page.waitForFunction(() => document.querySelectorAll("#gallery .peak-lightbox-thumb").length === 6);
    // currentSrc stays empty until the image is selected: wait for it under a loaded test run.
    await page.waitForFunction(() => [...document.querySelectorAll("#gallery .peak-lightbox-thumb img")].every((i) => i.currentSrc), null, { timeout: 5000 }).catch(() => {});
    const thumbs = await page.evaluate(() =>
      [...document.querySelectorAll("#gallery .peak-lightbox-thumb")].map((t) => ({ ...t.getBoundingClientRect().toJSON(), src: t.querySelector("img").currentSrc })),
    );
    // Only the two pictures the page doesn't also use full size: Chrome takes a larger file it
    // already has in its cache, so the others come out large when they were loaded first
    const once = thumbs.map((t) => t.src.split("/").pop()).filter((f) => /cliffs|harbour/.test(f));
    assert.deepEqual(once, ["photo-cliffs-s.svg", "photo-harbour-s.svg"], "the thumbnails take the small file (sizes: a third of the viewport)");
    const column = thumbs.filter((t) => Math.abs(t.left - thumbs[0].left) < 1).sort((a, b) => a.top - b.top);
    assert.ok(column.length >= 2, "two thumbnails in the first column");
    const gap = column[1].top - column[0].bottom;
    assert.ok(gap > 0.5 * (await rem(page)), `a gap between thumbnails in a column (${gap}px)`);
    assert.ok(Math.abs(thumbs[0].height - (thumbs[0].width * 1000) / 1600) < 1, "the image's own ratio (--peak-lightbox-thumb-ratio: auto)");
    await page.click("#gallery .peak-lightbox-thumb >> nth=1");
    // The dialog opens on the click; the script moves it to the clicked picture a frame later
    await page.waitForFunction(() => document.querySelector("dialog.peak-lightbox[open] .peak-slider-caption")?.textContent === "Cliffs", null, { timeout: 5000 }).catch(() => {});
    const lightbox = await page.evaluate(() => {
      const d = document.querySelector("dialog.peak-lightbox[open]");
      return { sizes: [...d.querySelectorAll("source")].map((s) => s.getAttribute("sizes")), caption: d.querySelector(".peak-slider-caption")?.textContent };
    });
    assert.ok(lightbox.sizes.every((s) => s === "100vw"), "the copies are sized for the full screen");
    assert.equal(lightbox.caption, "Cliffs");
    await page.waitForFunction(() => /photo-cliffs\.svg$/.test(document.querySelectorAll("dialog.peak-lightbox[open] img")[1].currentSrc));
    assert.deepEqual(page.errors, []);
    await page.done();
  });

  test(`${build}: a section that is a grid or a cluster keeps a section's space below it (B81)`, async () => {
    const page = await open(build);
    const spacing = await style(page, "after-grid", "marginBottom");
    assert.equal(await style(page, "section-grid", "marginBottom"), spacing);
    assert.equal(await style(page, "section-cluster", "marginBottom"), spacing);
    assert.notEqual(await style(page, "div-grid", "marginBottom"), "0px", "a grid that isn't a section is still spaced");
    await page.done();
  });

  test(`${build}: a page with data-theme="dark" stays dark until the visitor picks a scheme, which peak-scheme.js remembers`, async () => {
    const page = await open(build, "photo-dark.html");
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark");
    assert.equal(await page.evaluate(() => document.getElementById("scheme").value), "dark");
    assert.ok(luminance(await rgb(page, "text", "color")) > 0.6, "light text on a light-scheme system");
    await page.selectOption("#scheme", "light");
    assert.ok(luminance(await rgb(page, "text", "color")) < 0.1);
    await page.done();
    const saved = await open(build, "photo-dark.html", { init: { fn: (s) => localStorage.setItem("peak-scheme", s), arg: "light" } });
    assert.equal(await saved.evaluate(() => document.documentElement.dataset.theme), "light", "a saved choice wins over the page's default");
    assert.equal(await saved.evaluate(() => document.getElementById("scheme").value), "light");
    await saved.done();
    const auto = await open(build, "photo-dark.html", { colorScheme: "light", init: { fn: (s) => localStorage.setItem("peak-scheme", s), arg: "" } });
    assert.equal(await auto.evaluate(() => document.documentElement.dataset.theme), undefined, "Auto follows the system");
    assert.ok(luminance(await rgb(auto, "text", "color")) < 0.1);
    await auto.done();
  });
}
