// peak-filter.js (src/js/), in the global and scoped builds: button chips (one at a time, "All",
// a second click back to all), checkbox chips (several, as the Chip stack's filter mode writes
// them), radio chips, tags with spaces and any case, items hidden by their author, the empty
// state, groups that hide with their items, the status message, the choice kept in the address; the pressed chip's look.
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

async function open(build, query = "") {
  const page = await browser.newPage();
  const params = new URLSearchParams(query);
  if (build === "scoped") params.set("build", "scoped");
  await page.goto(site.url(`/test/fixtures/filter.html${params.size ? `?${params}` : ""}`));
  await page.waitForLoadState("load");
  return page;
}
const shown = (page, list) => page.$$eval(`#${list} [data-peak-tags]:not([hidden]), #${list} > :not([data-peak-tags], [hidden])`, (els) => els.map((e) => e.id).filter(Boolean));
const pressed = (page) => page.$$eval("#chips button", (bs) => bs.filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.textContent));

for (const build of ["global", "scoped"]) {
  test(`${build}: button chips: one at a time, tags with spaces and any case, "All", a second click back to all`, async () => {
    const page = await open(build);
    assert.deepEqual(await shown(page, "work"), ["w1", "w2", "w3", "w4", "w6"], "all at first; the author's hidden item stays hidden");
    await page.click("#chips >> text=Identity");
    assert.deepEqual(await shown(page, "work"), ["w1", "w2", "w6"]);
    assert.deepEqual(await pressed(page), ["Identity"]);
    await page.click("#chips >> text=Wayfinding");
    assert.deepEqual(await shown(page, "work"), ["w1", "w4", "w6"]);
    assert.deepEqual(await pressed(page), ["Wayfinding & signage"]);
    await page.click("#chips >> text=Wayfinding");
    assert.deepEqual(await shown(page, "work"), ["w1", "w2", "w3", "w4", "w6"], "clicked again: all");
    assert.deepEqual(await pressed(page), ["All"]);
    await page.click("#chips >> text=Identity");
    await page.click("#chips >> text=All");
    assert.deepEqual(await pressed(page), ["All"]);
    assert.equal(await page.$eval("#w5", (e) => e.hidden), true, "never shown by the script");
    await page.close();
  });

  test(`${build}: nothing matches: the empty state shows; a status message counts what shows`, async () => {
    const page = await open(build);
    assert.equal(await page.$eval("#none", (e) => e.hidden), true);
    await page.click("#chips >> text=Print");
    assert.deepEqual(await shown(page, "work"), ["w6"], "only the item without tags");
    assert.equal(await page.$eval("#none", (e) => e.hidden), false, "no tagged item matches: an untagged one isn't counted");
    // The author's hidden item isn't counted either
    await page.waitForFunction(() => document.querySelector('[role="status"]')?.textContent === "0 of 4 projects");
    await page.click("#chips >> text=Identity");
    await page.waitForFunction(() => document.querySelector('[role="status"]')?.textContent === "2 of 4 projects");
    await page.click("#chips >> text=All");
    assert.equal(await page.$eval("#none", (e) => e.hidden), true);
    await page.close();
  });

  test(`${build}: a group (a month and its events) hides while none of its items shows`, async () => {
    const page = await open(build);
    const groups = () => page.$$eval("#calendar [data-peak-filter-group]", (gs) => gs.filter((g) => !g.hidden).map((g) => g.id));
    assert.deepEqual(await groups(), ["jan", "feb"], "the author's hidden group stays hidden");
    await page.click("#sports >> text=Swimming");
    assert.deepEqual(await groups(), ["jan"], "February has no swimming");
    assert.deepEqual(await page.$$eval("#calendar li:not([hidden])", (els) => els.map((e) => e.id)), ["e1"]);
    await page.click("#sports >> text=Football");
    assert.deepEqual(await groups(), ["jan", "feb"], "back with its items");
    assert.equal(await page.$eval("#mar", (g) => g.hidden), true, "never shown by the script, though its item matches");
    await page.click("#sports >> text=All");
    assert.deepEqual(await groups(), ["jan", "feb"]);
    await page.close();
  });

  test(`${build}: checkbox chips (the Chip stack's filter mode): several at once, the checked one applied at the start`, async () => {
    const page = await open(build);
    assert.deepEqual(await shown(page, "posts"), ["p2", "p3"], "Fixed is checked in the markup");
    await page.click("#kinds >> text=New");
    assert.deepEqual(await shown(page, "posts"), ["p1", "p2", "p3", "p4"]);
    await page.click("#kinds >> text=Fixed");
    assert.deepEqual(await shown(page, "posts"), ["p1", "p4"]);
    await page.click("#kinds >> text=New");
    assert.deepEqual(await shown(page, "posts"), ["p1", "p2", "p3", "p4"], "none checked: all");
    await page.close();
  });

  test(`${build}: radio chips keep the choice in the address, and a shared link opens with it`, async () => {
    const page = await open(build);
    await page.click("#radios >> text=Fish");
    assert.deepEqual(await shown(page, "menu"), ["m2"]);
    assert.equal(new URL(page.url()).searchParams.get("menu"), "Fish");
    await page.click("#radios >> text=All");
    assert.equal(new URL(page.url()).searchParams.has("menu"), false);
    assert.equal(new URL(page.url()).searchParams.get("build"), build === "scoped" ? "scoped" : null, "other parameters stay");
    await page.close();
    const shared = await open(build, "menu=vegan");
    assert.deepEqual(await shown(shared, "menu"), ["m1"]);
    assert.equal(await shared.$eval('#radios input[value="Vegan"]', (i) => i.checked), true);
    assert.equal(await shared.$eval('#radios input[value=""]', (i) => i.checked), false);
    // The button chips don't keep theirs (no data-peak-filter-url)
    await shared.click("#chips >> text=Identity");
    assert.equal(new URL(shared.url()).searchParams.has("work"), false);
    await shared.close();
  });

  test(`${build}: a pressed button chip looks like a checked one; Blades' button look is gone`, async () => {
    const page = await open(build);
    const look = await page.evaluate(() => {
      const css = (el) => getComputedStyle(el);
      const [all, identity] = document.querySelectorAll("#chips button");
      const checked = document.querySelector('#kinds input:checked').parentElement;
      return {
        same: ["backgroundColor", "borderTopColor", "color"].every((p) => css(all)[p] === css(checked)[p]),
        other: css(identity).backgroundColor !== css(all).backgroundColor,
        shadow: css(identity).boxShadow,
        radius: css(identity).borderRadius,
      };
    });
    assert.deepEqual(look, { same: true, other: true, shadow: "none", radius: "999px" });
    await page.close();
  });
}

