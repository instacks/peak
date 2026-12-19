// peak-countdown.js (src/js/), in the global and scoped builds, on Playwright's fake clock: the
// units filled from what is left (the largest unit takes the rest, two digits below it, the
// smallest rounded up), the page's digits, a change only when the smallest unit changes, the
// moment itself (done, "after" shown, "before" hidden), a page opened later, a hidden tab, a
// countdown inside another, a value that isn't a date.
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

// 2 days, 2:29:44.75 before 2027-06-17T09:00+01:00
const start = new Date("2027-06-15T05:30:15.250Z");

async function open(build, time = start) {
  const page = await browser.newPage();
  await page.clock.install({ time });
  await page.goto(site.url(`/test/fixtures/countdown.html${build === "scoped" ? "?build=scoped" : ""}`));
  await page.waitForLoadState("load");
  return page;
}
const text = (page, ...ids) => page.evaluate((ids) => ids.map((id) => document.getElementById(id).textContent), ids);
const hidden = (page, ...ids) => page.evaluate((ids) => ids.map((id) => document.getElementById(id).hidden), ids);
const done = (page, id) => page.$eval(`#${id}`, (e) => e.hasAttribute("data-peak-countdown-done"));

for (const build of ["global", "scoped"]) {
  test(`${build}: the units from what is left: the largest takes the rest, two digits below it, the smallest rounded up`, async () => {
    const page = await open(build);
    assert.deepEqual(await text(page, "full-days", "full-hours", "full-minutes", "full-seconds"), ["2", "02", "29", "45"], "44.75 s rounds up to 45");
    assert.equal(await text(page, "seats").then(([t]) => t), "212", "an element without a unit is left alone");
    assert.deepEqual(await text(page, "hm-hours", "hm-minutes"), ["51", "30"], "no days: 51 hours; minutes rounded up");
    assert.deepEqual(await text(page, "inner-days"), ["2"], "a countdown inside another has its own target and units");
    assert.deepEqual(await text(page, "ar-days", "ar-hours"), ["٢", "٠٤"], "the digits of the page's language");
    assert.deepEqual(await text(page, "bad-days"), ["12"], "not a date: left as written");
    assert.equal(await done(page, "bad"), false);
    assert.equal(await done(page, "full"), false);
    assert.deepEqual(await hidden(page, "after", "inside-after", "before", "inside-before"), [true, true, false, false]);
    await page.close();
  });

  test(`${build}: it changes when the smallest unit does: every second with seconds, every minute without`, async () => {
    const page = await open(build);
    await page.clock.runFor(1000);
    assert.deepEqual(await text(page, "full-minutes", "full-seconds"), ["29", "44"]);
    await page.clock.runFor(44000);
    assert.deepEqual(await text(page, "full-minutes", "full-seconds"), ["29", "00"]);
    assert.deepEqual(await text(page, "hm-hours", "hm-minutes"), ["51", "29"], "the minute changed once, 44.75 s in");
    await page.clock.runFor(1000);
    assert.deepEqual(await text(page, "full-minutes", "full-seconds"), ["28", "59"]);
    await page.close();
  });

  test(`${build}: at the moment: zeros, data-peak-countdown-done, "after" shown and "before" hidden, inside and by id`, async () => {
    const page = await open(build);
    await page.clock.setSystemTime(new Date("2027-06-17T07:59:58.500Z"));
    await page.clock.runFor(1000);
    assert.deepEqual(await text(page, "full-days", "full-hours", "full-minutes", "full-seconds"), ["0", "00", "00", "01"]);
    assert.equal(await done(page, "full"), false);
    await page.clock.runFor(1000);
    assert.deepEqual(await text(page, "full-days", "full-hours", "full-minutes", "full-seconds"), ["0", "00", "00", "00"]);
    assert.equal(await done(page, "full"), true);
    assert.deepEqual(await hidden(page, "after", "inside-after", "before", "inside-before"), [false, false, true, true]);
    // It stops: nothing counts up
    await page.clock.runFor(5000);
    assert.deepEqual(await text(page, "full-seconds"), ["00"]);
    await page.close();
  });

  test(`${build}: a page opened after the moment shows the after state at once; "before" on the countdown hides it`, async () => {
    const page = await open(build, new Date("2027-06-18T00:00:00Z"));
    assert.deepEqual(await text(page, "full-days", "full-hours", "full-minutes", "full-seconds", "hm-hours", "inner-days"), ["0", "00", "00", "00", "0", "0"]);
    assert.deepEqual(await hidden(page, "after", "before", "hm"), [false, true, true]);
    assert.equal(await done(page, "inner"), true);
    await page.close();
  });

  test(`${build}: a hidden tab stops it; back in view, it catches up at once`, async () => {
    const page = await open(build);
    const visible = (on) =>
      page.evaluate((on) => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => !on });
        document.dispatchEvent(new Event("visibilitychange"));
      }, on);
    await visible(false);
    await page.clock.runFor(2000);
    const [frozen] = await text(page, "full-seconds");
    await page.clock.runFor(5000);
    assert.deepEqual(await text(page, "full-seconds"), [frozen], "no changes while hidden");
    // An hour later (a sleeping computer: no timers ran)
    await page.clock.setSystemTime(new Date(start.getTime() + 36e5 + 7000));
    await visible(true);
    assert.deepEqual(await text(page, "full-hours", "full-minutes", "full-seconds"), ["01", "29", "38"]);
    await page.clock.runFor(1000);
    assert.deepEqual(await text(page, "full-seconds"), ["37"], "and goes on");
    await page.close();
  });
}
