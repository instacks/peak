// Shown in one color scheme only, and print-only or screen-only (Peak 1.9, docs/PLAN.md §7.3
// step 5.2): every .peak-only-light/-dark must be shown exactly when the scheme it is really drawn
// in (a light-dark() probe next to it) matches, for every way of setting the scheme. Both builds.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, openFixture } from "./helpers.mjs";

let browser;
before(async () => {
  browser = await launch();
});
after(() => browser?.close());

// For each context: its real scheme and whether each of the pair is shown
const contexts = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll(".context")].map((c) => {
      const own = (sel) => [...c.children].find((e) => e.matches(sel));
      return {
        id: c.id,
        dark: getComputedStyle(own(".probe")).color === "rgb(0, 0, 255)",
        light: getComputedStyle(own(".peak-only-light")).display !== "none",
        darkShown: getComputedStyle(own(".peak-only-dark")).display !== "none",
      };
    }),
  );

const check = async (page, label) => {
  for (const c of await contexts(page)) {
    assert.equal(c.light, !c.dark, `${label}, #${c.id} (${c.dark ? "dark" : "light"}): .peak-only-light`);
    assert.equal(c.darkShown, c.dark, `${label}, #${c.id} (${c.dark ? "dark" : "light"}): .peak-only-dark`);
  }
};

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: .peak-only-light/-dark follow the system, data-theme (nested) and the scheme select`, async () => {
    for (const colorScheme of ["light", "dark"]) {
      for (const theme of [null, "light", "dark"]) {
        const page = await openFixture(browser, "visibility.html", file, { colorScheme });
        if (theme) await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
        await check(page, `system ${colorScheme}, page ${theme ?? "auto"}`);
        // The select without peak-scheme.js (with it, data-theme follows the select too)
        if (!theme) {
          for (const value of ["light", "dark"]) {
            await page.selectOption("#scheme", value);
            await check(page, `system ${colorScheme}, select ${value}`);
          }
        }
        await page.close();
      }
    }
  });

  test(`${file}: printing is light, and the print classes`, async () => {
    for (const colorScheme of ["light", "dark"]) {
      const page = await openFixture(browser, "visibility.html", file, { colorScheme, media: "print" });
      for (const c of await contexts(page)) {
        assert.equal(c.dark, false, `#${c.id} prints light`);
        assert.ok(c.light && !c.darkShown, `#${c.id}: only the light version is printed`);
      }
      const shown = (id) => page.evaluate((id) => getComputedStyle(document.getElementById(id)).display !== "none", id);
      assert.equal(await shown("hide-print"), false);
      assert.equal(await shown("hide-screen"), true);
      await page.emulateMedia({ media: "screen" });
      assert.equal(await shown("hide-print"), true);
      assert.equal(await shown("hide-screen"), false);
      await page.close();
    }
  });
}

test("peak.scoped.css: a stack scope follows data-theme on <html> outside it", async () => {
  for (const colorScheme of ["light", "dark"]) {
    for (const theme of ["light", "dark"]) {
      const page = await openFixture(browser, "visibility.html", "peak.scoped.css", { colorScheme });
      await page.evaluate((t) => {
        const html = document.documentElement;
        html.classList.remove("peak");
        html.setAttribute("data-theme", t);
        // Every context a stack (a scope root); peak-scheme.js sets data-theme on the ones that
        // follow the page
        for (const c of document.querySelectorAll(".context")) {
          c.classList.add("peak");
          if (!c.closest("[data-theme]:not(html)")) c.setAttribute("data-theme", t);
        }
      }, theme);
      await check(page, `system ${colorScheme}, <html> ${theme}, stacks scoped`);
      await page.close();
    }
  }
});

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: .peak-visually-hidden leaves no box on any element (button, card, band), and shows a focused link`, async () => {
    const page = await openFixture(browser, "visibility.html", file);
    for (const id of ["vh-button", "vh-card", "vh-band", "vh-link"]) {
      const r = await page.evaluate((id) => document.getElementById(id).getBoundingClientRect().toJSON(), id);
      assert.ok(r.width <= 1 && r.height <= 1, `${id}: ${r.width}×${r.height}`);
    }
    assert.equal(await page.evaluate(() => document.getElementById("hidden-boxes").getBoundingClientRect().height), 0, "nothing in the flow");
    await page.focus("#vh-link");
    const r = await page.evaluate(() => document.getElementById("vh-link").getBoundingClientRect().toJSON());
    assert.ok(r.width > 10 && r.height > 10, "focused: shown");
    await page.close();
  });
}
