// What the documentation-site example found (docs/PLAN.md B58–B62, §7.3): sections that open in
// the sidebar navigation, key combinations, a search field with a prefix, code in a table cell,
// a wrapping meta line, space after a table of contents, colors for highlighted code. Both builds.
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
// A color as the page paints it, for comparing a token's color with a custom property's
const paint = (page, id, prop, variable) =>
  page.evaluate(
    ([id, prop, variable]) => {
      const c = document.createElement("canvas").getContext("2d");
      const el = document.getElementById(id);
      let value = getComputedStyle(el)[prop];
      if (variable) {
        const probe = document.createElement("i");
        el.append(probe);
        probe.style.color = `var(${variable})`;
        value = getComputedStyle(probe).color;
        probe.remove();
      }
      c.fillStyle = value;
      c.fillRect(0, 0, 1, 1);
      return [...c.getImageData(0, 0, 1, 1).data].join();
    },
    [id, prop, variable],
  );

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: sidebar sections: the summary lines up with the links and keeps the edge; a section's links are indented`, async () => {
    const page = await openFixture(browser, "docsite.html", file);
    const [link, summary, inner] = [await rect(page, "nav-link"), await rect(page, "summary-open"), await rect(page, "section-link")];
    assert.ok(Math.abs(link.left - summary.left) < 0.5, "same start as a link");
    assert.equal(await style(page, "summary-open", "borderLeftStyle"), "solid", "the line along the edge");
    assert.equal(await style(page, "summary-open", "paddingLeft"), await style(page, "nav-link", "paddingLeft"));
    assert.ok(parseFloat(await style(page, "section-link", "paddingLeft")) > parseFloat(await style(page, "nav-link", "paddingLeft")) + 4, "indented");
    assert.ok(Math.abs(inner.left - link.left) < 0.5, "the edge lines up");
    assert.equal(await style(page, "section-open", "marginBottom"), "0px", "no gap between sections");
    assert.equal(await style(page, "summary-open", "marginBottom"), "0px", "an open summary sits on its links");
    assert.ok(summary.bottom <= inner.top + 0.5);
    assert.equal(await page.evaluate(() => document.getElementById("hidden-link").checkVisibility()), false, "a closed section hides its links");
    assert.equal(await style(page, "current-link", "fontWeight"), "600", "the current page is marked inside a section");
    // Collapsed: titles hidden like group labels, an open section's links stay
    await page.evaluate(() => document.getElementById("sidebar").setAttribute("data-peak-collapsed", ""));
    assert.ok((await rect(page, "summary-open")).width <= 1, "title hidden");
    assert.ok(await page.evaluate(() => document.getElementById("section-link").checkVisibility()), "the links stay");
    await page.close();
  });

  test(`${file}: a key combination is the keys, not a box around them (B58)`, async () => {
    const page = await openFixture(browser, "docsite.html", file);
    assert.equal(await style(page, "combo", "backgroundColor"), "rgba(0, 0, 0, 0)", "no box around the combination");
    assert.equal(await style(page, "combo", "paddingLeft"), "0px");
    assert.equal(await style(page, "key-ctrl", "backgroundColor"), await style(page, "single", "backgroundColor"), "a key looks like a single key");
    assert.equal(await style(page, "key-k", "fontSize"), await style(page, "single", "fontSize"), "same size as a single key");
    await page.close();
  });

  test(`${file}: a search field with a prefix has no second magnifier under its text (B59)`, async () => {
    const page = await openFixture(browser, "docsite.html", file);
    assert.equal(await style(page, "search", "backgroundImage"), "none");
    await page.close();
  });

  test(`${file}: code in a .peak-table cell keeps its words whole; the wrapper scrolls (B60)`, async () => {
    const page = await openFixture(browser, "docsite.html", file);
    const [name, type, cell] = await page.evaluate(() => {
      const c = document.getElementById("cell-code");
      const t = c.closest("td").nextElementSibling.querySelector("code");
      return [c.getBoundingClientRect().toJSON(), t.getBoundingClientRect().toJSON(), c.closest("td").getBoundingClientRect().toJSON()];
    });
    assert.ok(Math.abs(name.height - type.height) < 0.5, `one line, as "boolean": ${name.height} vs ${type.height}`);
    assert.ok(name.width <= cell.width, "the cell is as wide as the word");
    await page.close();
  });

  test(`${file}: a meta line that wraps starts its next line without a dot (B61)`, async () => {
    const page = await openFixture(browser, "docsite.html", file);
    const [meta, second, third] = [await rect(page, "meta"), await rect(page, "meta-2"), await rect(page, "meta-3")];
    assert.ok(Math.abs(second.left - meta.left) < 0.5, "the second item starts a line");
    assert.equal(await style(page, "meta-2", "position", "::before"), "absolute");
    assert.ok(Math.abs(parseFloat(await style(page, "meta-2", "right", "::before")) - second.width) < 0.5, "its dot sits before it, outside the line");
    assert.equal(await style(page, "meta", "overflowX"), "clip", "and is clipped there");
    assert.ok(third.left > second.right, "a dot between items on one line has room");
    await page.close();
  });

  test(`${file}: a table of contents has space below it (B62)`, async () => {
    const page = await openFixture(browser, "docsite.html", file);
    const [link, next] = [await rect(page, "toc-last"), await rect(page, "after-toc")];
    assert.ok(next.top - link.bottom >= 8, `space: ${next.top - link.bottom}px`);
    await page.close();
  });

  test(`${file}: highlighted code takes Peak's colors (highlight.js and Prism)`, async () => {
    for (const scheme of ["light", "dark"]) {
      const page = await openFixture(browser, "docsite.html", file, { colorScheme: scheme });
      for (const [id, variable] of [
        ["hl-keyword", "--peak-primary"],
        ["pr-keyword", "--peak-primary"],
        ["hl-string", "--peak-success"],
        ["pr-string", "--peak-success"],
        ["hl-number", "--peak-accent"],
        ["hl-title", "--peak-info"],
        ["hl-attr", "--peak-danger"],
        ["hl-comment", "--peak-muted"],
        ["pr-comment", "--peak-muted"],
      ]) {
        assert.equal(await paint(page, id, "color"), await paint(page, "code", "color", variable), `${scheme}: ${id} in ${variable}`);
      }
      assert.equal(await style(page, "hl-comment", "fontStyle"), "italic");
      assert.equal(await paint(page, "hl-plain", "color"), await paint(page, "code", "color"), "unmarked code keeps the code color");
      await page.close();
    }
  });
}
