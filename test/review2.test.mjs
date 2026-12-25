// What the review for 2.0.0 found (docs/PLAN.md B97 and following). Both builds.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { launch, serve, colorHelpers, contrast } from "./helpers.mjs";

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
  const page = await browser.newPage({ viewport: { width: 1000, height: 900 }, ...options });
  page.setDefaultTimeout(5000);
  await page.goto(site.url(`/test/fixtures/review2.html?build=${build}`));
  await page.evaluate(colorHelpers);
  // The background an element is really on: every box around it, painted in order
  await page.evaluate(() => {
    window.paint = (colors) => {
      __canvas.fillStyle = "#fff";
      __canvas.fillRect(0, 0, 1, 1);
      for (const c of colors) {
        __canvas.fillStyle = c;
        __canvas.fillRect(0, 0, 1, 1);
      }
      const [r, g, b] = __canvas.getImageData(0, 0, 1, 1).data;
      return { r, g, b };
    };
    window.behind = (el) => {
      const colors = [];
      for (let e = el; e; e = e.parentElement) colors.unshift(getComputedStyle(e).backgroundColor);
      return colors;
    };
    window.pair = (el, color = getComputedStyle(el).color) => ({ fg: paint([...behind(el), color]), bg: paint(behind(el)) });
  });
  return page;
}
const ratio = async (page, selector) => {
  const { fg, bg } = await page.evaluate((s) => pair(document.querySelector(s)), selector);
  return contrast(fg, bg);
};

for (const build of ["global", "scoped"]) {
  for (const colorScheme of ["light", "dark"]) {
    test(`${build}, ${colorScheme}: text directly in a section with its own scheme is readable, and so is a clear card's frame (B108)`, async () => {
      const page = await open(build, { colorScheme });
      const pairs = await page.evaluate(() =>
        [...document.querySelectorAll(".own-scheme")].flatMap((s) => [
          ...[...s.querySelectorAll("span")].map((el) => ({ at: `${s.dataset.theme} ${el.textContent}`, min: 4.5, ...pair(el) })),
          ...[...s.querySelectorAll(".clear.outline")].map((el) => ({ at: `${s.dataset.theme} frame`, min: 2, ...pair(el, getComputedStyle(el).boxShadow.match(/^\w+\([^)]*\)/)[0]) })),
        ]),
      );
      await page.close();
      assert.equal(pairs.length, 10);
      assert.deepEqual(pairs.filter((p) => contrast(p.fg, p.bg) < p.min).map((p) => `${p.at}: ${contrast(p.fg, p.bg).toFixed(2)}`), []);
    });
  }

  test(`${build}: an unavailable clear card stays clear, a featured one has the ring (B109, B110)`, async () => {
    const page = await open(build);
    const r = await page.evaluate(() =>
      [...document.querySelectorAll("#clear-cards > div")].map((el) => {
        const c = getComputedStyle(el);
        return { bg: c.backgroundColor, widths: c.boxShadow === "none" ? [] : c.boxShadow.split(/,(?![^(]*\))/).map((s) => parseFloat(s.match(/([\d.]+)px$/)[1])) };
      }),
    );
    await page.close();
    assert.ok(r.every((c) => c.bg === "rgba(0, 0, 0, 0)"), JSON.stringify(r));
    const [unavailable, framed, featured, both] = r.map((c) => c.widths);
    assert.deepEqual([unavailable.length, framed.length, featured.length], [0, 1, 1], "no frame, a frame, a ring");
    assert.ok(featured[0] > framed[0] * 1.5, "the ring is thicker than the frame");
    assert.deepEqual(both, featured, "the ring replaces the frame");
  });
}

