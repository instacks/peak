// Dividers, hover lift and smooth scrolling (Peak 1.9, docs/PLAN.md §7.3 step 5.3). Both builds.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, openFixture } from "./helpers.mjs";

let browser;
before(async () => {
  browser = await launch();
});
after(() => browser?.close());

const rect = (page, id) => page.evaluate((id) => document.getElementById(id).getBoundingClientRect().toJSON(), id);
const style = (page, id, prop, pseudo) =>
  page.evaluate(([id, prop, pseudo]) => getComputedStyle(document.getElementById(id), pseudo)[prop], [id, prop, pseudo ?? null]);

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: dividers: length and alignment, the knobs and modifiers, text, vertical`, async () => {
    const page = await openFixture(browser, "extras.html", file);
    const full = await rect(page, "hr-full");
    const main = await page.evaluate(() => {
      const m = document.getElementById("main");
      const s = getComputedStyle(m);
      const r = m.getBoundingClientRect();
      return { left: r.left + parseFloat(s.paddingLeft), right: r.right - parseFloat(s.paddingRight) };
    });
    assert.ok(Math.abs(full.width - (main.right - main.left)) < 1, "full width");
    assert.equal(await style(page, "hr-full", "borderTopWidth"), "1px");
    assert.equal(await style(page, "hr-full", "borderTopColor"), await style(page, "hr-plain", "borderTopColor"), "the plain hr's color");

    const short = await rect(page, "hr-short");
    assert.ok(short.width > 40 && short.width < 100, `short: ${short.width}`);
    assert.ok(Math.abs(short.left + short.width / 2 - (main.left + main.right) / 2) < 1, "short is centered");
    assert.ok(Math.abs((await rect(page, "hr-short-start")).left - main.left) < 1, ".start");
    assert.ok(Math.abs((await rect(page, "hr-short-end")).right - main.right) < 1, ".end");

    assert.equal(await style(page, "hr-styled", "borderTopStyle"), "dashed");
    assert.equal(await style(page, "hr-styled", "borderTopWidth"), "3px");
    assert.notEqual(await style(page, "hr-styled", "borderTopColor"), await style(page, "hr-full", "borderTopColor"), "primary");
    assert.equal(await style(page, "hr-accent", "borderTopColor"), "rgb(1, 2, 3)", "an inline knob beats the modifier");
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    assert.ok(Math.abs((await rect(page, "hr-accent")).width - 10 * rem) < 1, "--peak-divider-size");

    // With text: lines on both sides of the text, one side with .start/.end
    const lines = (id) =>
      page.evaluate((id) => {
        const el = document.getElementById(id);
        return ["::before", "::after"].map((p) => {
          const s = getComputedStyle(el, p);
          return s.display === "none" ? 0 : parseFloat(s.width);
        });
      }, id);
    const [b, a] = await lines("text-center");
    assert.ok(b > 100 && Math.abs(a - b) < 1, `two equal lines: ${b} ${a}`);
    const [sb, sa] = await lines("text-start");
    assert.ok(sb === 0 && sa > 100, "text at the start");
    const [eb, ea] = await lines("text-end");
    assert.ok(eb > 100 && ea === 0, "text at the end");
    assert.equal(await style(page, "text-end", "borderTopStyle", "::before"), "dotted");
    const textRect = await rect(page, "text-center");
    assert.ok(textRect.height < 40, "one line high");

    const v = await rect(page, "hr-vertical");
    const row = await rect(page, "row");
    assert.ok(v.width <= 1.5 && v.height > 40 && Math.abs(v.height - row.height) < 1, `vertical: ${JSON.stringify(v)}`);
    assert.equal(await style(page, "hr-vertical", "borderLeftWidth"), "1px");
    await page.close();
  });

  test(`${file}: .peak-lift rises with the large shadow on hover and focus, not with reduced motion`, async () => {
    for (const reducedMotion of ["no-preference", "reduce"]) {
      const page = await openFixture(browser, "extras.html", file, { reducedMotion });
      await page.evaluate(() => document.documentElement.style.setProperty("--pico-transition", "0s"));
      await page.mouse.move(0, 0);
      const before = await style(page, "lift", "boxShadow");
      assert.equal(await style(page, "lift", "transform"), "none");
      await page.hover("#lift h3");
      const moved = await style(page, "lift", "transform");
      const lg = await page.evaluate(() => {
        const p = document.createElement("div");
        p.style.boxShadow = "var(--peak-shadow-lg)";
        document.getElementById("main").append(p);
        return getComputedStyle(p).boxShadow;
      });
      assert.equal(await style(page, "lift", "boxShadow"), lg, "large shadow");
      assert.notEqual(lg, before);
      if (reducedMotion === "reduce") assert.equal(moved, "none", "doesn't move");
      else assert.match(moved, /matrix\(1, 0, 0, 1, 0, -\d/, "rises");
      await page.hover("#still");
      assert.equal(await style(page, "still", "transform"), "none", "only with the class");
      await page.mouse.move(0, 0);
      await page.keyboard.press("Shift");
      await page.focus("#lift-link");
      assert.equal(await style(page, "lift", "boxShadow"), lg, "keyboard focus inside lifts it too");
      await page.close();
    }
  });

  test(`${file}: smooth scrolling only with .peak-smooth-scroll on <html>, never with reduced motion`, async () => {
    const cases = [
      [false, "no-preference", "auto"],
      [true, "no-preference", "smooth"],
      [true, "reduce", "auto"],
    ];
    for (const [on, reducedMotion, expected] of cases) {
      const page = await openFixture(browser, "extras.html", file, { reducedMotion });
      await page.evaluate((on) => document.documentElement.classList.toggle("peak-smooth-scroll", on), on);
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), expected, `${on} ${reducedMotion}`);
      if (expected === "smooth") {
        await page.click("#to-end");
        const early = await page.evaluate(() => scrollY);
        const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
        await page.waitForFunction((end) => scrollY >= end - 1, end);
        assert.ok(early < end / 2, `scrolled over time (${early} of ${end} at once)`);
      }
      await page.close();
    }
  });
}

test("peak.scoped.css: smooth scrolling also when only a part of the page is .peak", async () => {
  const page = await openFixture(browser, "extras.html", "peak.scoped.css");
  await page.evaluate(() => {
    document.documentElement.classList.remove("peak");
    document.documentElement.classList.add("peak-smooth-scroll");
    document.getElementById("main").classList.add("peak");
  });
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), "smooth");
  await page.close();
});
