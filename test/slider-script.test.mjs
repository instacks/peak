// peak-slider.js (src/js/, built by rollup into dist/) on Peak's CSS, in the global and scoped builds: parts and ARIA, moving
// (buttons, keys, native scroll, drag, commands), the change event, autoplay and what holds it,
// data-attribute start-up and labels, lazy images, the lightbox, the gallery and destroy().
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

/** Most tests run with reduced motion: scrolling is instant, so states can be read at once */
async function open(build, { motion = "reduce", options = "{}", viewport = { width: 900, height: 700 } } = {}) {
  const page = await browser.newPage({ viewport, reducedMotion: motion });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(site.url(`/test/fixtures/slider-script.html?build=${build}`));
  await page.evaluate((options) => {
    window.events = [];
    const main = document.getElementById("main");
    main.addEventListener("peak-slider:change", (e) => window.events.push([e.detail.previous, e.detail.index]));
    window.main = new PeakSlider(main, JSON.parse(options));
  }, options);
  page.errors = errors;
  return page;
}

const state = (page, id = "main") =>
  page.evaluate((id) => {
    const el = document.getElementById(id);
    const s = PeakSlider.get(el);
    return {
      index: s.index,
      scroll: Math.round(s.track.scrollLeft),
      width: s.track.clientWidth,
      dot: s.dots.findIndex((d) => d.getAttribute("aria-current") === "true"),
      caption: el.querySelector(".peak-slider-caption")?.textContent,
      inert: s.slides.map((x) => x.inert),
    };
  }, id);

