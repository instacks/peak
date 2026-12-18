// States, shadows and stacking (Peak 1.9, docs/PLAN.md §7.3 step 5.1): every interactive element
// shows a focus ring from the keyboard; aria-disabled looks like disabled; aria-pressed reads as
// pressed; the shadow scale and its strength input; z-index tokens. In both builds.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, openFixture } from "./helpers.mjs";

let browser;
before(async () => {
  browser = await launch();
});
after(() => browser?.close());

const style = (page, id, prop) => page.evaluate(([id, prop]) => getComputedStyle(document.getElementById(id))[prop], [id, prop]);
const alphas = (shadow) => [...shadow.matchAll(/oklch\([^)]*\/\s*([\d.]+)\)|rgba?\([^)]*,\s*([\d.]+)\)/g)].map((m) => Number(m[1] ?? m[2]));
// Computed as "<color> x y blur spread": the third length is the blur
const blur = (shadow) => parseFloat(shadow.replace(/(oklch|rgba?)\([^)]*\)/g, "").trim().split(/\s+/)[2]);

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: every interactive element shows a focus ring from the keyboard`, async () => {
    const page = await openFixture(browser, "states.html", file);
    const ids = await page.evaluate(() => [...document.querySelectorAll("#focusables [id^=f-]")].map((e) => e.id));
    const missing = [];
    for (const id of ids) {
      // The ring may be on the element, or on the chip or card around it
      const look = () =>
        page.evaluate((id) => {
          const el = document.getElementById(id);
          const box = el.closest(".peak-chip, .peak-card") ?? el;
          return [el, box].map((e) => {
            const s = getComputedStyle(e);
            return `${s.outlineStyle} ${s.outlineWidth} ${s.boxShadow} ${s.borderColor}`;
          }).join("|");
        }, id);
      await page.evaluate(() => document.activeElement?.blur());
      const before = await look();
      await page.keyboard.press("Shift");
      await page.focus(`#${id}`);
      assert.equal(await page.evaluate(() => document.activeElement.id), id, `${id} takes focus`);
      if ((await look()) === before) missing.push(id);
    }
    assert.deepEqual(missing, [], "no visible change on keyboard focus");
    await page.close();
  });

  test(`${file}: aria-disabled looks like disabled; a disabled link takes no clicks`, async () => {
    const page = await openFixture(browser, "states.html", file);
    assert.equal(await style(page, "s-enabled", "opacity"), "1");
    assert.equal(await style(page, "s-disabled", "opacity"), "0.5");
    for (const id of ["s-aria-disabled", "s-link-disabled", "s-link-disabled-outline", "s-chip-disabled"]) {
      assert.equal(await style(page, id, "opacity"), "0.5", id);
    }
    assert.equal(await style(page, "s-link-disabled", "pointerEvents"), "none");
    assert.equal(await style(page, "s-aria-disabled", "pointerEvents"), "auto", "a button keeps its events (and its tooltip)");
    assert.equal(await style(page, "s-aria-disabled", "cursor"), "not-allowed");
    await page.click("#s-link-disabled", { force: true });
    assert.equal(await page.evaluate(() => location.hash), "", "the click didn't follow the link");
    // Busy keeps Blades' spinner
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.getElementById("s-busy"), "::before").backgroundImage), "none");
    await page.close();
  });

  test(`${file}: aria-pressed="true" reads as pressed, without hover`, async () => {
    const page = await openFixture(browser, "states.html", file);
    await page.mouse.move(0, 0);
    const [off, on] = [await style(page, "s-unpressed", "backgroundColor"), await style(page, "s-pressed", "backgroundColor")];
    assert.notEqual(off, on, "an outline toggle is tinted");
    assert.match(await style(page, "s-pressed", "boxShadow"), /inset/, "pressed in");
    assert.doesNotMatch(await style(page, "s-unpressed", "boxShadow"), /inset/);
    const primary = await style(page, "s-pressed-primary", "backgroundColor");
    const plain = await style(page, "s-enabled", "backgroundColor");
    assert.notEqual(primary, plain, "a filled toggle takes the hover fill");
    // Keyboard focus keeps the ring next to the inset edge
    await page.keyboard.press("Shift");
    await page.focus("#s-pressed");
    const focused = await style(page, "s-pressed", "boxShadow");
    assert.ok(focused.includes("inset") && focused.split("px").length > 8, `ring and edge: ${focused}`);
    await page.close();
  });

  test(`${file}: shadow scale grows sm < md < lg; md is --peak-shadow; strength scales and 0 removes them`, async () => {
    const page = await openFixture(browser, "states.html", file);
    assert.equal(await style(page, "sh-none", "boxShadow"), "none");
    const [sm, md, lg] = await Promise.all(["sh-sm", "sh-md", "sh-lg"].map((id) => style(page, id, "boxShadow")));
    assert.ok(blur(sm) < blur(md) && blur(md) < blur(lg), `blur grows: ${sm} / ${md} / ${lg}`);
    const same = await page.evaluate(() => {
      const probe = document.createElement("div");
      probe.style.boxShadow = "var(--peak-shadow)";
      document.getElementById("main").append(probe);
      return getComputedStyle(probe).boxShadow;
    });
    assert.equal(same, md, "--peak-shadow is the md shadow");
    assert.equal(await style(page, "card-lg", "boxShadow"), lg, "the utility wins over the card's shadow");
    const base = alphas(md)[0];
    await page.evaluate(() => document.documentElement.style.setProperty("--peak-shadow-strength", "2"));
    assert.ok(Math.abs(alphas(await style(page, "sh-md", "boxShadow"))[0] - base * 2) < 0.01, "strength 2 doubles the alpha");
    await page.evaluate(() => document.documentElement.style.setProperty("--peak-shadow-strength", "0"));
    assert.equal(alphas(await style(page, "sh-lg", "boxShadow"))[0], 0, "strength 0: invisible");
    await page.close();
  });

  test(`${file}: stacking tokens order the layers, and Blades' layers follow them`, async () => {
    const page = await openFixture(browser, "states.html", file);
    const z = await page.evaluate(() => {
      const s = getComputedStyle(document.getElementById("main"));
      return Object.fromEntries(["raised", "sticky", "dropdown", "skip-link", "drawer", "dialog", "toast"].map((n) => [n, Number(s.getPropertyValue(`--peak-z-${n}`))]));
    });
    const order = Object.values(z);
    assert.deepEqual(order, [...order].sort((a, b) => a - b), JSON.stringify(z));
    await page.evaluate(() => {
      document.documentElement.style.setProperty("--peak-z-dropdown", "42");
      document.documentElement.style.setProperty("--peak-z-dialog", "43");
    });
    const ul = await page.evaluate(() => getComputedStyle(document.querySelector("details.dropdown > summary + ul")).zIndex);
    assert.equal(ul, "42");
    const dialog = await page.evaluate(() => {
      const d = document.createElement("dialog");
      document.getElementById("main").append(d);
      return getComputedStyle(d).zIndex;
    });
    assert.equal(dialog, "43");
    await page.close();
  });
}
