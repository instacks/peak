// What the review for 1.12.0 found (docs/PLAN.md B97 and following). Both builds.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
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
  await page.goto(site.url(`/test/fixtures/review112.html?build=${build}`));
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
}