for (const build of ["global", "scoped"]) {
  test(`${build}: creates its parts and the carousel ARIA, and turns Peak's CSS controls off`, async () => {
    const page = await open(build);
    const r = await page.evaluate(() => {
      const el = document.getElementById("main");
      const track = el.querySelector(".peak-slider-track");
      return {
        parts: [...el.children].map((c) => c.className),
        role: [el.getAttribute("role"), el.getAttribute("aria-roledescription"), track.tabIndex],
        slide: track.children[0].getAttribute("role"),
        labels: [...el.querySelectorAll("button")].map((b) => b.getAttribute("aria-label")),
        cssButton: getComputedStyle(track, "::scroll-button(inline-end)").content,
        cssDots: getComputedStyle(track).scrollMarkerGroup,
        prevPos: getComputedStyle(el.querySelector(".peak-slider-prev")).position,
      };
    });
    assert.deepEqual(r.parts, ["peak-slider-track", "peak-slider-prev", "peak-slider-next", "peak-slider-caption", "peak-slider-dots"]);
    assert.deepEqual(r.role, ["region", "carousel", 0]);
    assert.equal(r.slide, null, "no role=group: Pico styles it as an input group");
    assert.deepEqual(r.labels, ["Previous slide", "Next slide", "Go to slide 1", "Go to slide 2", "Go to slide 3", "Go to slide 4"]);
    assert.match(r.cssButton, /^(none|normal)$/);
    assert.equal(r.cssDots, "none");
    assert.equal(r.prevPos, "absolute", "Peak styles the parts");
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test(`${build}: buttons, dots and goTo() scroll the track; captions, dots and inert follow; loop wraps`, async () => {
    const page = await open(build);
    let s = await state(page);
    assert.deepEqual([s.index, s.scroll, s.dot, s.caption], [0, 0, 0, "One"]);
    await page.click("#main .peak-slider-next");
    s = await state(page);
    assert.deepEqual([s.index, s.scroll, s.dot, s.caption], [1, s.width, 1, "Two"]);
    await page.waitForFunction(() => document.getElementById("m1").inert && !document.getElementById("m2").inert);
    await page.click("#main .peak-slider-dots button:nth-child(4)");
    s = await state(page);
    assert.deepEqual([s.index, s.scroll, s.caption], [3, 3 * s.width, ""]);
    await page.click("#main .peak-slider-next");
    assert.equal((await state(page)).index, 0, "wraps to the first");
    await page.click("#main .peak-slider-prev");
    assert.equal((await state(page)).index, 3, "wraps to the last");
    assert.deepEqual(await page.evaluate(() => window.events), [[0, 1], [1, 3], [3, 0], [0, 3]]);
    await page.close();
  });

  test(`${build}: without loop the ends disable the buttons`, async () => {
    const page = await open(build, { options: '{"loop": false}' });
    const disabled = () => page.evaluate(() => [main.prevBtn.disabled, main.nextBtn.disabled]);
    assert.deepEqual(await disabled(), [true, false]);
    await page.evaluate(() => main.goTo(3));
    assert.deepEqual(await disabled(), [false, true]);
    await page.evaluate(() => main.next());
    assert.equal((await state(page)).index, 3);
    await page.close();
  });

  test(`${build}: arrow keys, Home and End; reversed in a right-to-left page`, async () => {
    const page = await open(build);
    await page.focus("#main-track");
    await page.keyboard.press("ArrowRight");
    assert.equal((await state(page)).index, 1);
    await page.keyboard.press("End");
    assert.equal((await state(page)).index, 3);
    await page.keyboard.press("Home");
    assert.equal((await state(page)).index, 0);
    await page.evaluate(() => (document.documentElement.dir = "rtl"));
    await page.keyboard.press("ArrowLeft");
    const s = await state(page);
    assert.equal(s.index, 1);
    assert.equal(s.scroll, -s.width, "scrolls toward the left");
    await page.close();
  });

  test(`${build}: a native scroll (a swipe, a CSS dot) updates the index and fires change`, async () => {
    const page = await open(build);
    await page.evaluate(() => (document.getElementById("main-track").scrollLeft = 2 * document.getElementById("main-track").clientWidth));
    await page.waitForFunction(() => main.index === 2);
    const s = await state(page);
    assert.deepEqual([s.dot, s.caption], [2, "Three"]);
    assert.deepEqual(await page.evaluate(() => window.events), [[0, 2]]);
    await page.close();
  });

  test(`${build}: Invoker Commands: --peak-next, --peak-go-to with the button's value`, async () => {
    const page = await open(build);
    await page.click("#cmd-next");
    assert.equal((await state(page)).index, 1);
    await page.click("#cmd-go");
    assert.equal((await state(page)).index, 3);
    await page.close();
  });

  test(`${build}: dragging with a mouse moves one slide; the click after a drag doesn't follow a link`, async () => {
    const page = await open(build, { motion: "no-preference" });
    const box = await page.locator("#main-track").boundingBox();
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + 600, y);
    await page.mouse.down();
    await page.mouse.move(box.x + 450, y, { steps: 5 });
    await page.mouse.up();
    await page.waitForFunction(() => main.index === 1 && Math.abs(main.track.scrollLeft - main.track.clientWidth) < 2);
    // Drag across the link slide (3): no navigation
    await page.evaluate(() => main.goTo(2, { behavior: "instant" }));
    await page.mouse.move(box.x + 600, y);
    await page.mouse.down();
    await page.mouse.move(box.x + 300, y, { steps: 5 });
    await page.mouse.up();
    await page.waitForFunction(() => main.index === 3);
    assert.equal(new URL(page.url()).hash, "");
    await page.close();
  });

  test(`${build}: autoplay from data attributes, with a pause button; hover, focus and a hidden tab hold it`, async () => {
    const page = await open(build, { motion: "no-preference" });
    const auto = () => page.evaluate(() => {
      const s = PeakSlider.get(document.getElementById("auto"));
      const b = s.el.querySelector(".peak-slider-play");
      return { index: s.index, running: s.running, playing: s.playing, label: b.getAttribute("aria-label"), data: b.hasAttribute("data-peak-playing"), live: s.track.getAttribute("aria-live"), loop: s.settings.loop, interval: s.settings.interval };
    });
    let a = await auto();
    assert.deepEqual([a.playing, a.label, a.data, a.live, a.loop, a.interval], [true, "Stop slide show", true, "off", false, 300]);
    await page.waitForFunction(() => PeakSlider.get(document.getElementById("auto")).index === 1);

    await page.hover("#auto .peak-slider-track");
    a = await auto();
    assert.deepEqual([a.running, a.playing], [false, true], "hover holds it");
    await page.mouse.move(0, 0);
    assert.equal((await auto()).running, true);

    await page.focus("#auto .peak-slider-track");
    assert.equal((await auto()).running, false, "focus holds it");
    await page.evaluate(() => document.activeElement.blur());

    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { value: true, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    assert.equal((await auto()).running, false, "a hidden tab holds it");
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { value: false, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });

    await page.click("#auto .peak-slider-play");
    a = await auto();
    assert.deepEqual([a.playing, a.label, a.data, a.live], [false, "Start slide show", false, "polite"]);
    const at = a.index;
    await page.waitForTimeout(700);
    assert.equal((await auto()).index, at, "stays paused");

    await page.click("#auto .peak-slider-play");
    a = await auto();
    assert.deepEqual([a.playing, a.running], [true, true], "pressing play starts it, though the pointer is on it");
    await page.close();
  });

  test(`${build}: with reduced motion autoplay starts paused`, async () => {
    const page = await open(build);
    const playing = await page.evaluate(() => PeakSlider.get(document.getElementById("auto")).playing);
    assert.equal(playing, false);
    await page.close();
  });

  test(`${build}: images after the first view load lazily; the ones next to the current slide load early`, async () => {
    const page = await open(build, { options: '{"loop": false}' });
    const loading = () => page.evaluate(() => [...document.querySelectorAll("#main-track img")].map((i) => i.loading));
    assert.deepEqual(await loading(), ["auto", "eager", "lazy", "lazy"]);
    await page.evaluate(() => main.goTo(1));
    assert.deepEqual(await loading(), ["auto", "eager", "eager", "lazy"]);
    await page.close();
  });

  test(`${build}: a lightbox thumbnail opens the dialog at its data-peak-slide; arrows work in the dialog`, async () => {
    const page = await open(build);
    await page.click("#thumb");
    await page.waitForFunction(() => document.getElementById("lightbox").open && PeakSlider.get(document.getElementById("lightbox-slider")).index === 2);
    const s = await state(page, "lightbox-slider");
    assert.equal(s.scroll, 2 * s.width);
    assert.equal(s.width, 900, "the slider fills the viewport");
    await page.keyboard.press("ArrowLeft");
    assert.equal((await state(page, "lightbox-slider")).index, 1);
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(() => document.getElementById("lightbox").open), false);
    await page.close();
  });

  test(`${build}: labels from data attributes, with {n} in the dots' label`, async () => {
    const page = await open(build);
    const labels = await page.evaluate(() => [...document.querySelectorAll("#de button")].map((b) => b.getAttribute("aria-label")));
    assert.deepEqual(labels, ["Zurück", "Weiter", "Bild 1", "Bild 2"]);
    await page.close();
  });

  test(`${build}: a gallery: its images become lightbox thumbnails, and the lightbox is built from the same list`, async () => {
    const page = await open(build);
    const r = await page.evaluate(() => {
      const g = document.getElementById("gallery");
      const dialog = g.nextElementSibling;
      const thumbs = [...g.querySelectorAll("button.peak-lightbox-thumb")];
      const slides = [...dialog.querySelectorAll(".peak-slider-track > *")];
      return {
        dialog: [dialog.localName, dialog.id, dialog.className, dialog.getAttribute("closedby"), dialog.getAttribute("aria-label")],
        close: [dialog.querySelector(":scope > button[rel=prev]").getAttribute("aria-label"), dialog.querySelector(":scope > button").getAttribute("commandfor")],
        thumbs: thumbs.map((b) => [b.getAttribute("aria-label"), b.getAttribute("commandfor"), b.dataset.peakSlide, b.querySelector("img").alt]),
        figure: g.querySelector("figure > button + figcaption")?.textContent,
        items: [...g.children].map((c) => c.localName),
        slides: slides.map((s) => [s.localName, s.getAttribute("alt"), s.getAttribute("id"), s.getAttribute("class"), s.dataset.peakCaption ?? null]),
        next: dialog.querySelector(".peak-slider-next").getAttribute("aria-label"),
        loop: PeakSlider.get(dialog.querySelector(".peak-slider")).settings.loop,
        thumbSize: thumbs.every((b) => { const i = b.querySelector("img").getBoundingClientRect(); return Math.round(i.width) === Math.round(i.height); }),
      };
    });
    assert.deepEqual(r.dialog, ["dialog", "gallery-lightbox", "peak-lightbox", "any", "Reisen"]);
    assert.deepEqual(r.close, ["Schließen", "gallery-lightbox"]);
    assert.deepEqual(r.thumbs, [
      ["Öffnen: Red", "gallery-lightbox", "0", ""],
      ["Öffnen: Green", "gallery-lightbox", "1", ""],
      ["Öffnen: 3", "gallery-lightbox", "2", ""],
    ], "named buttons, so their images are decorative; {alt} is the number without alt text");
    assert.equal(r.figure, "A green field", "the caption stays under its thumbnail");
    assert.deepEqual(r.items, ["button", "figure", "button", "p"]);
    assert.deepEqual(r.slides, [
      ["img", "Red", null, null, null],
      ["img", "Green", null, null, "A green field"],
      ["img", null, null, null, null],
    ], "copies with their alt text, without id and class; captions from figcaption");
    assert.equal(r.next, "Weiter", "the gallery's labels reach its lightbox");
    assert.equal(r.loop, false, "the gallery's options reach its lightbox");
    assert.equal(r.thumbSize, true, "Peak's square thumbnails");

    await page.click('#gallery button[data-peak-slide="1"]');
    await page.waitForFunction(() => document.getElementById("gallery-lightbox").open && PeakSlider.get(document.querySelector("#gallery-lightbox .peak-slider")).index === 1);
    assert.equal(await page.evaluate(() => document.querySelector("#gallery-lightbox .peak-slider-caption").textContent), "A green field");
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.evaluate(() => PeakSlider.get(document.querySelector("#gallery-lightbox .peak-slider")).index), 2);
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(() => document.getElementById("gallery-lightbox").open), false);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test(`${build}: a gallery's destroy() removes the lightbox and gives the images back`, async () => {
    const page = await open(build);
    const r = await page.evaluate(() => {
      const g = document.getElementById("gallery");
      const before = g.innerHTML;
      PeakSlider.Gallery.get(g).destroy();
      const restored = [...g.children].map((c) => c.localName);
      const img = document.getElementById("g1");
      const back = { restored, alt: img.alt, cls: img.className, noAlt: g.children[2].hasAttribute("alt"), dialog: !!document.getElementById("gallery-lightbox") };
      const again = new PeakSlider.Gallery(g);
      return { ...back, again: g.innerHTML === before && again === PeakSlider.Gallery.get(g) && !!document.getElementById("gallery-lightbox") };
    });
    assert.deepEqual(r, { restored: ["img", "figure", "img", "p"], alt: "Red", cls: "x", noAlt: false, dialog: false, again: true });
    await page.close();
  });

  test(`${build}: data-peak-thumbnails: only the first images are thumbnails, the lightbox has them all`, async () => {
    const page = await open(build);
    const r = await page.evaluate(() => {
      const g = document.getElementById("cover");
      return {
        items: [...g.children].map((c) => [c.localName, c.hidden]),
        thumbs: [...g.querySelectorAll("button")].map((b) => b.getAttribute("aria-label")),
        slides: [...g.nextElementSibling.querySelectorAll(".peak-slider-track > *")].map((s) => s.alt),
        none: [document.getElementById("hidden-gallery").hidden, document.querySelectorAll("#hidden-gallery button").length,
          document.getElementById("hidden-gallery").nextElementSibling.querySelectorAll(".peak-slider-track > *").length],
      };
    });
    assert.deepEqual(r.items, [["figure", false], ["img", true], ["img", true]]);
    assert.deepEqual(r.thumbs, ["Open: A"]);
    assert.deepEqual(r.slides, ["A", "B", "C"]);
    assert.deepEqual(r.none, [true, 0, 2], "0: the list is hidden, the lightbox is still built");
    assert.equal(await page.locator("#cover img[alt=B]").isVisible(), false);

    await page.click("#cover button");
    await page.waitForFunction(() => document.getElementById("cover-lightbox").open);
    assert.equal(await page.evaluate(() => PeakSlider.get(document.querySelector("#cover-lightbox .peak-slider")).index), 0);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.evaluate(() => PeakSlider.get(document.querySelector("#cover-lightbox .peak-slider")).index), 2);
    await page.close();
  });

  test(`${build}: a link or a button with data-peak-lightbox opens a gallery's lightbox (or a dialog) at data-peak-slide`, async () => {
    const page = await open(build);
    const slider = (id) => `PeakSlider.get(document.querySelector("#${id} .peak-slider")).index`;
    const aria = await page.evaluate(() => ["open-link", "open-button", "open-own"].map((id) => {
      const t = document.getElementById(id);
      return [t.getAttribute("aria-haspopup"), t.getAttribute("aria-controls")];
    }));
    assert.deepEqual(aria, [["dialog", "hidden-gallery-lightbox"], ["dialog", "hidden-gallery-lightbox"], [null, "mine"]],
      "a gallery marks its own triggers, and keeps what the author set");

    await page.click("#open-link");
    assert.equal(await page.evaluate(`document.getElementById("hidden-gallery-lightbox").open && ${slider("hidden-gallery-lightbox")}`), 1,
      "open at once, at its slide");
    assert.equal(await page.evaluate(() => location.hash), "", "the link's href isn't followed");
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(() => document.getElementById("hidden-gallery-lightbox").open), false);

    await page.click("#open-button");
    assert.equal(await page.evaluate(`document.getElementById("hidden-gallery-lightbox").open && ${slider("hidden-gallery-lightbox")}`), 0);
    await page.keyboard.press("Escape");

    await page.click("#open-own");
    assert.equal(await page.evaluate(`document.getElementById("lightbox").open && PeakSlider.get(document.getElementById("lightbox-slider")).index`), 1,
      "by the id of a lightbox written by hand");
    await page.keyboard.press("Escape");
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test(`${build}: a gallery of one image: a lightbox without previous, next and dots`, async () => {
    const page = await open(build);
    await page.click("#single button");
    await page.waitForFunction(() => document.getElementById("single-lightbox").open);
    const r = await page.evaluate(() => {
      const s = document.querySelector("#single-lightbox .peak-slider");
      return [s.querySelectorAll(".peak-slider-prev, .peak-slider-next, .peak-slider-dots").length, PeakSlider.get(s).index];
    });
    assert.deepEqual(r, [0, 0]);
    await page.close();
  });

  // WebKit runs a deferred script before a stylesheet that is still loading: the slides were plain
  // blocks, the second one passed for the current one, and Next skipped a slide
  test(`${build}: started before the stylesheet, it waits for it and begins at its start slide (B144)`, async () => {
    const page = await open(build);
    const at = (start) =>
      page.evaluate(async (startIndex) => {
        const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        window.main.destroy();
        window.events.length = 0;
        const sheets = [...document.styleSheets];
        sheets.forEach((sheet) => (sheet.disabled = true));
        // As in a figure: its margin puts the first slide further in than the second
        document.querySelector("#main .peak-slider-track > *").style.marginInlineStart = "40px";
        window.main = new PeakSlider(document.getElementById("main"), { startIndex });
        await frames();
        document.querySelector("#main .peak-slider-track > *").style.marginInlineStart = "";
        sheets.forEach((sheet) => (sheet.disabled = false));
        await frames();
        await frames();
        return window.events.length;
      }, start);
    for (const start of [0, 2]) {
      assert.equal(await at(start), 0, "no change event: nothing moved");
      const s = await state(page);
      assert.deepEqual([s.index, s.dot, Math.round(s.scroll / s.width)], [start, start, start]);
    }
    await page.evaluate(() => window.main.goTo(0));
    await page.click("#main .peak-slider-next");
    assert.equal((await state(page)).index, 1, "Next goes to the second slide");
    await page.close();
  });

  test(`${build}: destroy() shows hidden images again and clears the triggers' ARIA`, async () => {
    const page = await open(build);
    const r = await page.evaluate(() => {
      PeakSlider.Gallery.get(document.getElementById("cover")).destroy();
      PeakSlider.Gallery.get(document.getElementById("hidden-gallery")).destroy();
      const link = document.getElementById("open-link");
      link.click(); // no gallery any more: a plain link
      return {
        cover: [...document.getElementById("cover").children].map((c) => c.hidden),
        hidden: document.getElementById("hidden-gallery").hidden,
        aria: [link.hasAttribute("aria-haspopup"), link.hasAttribute("aria-controls")],
        hash: location.hash,
      };
    });
    assert.deepEqual(r, { cover: [false, false, false], hidden: false, aria: [false, false], hash: "#hidden-gallery" });
    await page.close();
  });

  test(`${build}: destroy() removes what it added and frees the element`, async () => {
    const page = await open(build);
    const r = await page.evaluate(() => {
      main.goTo(2);
      main.destroy();
      const el = document.getElementById("main");
      const again = new PeakSlider(el);
      const fresh = again !== main;
      again.destroy();
      return {
        children: el.children.length,
        role: el.getAttribute("role"),
        tabindex: el.querySelector(".peak-slider-track").getAttribute("tabindex"),
        live: el.querySelector(".peak-slider-track").getAttribute("aria-live"),
        inert: [...el.querySelector(".peak-slider-track").children].some((s) => s.inert),
        fresh,
        same: new PeakSlider(document.getElementById("auto")) === PeakSlider.get(document.getElementById("auto")),
      };
    });
    assert.deepEqual(r, { children: 1, role: null, tabindex: null, live: null, inert: false, fresh: true, same: true });
    await page.close();
  });
}
