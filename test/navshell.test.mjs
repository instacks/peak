// Menu kinds, the mega menu, the app shell and the collapsible sidebar (Peak 1.9, docs/PLAN.md §7.3
// step 5.10). Both builds. The --peak-collapse command itself: test/commands.test.mjs.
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
const near = (a, b, msg, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const W = 390;
const H = 800;

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: data-peak-menu folds the links below each of its widths, 1280 included (2.2.0)`, async () => {
    const page = await openFixture(browser, "navshell.html", file, { width: 1280, height: H, reducedMotion: "reduce" });
    for (const at of [576, 768, 1024, 1280]) {
      await page.evaluate((at) => document.getElementById("nav").setAttribute("data-peak-menu", at), at);
      for (const width of [at - 1, at]) {
        await page.setViewportSize({ width, height: H });
        assert.equal((await style(page, "toggle", "display")) !== "none", width < at, `${at}: the button at ${width}px`);
        assert.equal(await page.evaluate(() => document.getElementById("first-link").getClientRects().length > 0), width >= at, `${at}: the links at ${width}px`);
      }
    }
    await page.close();
  });

  // B164: Pico's space below a form and its fields made the header about 20px taller
  test(`${file}: a search form in the bar sits on the links' line`, async () => {
    const page = await openFixture(browser, "navshell.html", file, { width: 1280, height: H });
    const at = (field) =>
      page.evaluate((field) => {
        document.getElementById("search")?.remove();
        const li = Object.assign(document.createElement("li"), { id: "search", className: "peak-site-search" });
        li.innerHTML = `<form role="search">${field}</form>`;
        const link = document.getElementById("first-link");
        link.closest("ul").append(li);
        const middle = (r) => (r.top + r.bottom) / 2;
        return middle(li.querySelector("input").getBoundingClientRect()) - middle(link.getBoundingClientRect());
      }, field);
    const input = '<input type="search" aria-label="Search">';
    near(await at(input), 0, "an input");
    near(await at(`<div class="peak-input">${input}</div>`), 0, "an input in .peak-input");
    await page.close();
  });

  test(`${file}: menu kinds: the open mobile menu as a drawer, full screen or sheet, with its close button`, async () => {
    const page = await openFixture(browser, "navshell.html", file, { width: W, height: H, reducedMotion: "reduce" });
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    const expect = {
      drawer: (r) => (near(r.right, W, "at the end"), near(r.top, 0, "top"), near(r.height, H, "full height"), near(r.width, Math.min(24 * rem, W), "24rem")),
      "drawer-start": (r) => (near(r.left, 0, "at the start"), near(r.height, H, "full height"), near(r.width, Math.min(24 * rem, W), "24rem")),
      fullscreen: (r) => (near(r.left, 0, "left"), near(r.top, 0, "top"), near(r.width, W, "full width"), near(r.height, H, "full height")),
      "sheet-top": (r) => (near(r.top, 0, "top"), near(r.width, W, "full width"), assert.ok(r.height < H / 2, "as tall as its links")),
      "sheet-bottom": (r) => (near(r.bottom, H, "bottom"), near(r.width, W, "full width"), assert.ok(r.height < H / 2, "as tall as its links")),
    };
    for (const [kind, check] of Object.entries(expect)) {
      await page.evaluate((kind) => document.getElementById("nav").setAttribute("data-peak-menu-kind", kind), kind);
      await page.click("#toggle");
      check(await rect(page, "menu"));
      assert.equal(await style(page, "menu", "overflowY"), "auto", `${kind}: scrolls`);
      const close = await rect(page, "close");
      assert.ok(close.width >= 44 && close.height >= 44, `${kind}: a 2.75rem close button`);
      const first = await rect(page, "first-link");
      assert.ok(first.top >= close.bottom - 1, `${kind}: the links start below the close button`);
      if (kind !== "fullscreen") assert.notEqual(await style(page, "menu", "backgroundColor", "::backdrop"), "rgba(0, 0, 0, 0)", `${kind}: dims the page`);
      await page.click("#close");
      assert.equal(await page.evaluate(() => document.getElementById("menu").matches(":popover-open")), false, `${kind}: closed`);
    }
    // Without a kind: the dropdown under its button, no close button
    await page.evaluate(() => document.getElementById("nav").removeAttribute("data-peak-menu-kind"));
    await page.click("#toggle");
    assert.equal(await style(page, "close", "display"), "none");
    const toggle = await rect(page, "toggle");
    const menu = await rect(page, "menu");
    assert.ok(menu.top >= toggle.bottom - 1 && menu.width < W, "anchored under the button");
    await page.close();
  });

  test(`${file}: menu kinds: a drawer slides in from its edge; above the breakpoint the links are a row`, async () => {
    const page = await openFixture(browser, "navshell.html", file, { width: W, height: H });
    await page.evaluate(() => document.getElementById("nav").setAttribute("data-peak-menu-kind", "drawer"));
    await page.click("#toggle");
    const start = await page.evaluate(() => new DOMMatrix(getComputedStyle(document.getElementById("menu")).transform).m41 || parseFloat(getComputedStyle(document.getElementById("menu")).translate) || 0);
    assert.ok(start > 0, `starts off to the end: ${start}`);
    await page.waitForFunction(() => getComputedStyle(document.getElementById("menu")).translate === "none");
    await page.close();

    const wide = await openFixture(browser, "navshell.html", file, { width: 1280 });
    await wide.evaluate(() => document.getElementById("nav").setAttribute("data-peak-menu-kind", "drawer"));
    assert.equal(await style(wide, "toggle", "display"), "none");
    assert.equal(await style(wide, "close", "display"), "none", "no close button in the bar");
    const [a, b] = [await rect(wide, "first-link"), await rect(wide, "mega-toggle")];
    near(a.top + a.height / 2, b.top + b.height / 2, "one row", 3);
    await wide.close();
  });

  test(`${file}: mega menu: a full-width panel under the header, its link lists stacked`, async () => {
    const page = await openFixture(browser, "navshell.html", file, { width: 1280, height: H, reducedMotion: "reduce" });
    await page.click("#mega-toggle");
    const [panel, header] = [await rect(page, "mega"), await rect(page, "header")];
    near(panel.left, 0, "from the left edge");
    near(panel.width, 1280, "the viewport's width", 16);
    near(panel.top, header.bottom, "under the header", 2);
    const [a, b] = [await rect(page, "mega-a"), await rect(page, "mega-b")];
    assert.ok(b.top >= a.bottom - 1 && Math.abs(a.left - b.left) < 1, "one link per line");
    assert.equal(await style(page, "mega-list", "display"), "block");
    near(a.left, (await rect(page, "shell")).left, "its .container lines up with the page's", 1);
    await page.close();
  });

  // B52: in the open mobile menu an open details dropdown kept Pico's click-outside layer over the
  // whole screen, so the next tap on the close button or another link only closed the dropdown
  test(`${file}: an open dropdown in the mobile menu doesn't take the next tap on the menu's other links`, async () => {
    const page = await openFixture(browser, "navshell.html", file, { width: W, height: H, reducedMotion: "reduce" });
    await page.evaluate(() => {
      document.getElementById("nav").setAttribute("data-peak-menu-kind", "drawer");
      document.getElementById("mega-toggle").closest("li").insertAdjacentHTML("afterend", '<li><details class="dropdown" id="sub"><summary>More</summary><ul><li><a href="#x">One</a></li></ul></details></li>');
    });
    await page.click("#toggle");
    await page.click("#sub summary");
    const hit = await page.evaluate(() => {
      const r = document.getElementById("close").getBoundingClientRect();
      return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.id;
    });
    assert.equal(hit, "close", "the close button gets the tap");
    await page.click("#close");
    assert.equal(await page.evaluate(() => document.getElementById("menu").matches(":popover-open")), false, "one tap closes the menu");
    await page.close();

    // Above the breakpoint the same details is a dropdown, and a click outside still closes it
    const wide = await openFixture(browser, "navshell.html", file, { width: 1280, height: H, reducedMotion: "reduce" });
    await wide.evaluate(() => document.getElementById("mega-toggle").closest("li").insertAdjacentHTML("afterend", '<li><details class="dropdown" id="sub"><summary>More</summary><ul><li><a href="#x">One</a></li></ul></details></li>'));
    await wide.click("#sub summary");
    await wide.mouse.click(640, 600);
    assert.equal(await wide.evaluate(() => document.getElementById("sub").open), false, "desktop: a click outside closes it");
    await wide.close();
  });

  // B51: hovered or clicked, the sidebar toggle and the menu's close button turned white (Pico's
  // --pico-color on a button is the primary inverse) and a click left Pico's focus ring
  test(`${file}: the sidebar toggle and the menu's close button keep the text color when hovered or clicked`, async () => {
    const look = (page, id) =>
      page.evaluate((id) => {
        const b = document.getElementById(id);
        const p = document.createElement("p");
        document.body.append(p);
        const text = getComputedStyle(p).color;
        p.remove();
        const s = getComputedStyle(b);
        return { same: s.color === text, color: s.color, text, ring: s.boxShadow.includes("px") && !/^(none|rgba\(0, 0, 0, 0\) 0px 0px 0px 0px)$/.test(s.boxShadow) ? s.boxShadow : "" };
      }, id);
    const wide = await openFixture(browser, "navshell.html", file, { width: 1280, height: H, reducedMotion: "reduce" });
    await wide.hover("#side-toggle");
    assert.deepEqual(await look(wide, "side-toggle"), { ...(await look(wide, "side-toggle")), same: true, ring: "" }, "hovered");
    await wide.click("#side-toggle");
    await wide.mouse.move(900, 700);
    const clicked = await look(wide, "side-toggle");
    assert.equal(clicked.same, true, `clicked: ${clicked.color} vs ${clicked.text}`);
    assert.equal(clicked.ring, "", "no ring after a mouse click");
    await wide.close();

    const narrow = await openFixture(browser, "navshell.html", file, { width: W, height: H, reducedMotion: "reduce" });
    await narrow.evaluate(() => document.getElementById("nav").setAttribute("data-peak-menu-kind", "drawer"));
    await narrow.click("#toggle");
    await narrow.hover("#close");
    const hovered = await look(narrow, "close");
    assert.equal(hovered.same, true, `close hovered: ${hovered.color} vs ${hovered.text}`);
    await narrow.close();
  });

  // B50: an icon in a mega menu's or a popover menu's link kept no space before the text
  test(`${file}: an <i> icon in a mega menu or popover menu link keeps its space before the text`, async () => {
    const page = await openFixture(browser, "navshell.html", file, { width: 1280, height: H, reducedMotion: "reduce" });
    await page.evaluate(() => {
      document.getElementById("mega-list").insertAdjacentHTML("beforeend", '<li><a href="#x" id="mega-icon"><i>★</i> Favorites</a></li>');
      document.getElementById("mega-toggle").closest("li").insertAdjacentHTML("afterend", '<li><button type="button" class="peak-site-dropdown-toggle" popovertarget="sub" id="sub-toggle">More</button><ul id="sub" popover><li><a href="#x" id="sub-icon"><i>★</i> Favorites</a></li></ul></li>');
    });
    const gap = (id) =>
      page.evaluate((id) => {
        const a = document.getElementById(id);
        const range = document.createRange();
        range.setStart(a.lastChild, a.lastChild.textContent.indexOf("F"));
        range.setEnd(a.lastChild, a.lastChild.textContent.length);
        return range.getBoundingClientRect().left - a.firstElementChild.getBoundingClientRect().right;
      }, id);
    await page.click("#mega-toggle");
    assert.ok((await gap("mega-icon")) >= 3, `mega menu: ${await gap("mega-icon")}px`);
    await page.keyboard.press("Escape");
    await page.click("#sub-toggle");
    assert.ok((await gap("sub-icon")) >= 3, `popover menu: ${await gap("sub-icon")}px`);
    await page.close();
  });

  test(`${file}: collapsible sidebar: data-peak-collapsed narrows it to icons, the text kept for screen readers`, async () => {
    const page = await openFixture(browser, "navshell.html", file, { width: 1280, height: H });
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    near((await rect(page, "side")).width, 16 * rem, "16rem", 4);
    const gap = await page.evaluate(() => {
      const a = document.getElementById("side-icon");
      const range = document.createRange();
      range.setStart(a.lastChild, a.lastChild.textContent.indexOf("D"));
      range.setEnd(a.lastChild, a.lastChild.textContent.length);
      return range.getBoundingClientRect().left - a.firstElementChild.getBoundingClientRect().right;
    });
    assert.ok(gap >= 4, `a gap between icon and text: ${gap}`);
    const open = await rect(page, "side-toggle");
    await page.evaluate(() => document.getElementById("side").setAttribute("data-peak-collapsed", ""));
    const side = await rect(page, "side");
    near(side.width, 4 * rem, "4rem", 4);
    assert.equal(await style(page, "side-icon", "fontSize"), "0px");
    const icon = await page.evaluate(() => document.querySelector("#side-icon > i").getBoundingClientRect().toJSON());
    assert.ok(icon.width > 10 && icon.left >= side.left && icon.right <= side.right, "the icon shows, inside the sidebar");
    const toggle = await rect(page, "side-toggle");
    assert.equal(toggle.left, open.left, "the toggle stays where it was clicked (B161)");
    assert.equal(toggle.top, open.top);
    near(icon.left + icon.width / 2, toggle.left + toggle.width / 2, "the icons line up under it", 3);
    assert.equal(await style(page, "side-plain", "fontSize", "::first-letter"), `${rem}px`, "a link without an icon shows its first letter");
    assert.ok((await rect(page, "side-plain")).height > 10);
    assert.equal(await style(page, "nested", "display"), "none", "nested lists hidden");
    assert.equal((await rect(page, "group-label")).width, 1, "group label visually hidden");
    assert.equal(await page.evaluate(() => document.getElementById("side-icon").textContent.trim()), "🏠 Dashboard");
    const badge = await rect(page, "side-badge");
    assert.ok(badge.width <= 1 && badge.height <= 1, `a badge in a link isn't shown (B54): ${badge.width}x${badge.height}`);
    assert.equal(await page.evaluate(() => document.getElementById("side-badged").textContent.trim()), "✉️ Inbox 12", "but read");
    assert.ok((await rect(page, "main")).width > 1000, "the content gets the room");
    // .icons: the same, always
    assert.equal(await style(page, "icons-a", "fontSize"), "0px");
    await page.close();
  });

  test(`${file}: the collapse button: one glyph turns around, of two the first shows while open, the second while collapsed`, async () => {
    const page = await openFixture(browser, "navshell.html", file, { width: 1280, height: H, reducedMotion: "reduce" });
    const glyphs = () => page.$$eval("#side-toggle > span", (all) => all.map((e) => (e.checkVisibility() ? getComputedStyle(e).rotate : "hidden")));
    // What peak-commands.js does, which the fixture doesn't load (test/commands.test.mjs checks it)
    const collapse = (on) => page.evaluate((on) => document.getElementById("side-toggle").setAttribute("aria-expanded", String(!on)), on);
    assert.deepEqual(await glyphs(), ["none"]);
    await collapse(true);
    assert.deepEqual(await glyphs(), ["180deg"]);
    await collapse(false);
    await page.evaluate(() => (document.getElementById("side-toggle").innerHTML = '<span aria-hidden="true">1</span><span aria-hidden="true">2</span><span class="peak-visually-hidden">Collapse</span>'));
    assert.deepEqual(await glyphs(), ["none", "hidden", "none"]);
    await collapse(true);
    assert.deepEqual(await glyphs(), ["hidden", "none", "none"]);
    await page.close();
  });

  test(`${file}: app shell: the sticky sidebar is as tall as the screen and scrolls on its own`, async () => {
    const page = await openFixture(browser, "navshell.html", file, { width: 1280, height: H });
    const side = await rect(page, "side");
    assert.ok(side.height <= H, `fits the screen: ${side.height}`);
    assert.equal(await style(page, "side", "overflowY"), "auto");
    assert.ok(await page.evaluate(() => document.getElementById("side").scrollHeight > document.getElementById("side").clientHeight));
    await page.evaluate(() => scrollTo(0, 1500));
    const after = await rect(page, "side");
    assert.ok(after.top >= 0 && after.top < 40, `stays in view: ${after.top}`);
    await page.close();
  });
}
