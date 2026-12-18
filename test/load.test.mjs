// Embeds that load on request (Peak 1.9, --peak-load in peak-commands.js and .peak-embed-cover):
// nothing from the provider before the click, the whole cover loads, scripts in the template run,
// a remembered host loads at once. With and without Invoker Commands (as commands.test.mjs).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, fixtureUrl } from "./helpers.mjs";

let browser;
before(async () => {
  browser = await launch();
});
after(() => browser?.close());

async function open({ native, context } = {}) {
  const page = await (context ?? browser).newPage({ viewport: { width: 1000, height: 900 } });
  page.requests = [];
  await page.route("https://player.example/**", (route) => {
    page.requests.push(route.request().url());
    route.fulfill({ contentType: "text/html", body: "<p>Player</p>" });
  });
  if (!native) {
    await page.addInitScript(() => {
      delete HTMLButtonElement.prototype.command;
      delete HTMLButtonElement.prototype.commandForElement;
      document.addEventListener("command", (e) => e.preventDefault(), true);
    });
  }
  await page.goto(fixtureUrl("load.html"));
  await page.waitForLoadState("load");
  return page;
}

for (const native of [true, false]) {
  const how = native ? "Invoker Commands" : "peak-commands.js standing in";
  test(`--peak-load (${how}): the frame waits, a click on the button or the preview loads it, focus follows`, async () => {
    const page = await open({ native });
    assert.deepEqual(page.requests, [], "nothing from the provider before the click");
    assert.equal(await page.evaluate(() => document.querySelectorAll("iframe").length), 0);
    await page.click("#load");
    await page.waitForSelector("#video-frame");
    assert.deepEqual(page.requests, ["https://player.example/embed/1"], "one frame loaded");
    assert.equal(await page.evaluate(() => document.activeElement.id), "video-frame", "the focus moves to the frame");
    assert.equal(await page.evaluate(() => document.querySelector("#video .peak-embed-cover")), null, "the cover is gone");
    assert.equal(await page.evaluate(() => document.getElementById("video").dataset.peakLoad), "loaded");
    // A click anywhere on the cover counts: the corner of the second one
    const box = await page.evaluate(() => document.getElementById("second").getBoundingClientRect().toJSON());
    await page.mouse.click(box.left + 10, box.top + 10);
    await page.waitForSelector("#second-frame");
    // Pasted code with a script: it runs once inserted
    await page.click("#code-load");
    await page.waitForFunction(() => document.getElementById("widget")?.dataset.ran === "yes");
    assert.equal(await page.evaluate(() => localStorage.getItem("peak-loaded-hosts")), null, "nothing remembered without the checkbox");
    await page.close();
  });
}

test("--peak-load: the remember checkbox and the notice take their own clicks; a remembered host loads at once on the next page", async () => {
  const context = await browser.newContext();
  const page = await open({ native: true, context });
  await page.click("#remember-label");
  assert.equal(await page.evaluate(() => document.getElementById("remember").checked), true, "the label toggles the checkbox, not the load");
  await page.click("#notice");
  assert.equal(await page.evaluate(() => document.querySelectorAll("iframe").length), 0, "a click on the text doesn't load");
  await page.click("#load");
  await page.waitForSelector("#video-frame");
  assert.equal(await page.evaluate(() => localStorage.getItem("peak-loaded-hosts")), '["player.example"]');
  await page.close();
  const next = await open({ native: true, context });
  await next.waitForSelector("#second-frame");
  assert.equal(await next.evaluate(() => document.querySelectorAll("iframe").length), 2, "both frames from that host load");
  assert.ok(await next.evaluate(() => !document.getElementById("widget")), "the pasted code (no src) still waits");
  await next.close();
  await context.close();
});

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: the cover fills the embed at its ratio, text and button centred, light text over the preview's scrim`, async () => {
    const page = await open({ native: true });
    const m = await page.evaluate(async (file) => {
      if (file.includes("scoped")) document.documentElement.classList.add("peak");
      const link = document.querySelector("link[rel=stylesheet]");
      if (!link.getAttribute("href").endsWith(file)) await new Promise((r) => ((link.onload = r), (link.href = `../../dist/${file}`)));
      const r = (id) => document.getElementById(id).getBoundingClientRect();
      const embed = r("video");
      const cover = r("cover");
      const button = r("load");
      const notice = getComputedStyle(document.getElementById("notice"));
      const code = r("code");
      return {
        embed: [embed.width, embed.height],
        cover: [cover.left - embed.left, cover.top - embed.top, cover.width - embed.width, cover.height - embed.height],
        centred: Math.abs(button.left + button.width / 2 - (embed.left + embed.width / 2)) < 1 && Math.abs(button.top + button.height / 2 - (embed.top + embed.height / 2)) < embed.height / 4,
        light: notice.color,
        shadow: getComputedStyle(document.getElementById("cover")).boxShadow,
        code: code.width / code.height,
      };
    }, file);
    assert.ok(Math.abs(m.embed[0] / m.embed[1] - 16 / 9) < 0.01, `16:9 (${m.embed})`);
    assert.deepEqual(m.cover.map(Math.round), [0, 0, 0, 0], "the cover fills the embed");
    assert.ok(m.centred, "the button in the middle");
    assert.ok(Number(m.light.match(/^oklch\(([\d.]+)/)?.[1]) > 0.9 || /^rgb\(25\d, 25\d, 25\d/.test(m.light), `light text over the scrim (${m.light})`);
    assert.match(m.shadow, /inset/, "the backdrop's scrim");
    assert.ok(Math.abs(m.code - 1) < 0.01, "a pasted code's wrapper keeps its ratio");
    await page.close();
  });
}