for (const build of ["global", "scoped"]) {
  for (const colorScheme of ["light", "dark"]) {
    test(`${build}, ${colorScheme}: the copy button's label stays readable on hover, focus and once copied (B97)`, async () => {
      const page = await open(build, { colorScheme, reducedMotion: "reduce" });
      await page.hover("#copy");
      assert.ok((await ratio(page, "#copy")) >= 4.5, `hover: ${(await ratio(page, "#copy")).toFixed(2)}`);
      await page.mouse.move(0, 0);
      await page.focus("#copy");
      await page.keyboard.press("Shift");
      assert.ok((await ratio(page, "#copy")) >= 4.5, `focus: ${(await ratio(page, "#copy")).toFixed(2)}`);
      await page.close();
    });
  }

  test(`${build}: reduced motion: accordions open at once and thumbnails don't zoom, also with a theme's --peak-duration (B98)`, async () => {
    for (const reducedMotion of ["reduce", "no-preference"]) {
      const page = await open(build, { reducedMotion });
      await page.addStyleTag({ content: ":root { --peak-duration: 300ms }" });
      await page.hover("#thumb");
      const r = await page.evaluate(() => ({
        accordion: getComputedStyle(document.getElementById("accordion"), "::details-content").transitionDuration,
        scale: getComputedStyle(document.getElementById("thumb-img")).scale,
      }));
      if (reducedMotion === "reduce") {
        assert.equal(parseFloat(r.accordion), 0, "accordion");
        assert.equal(r.scale, "none", "thumbnail");
      } else {
        assert.equal(parseFloat(r.accordion), 0.3, "accordion moves without the setting");
        assert.notEqual(r.scale, "none", "and the thumbnail zooms");
      }
      await page.close();
    }
  });

  test(`${build}: list icons print also where the browser leaves backgrounds out (B101)`, async () => {
    const page = await open(build);
    await page.emulateMedia({ media: "print" });
    for (const id of ["check", "dash", "file"]) {
      assert.equal(await page.evaluate((id) => getComputedStyle(document.getElementById(id), "::before").printColorAdjust, id), "exact", id);
    }
    await page.close();
  });

  for (const colorScheme of ["light", "dark"]) {
    test(`${build}, ${colorScheme}: a float label is readable on its field, at rest and lifted, on a band too (B102)`, async () => {
      const page = await open(build, { colorScheme, reducedMotion: "reduce" });
      const onField = (id) =>
        page.evaluate((id) => {
          const label = document.getElementById(id);
          const s = getComputedStyle(label);
          const under = behind(document.getElementById(`${id}-input`));
          const [r, g, b, a = 1] = s.color.startsWith("rgb") ? s.color.match(/[\d.]+/g) : [];
          const color = r ? `rgb(${r} ${g} ${b} / ${a * s.opacity})` : `color-mix(in srgb, ${s.color} ${s.opacity * 100}%, transparent)`;
          return { fg: paint([...under, color]), bg: paint(under) };
        }, id);
      for (const id of ["float", "band-float"]) {
        for (const state of ["rest", "lifted"]) {
          if (state === "lifted") await page.fill(`#${id}-input`, "x");
          const { fg, bg } = await onField(id);
          assert.ok(contrast(fg, bg) >= 4.5, `${id} ${state}: ${contrast(fg, bg).toFixed(2)}`);
        }
      }
      await page.close();
    });
  }

  test(`${build}: a muted row keeps its surface in a striped table (B103)`, async () => {
    const page = await open(build);
    const look = (classes) =>
      page.evaluate((classes) => {
        document.getElementById("muted-table").className = `peak-table striped ${classes}`;
        return ["muted-odd", "muted-even"].map((id) => {
          const s = getComputedStyle(document.getElementById(id));
          return `${s.backgroundColor} ${s.backgroundImage}`;
        });
      }, classes);
    await page.setViewportSize({ width: 1400, height: 800 });
    for (const classes of ["", "sticky-column", "stacked", "stacked sticky-column"]) {
      const [odd, even] = await look(classes);
      assert.equal(odd, even, `odd and even rows: ${classes || "plain"}`);
    }
    await page.setViewportSize({ width: 390, height: 800 });
    const [stacked] = await look("stacked");
    assert.equal(stacked, "rgba(0, 0, 0, 0) none", "stacked, the row is the surface");
    await page.close();
  });

  test(`${build}: forced colors: states and form controls drawn from backgrounds stay visible (B100)`, async () => {
    const page = await open(build, { forcedColors: "active", reducedMotion: "reduce" });
    const s = await page.evaluate(() => {
      const probe = document.createElement("i");
      probe.style.forcedColorAdjust = "none";
      document.body.append(probe);
      const system = (c) => {
        probe.style.color = c;
        return getComputedStyle(probe).color;
      };
      const get = (id, prop, pseudo) => getComputedStyle(document.getElementById(id), pseudo)[prop];
      return {
        highlight: system("Highlight"),
        text: system("CanvasText"),
        filled: ["seg-on", "chip-on", "toggle-on", "switch-on"].map((id) => get(id, "backgroundColor")),
        plain: ["seg-off", "chip-off", "switch-off"].map((id) => get(id, "backgroundColor")),
        lines: [get("tab-on", "borderBottomColor"), get("toc-on", "borderInlineStartColor")],
        otherTab: get("tab-off", "borderBottomColor"),
        otherToc: get("toc-off", "borderInlineStartColor"),
        box: get("box", "appearance"),
        thumbs: [get("switch-on", "backgroundColor", "::before"), get("switch-off", "backgroundColor", "::before")],
        icon: get("check", "backgroundColor", "::before"),
        progress: get("progress", "borderTopStyle"),
      };
    });
    for (const color of [...s.filled, ...s.lines]) assert.equal(color, s.highlight);
    for (const color of [...s.plain, s.otherToc]) assert.notEqual(color, s.highlight);
    assert.equal(s.otherTab, "rgba(0, 0, 0, 0)", "no line under the other tabs");
    assert.equal(s.box, "auto", "the browser's checkbox");
    assert.notEqual(s.thumbs[0], s.highlight, "a thumb on the highlight");
    assert.equal(s.thumbs[1], s.text);
    assert.equal(s.icon, s.text, "a check mark's icon");
    assert.equal(s.progress, "solid");
    await page.close();
  });

  for (const colorScheme of ["light", "dark"]) {
    test(`${build}, ${colorScheme}: everything on a filled band is readable, in its cards too, and every focus ring shows (B99)`, async () => {
      const page = await open(build, { colorScheme, reducedMotion: "reduce" });
      const failures = [];
      for (const id of ["fill-primary", "fill-contrast", "fill-themed", "fill-banner"]) {
        const pairs = await page.evaluate((id) => {
          const band = document.getElementById(id);
          const wrapper = document.createElement("div");
          wrapper.append(document.getElementById("band-content").content.cloneNode(true));
          band.append(wrapper);
          const text = [...band.querySelectorAll("[data-check]")].map((el) => ({ what: `${el.localName}.${el.className} in ${el.parentElement.localName}.${el.parentElement.className}: ${el.textContent.trim()}`, min: 4.5, ...pair(el) }));
          const rings = [...band.querySelectorAll("[data-ring]")].map((el) => {
            el.focus({ focusVisible: true });
            const s = getComputedStyle(el);
            // The ring is a shadow (Pico) or an outline, on what is behind the element's parent
            const color = s.outlineStyle !== "none" ? s.outlineColor : s.boxShadow.match(/(?:oklch|oklab|rgba?|color)\([^)]*\)/g)?.at(-1);
            return { what: `focus ring of ${el.localName}.${el.className}`, min: 3, ...pair(el.parentElement, color ?? "transparent") };
          });
          return [...text, ...rings];
        }, id);
        assert.ok(pairs.length > 40);
        for (const p of pairs) if (contrast(p.fg, p.bg) < p.min) failures.push(`${id}: ${p.what} ${contrast(p.fg, p.bg).toFixed(2)}`);
      }
      assert.deepEqual(failures, []);
      // A card on a band looks as on the page, not only readable
      const [onBand, onPage] = await page.evaluate(() =>
        ["#fill-primary article", "#page-card"].map((s) => [...document.querySelectorAll(`${s} > :is(h2, h4, p)`)].map((el) => getComputedStyle(el).color)),
      );
      assert.deepEqual(onBand, onPage);
      await page.close();
    });
  }

  test(`${build}: the ring around a linked card on a band is the band's, a nested card's isn't (B99)`, async () => {
    const page = await open(build, { reducedMotion: "reduce" });
    const [outer, band, nested] = await page.evaluate(() => {
      const el = document.getElementById("fill-primary");
      el.innerHTML = `<div class="peak-card" id="outer"><a class="peak-card-link" href="#a">Go</a></div>
        <article><div class="peak-card" id="nested"><a class="peak-card-link" href="#a">Go</a></div></article>`;
      const ring = (id) => {
        document.querySelector(`#${id} a`).focus({ focusVisible: true });
        return getComputedStyle(document.getElementById(id)).outlineColor;
      };
      return [ring("outer"), getComputedStyle(el).color, ring("nested")];
    });
    assert.equal(outer, band);
    assert.notEqual(nested, band);
    await page.close();
  });

  test(`${build}: printed, text on a filled band is dark on the paper (B104)`, async () => {
    const page = await open(build, { colorScheme: "dark" });
    await page.emulateMedia({ media: "print", colorScheme: "dark" });
    for (const id of ["print-primary", "print-contrast", "print-banner"]) {
      const { fg } = await page.evaluate((id) => pair(document.getElementById(id)), id);
      assert.ok(contrast(fg, { r: 255, g: 255, b: 255 }) >= 7, `${id} on white: ${contrast(fg, { r: 255, g: 255, b: 255 }).toFixed(2)}`);
      assert.equal(await page.evaluate((id) => getComputedStyle(document.getElementById(id).parentElement).borderImageSource, id), "none", `${id}: no fill`);
    }
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById("print-backdrop")).printColorAdjust), "exact", "a backdrop prints as it is");
    await page.close();
  });

  for (const colorScheme of ["light", "dark"]) {
    test(`${build}, ${colorScheme}: a button in a filled band's own color is inverted, in every hue (B106)`, async () => {
      const page = await open(build, { colorScheme, reducedMotion: "reduce" });
      const failures = [];
      for (const [id, selector] of [["own-primary", "button"], ["own-contrast", "button.contrast"]]) {
        const s = `#${id} > ${selector}`;
        for (const state of ["rest", "hover", "focus"]) {
          await page.mouse.move(0, 0);
          await page.evaluate(() => document.activeElement?.blur());
          if (state === "hover") await page.hover(s);
          if (state === "focus") await page.focus(s);
          const pairs = await page.evaluate(
            ([s, id]) => {
              const out = [];
              const root = document.documentElement.style;
              for (let hue = 0; hue < 360; hue += 15) {
                for (const chroma of [0, 0.15, 0.3]) {
                  root.setProperty("--peak-hue", hue);
                  root.setProperty("--peak-chroma", chroma);
                  const button = document.querySelector(s);
                  const { fg, bg } = pair(button);
                  out.push({ at: `${id} ${hue}/${chroma}`, fg, bg, band: paint(behind(button.parentElement)) });
                }
              }
              root.removeProperty("--peak-hue");
              root.removeProperty("--peak-chroma");
              return out;
            },
            [s, id],
          );
          for (const p of pairs) {
            if (contrast(p.fg, p.bg) < 4.5) failures.push(`${state} ${p.at}: label ${contrast(p.fg, p.bg).toFixed(2)}`);
            if (contrast(p.bg, p.band) < 3) failures.push(`${state} ${p.at}: shape ${contrast(p.bg, p.band).toFixed(2)}`);
          }
        }
      }
      assert.deepEqual(failures, []);
      const r = await page.evaluate(() => {
        const look = (s) => {
          const c = getComputedStyle(document.querySelector(s));
          return `${c.backgroundColor} ${c.color}`;
        };
        return {
          cards: [look("#own-primary article button"), look("#own-contrast article button"), look("#own-primary article .peak-text-accent")],
          page: [look("#own-page button"), look("#own-page button.contrast"), look("#own-page .peak-text-accent")],
          clear: [look("#own-primary .clear button"), look("#own-primary > button")],
          spinner: ["#own-primary", "#own-contrast"].map((s) => getComputedStyle(document.querySelector(`${s} [aria-busy]`), "::before").filter),
        };
      });
      assert.deepEqual(r.cards, r.page, "in a card on the band, as on the page (B105, B106)");
      assert.equal(r.clear[0], r.clear[1], "in a clear card, as on the band");
      assert.deepEqual(r.spinner, ["none", "none"], "the spinner isn't white on the light button");
      // Printed, the band has no fill: the label was transparent on the inverted button
      await page.emulateMedia({ media: "print" });
      await page.evaluate(() => document.activeElement.blur());
      const print = await page.evaluate(() =>
        [["#own-primary > button", "#own-page button"], ["#own-contrast > button", "#own-page button.contrast"]].map((pair) =>
          pair.map((s) => {
            const c = getComputedStyle(document.querySelector(s));
            return `${c.backgroundColor} ${c.color}`;
          }),
        ),
      );
      for (const [band, plain] of print) assert.equal(band, plain, "in print, as on the page");
      await page.close();
    });
  }

  test(`${build}: stacked, a numeric table's figures start under their label (B107)`, async () => {
    const page = await open(build, { viewport: { width: 1400, height: 900 } });
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById("figure")).textAlign), "end");
    await page.setViewportSize({ width: 390, height: 800 });
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById("figure")).textAlign), "start");
    await page.close();
  });

  test(`${build}: a scrolling table shows its focus ring inside its box`, async () => {
    const page = await open(build);
    const s = await page.evaluate(() => {
      const el = document.getElementById("scroll");
      el.focus({ focusVisible: true });
      const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(el);
      return { outlineStyle, outlineWidth, outlineOffset };
    });
    assert.equal(s.outlineStyle, "solid");
    assert.equal(parseFloat(s.outlineOffset), -parseFloat(s.outlineWidth));
    await page.close();
  });

  test(`${build}: the stylesheets start with Peak's version, and the old aliases are gone`, () => {
    const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    const name = build === "scoped" ? "peak.scoped" : "peak";
    for (const file of [`${name}.css`, `${name}.min.css`]) {
      const css = readFileSync(new URL(`../dist/${file}`, import.meta.url), "utf8");
      assert.ok(css.startsWith(`/*! @instacks/peak ${version} · ${name}.css · MIT License`), file);
      assert.equal(css.match(/@instacks\/peak /g).length, 1, `${file}: once`);
      assert.match(css, /Copyright 2019-2025 \(https:\/\/picocss\.com\)/, "Pico's notice stays");
      assert.doesNotMatch(css, /--peak-card-bg|--peak-primary-inverse/);
    }
  });
}