test("B66: a .peak-cluster with role=\"group\" stays a row of separate items: no stretching, no wider buttons, no ring", async () => {
  const page = await open("global");
  const r = await page.evaluate(() => {
    document.getElementById("main").insertAdjacentHTML(
      "beforeend",
      '<p class="peak-cluster" role="group" aria-label="Actions" id="named"><button type="button" id="in">Save</button><button type="button" class="secondary">Cancel</button></p><p><button type="button" id="out">Save</button></p>',
    );
    const css = (sel) => getComputedStyle(document.querySelector(sel));
    const chips = [...document.querySelectorAll("#chips button")];
    const row = document.getElementById("chips").getBoundingClientRect();
    const used = chips.reduce((sum, c) => sum + c.getBoundingClientRect().width, 0);
    document.getElementById("in").focus();
    return {
      grow: css("#chips button").flexGrow,
      roomLeft: row.width - used > 100,
      padding: css("#in").paddingInlineStart === css("#out").paddingInlineStart,
      ring: css("#named").boxShadow,
    };
  });
  assert.deepEqual(r, { grow: "0", roomLeft: true, padding: true, ring: "none" });
  await page.close();
});

test("B95: the status message stays hidden when only a part of the page has the class peak (scoped build)", async () => {
  const page = await open("scoped");
  await page.evaluate(() => {
    document.documentElement.classList.remove("peak");
    document.getElementById("main").classList.add("peak");
  });
  await page.click("#chips >> text=Identity");
  await page.waitForFunction(() => document.querySelector('body > [role="status"]')?.textContent);
  const box = await page.$eval('body > [role="status"]', (s) => s.getBoundingClientRect().toJSON());
  assert.ok(box.width <= 1 && box.height <= 1, `hidden: ${box.width}×${box.height}`);
  await page.close();
});
