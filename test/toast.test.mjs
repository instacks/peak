// peak-toast.js (src/js/), in the global and scoped builds, on Playwright's clock: a button that
// shows a toast, the time it stays (at least two seconds), held while pointed at, focused or in a
// background tab; a toast with an action of its own stays; a toast opened without the script's
// button; a button that closes a dialog and shows a toast; toasts shown by the address; reading
// out (a status or an alert of the script's own, the role off the toast); stacking; PeakToast.show.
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
  // Time moves only with runFor(): the steps between take real time. Paused before the page
  // loads, a second ahead of the start, so the target is never in the past (pausing at "now + 1 ms"
  // after the load failed under a full test run's load) and no page timer is skipped
  const start = Date.now();
  await page.clock.install({ time: start });
  // Counts the toggle events the script has handled: a listener added on load comes after the
  // script's own on the document (both capturing)
  await page.addInitScript(() => {
    addEventListener("load", () => {
      window.__toggles = 0;
      document.addEventListener(
        "toggle",
        (event) => {
          if (event.newState !== "open") return;
          window.__toggles++;
          window.__onToggle?.();
        },
        true,
      );
    });
  });
  await page.clock.pauseAt(start + 1000);
  const params = new URLSearchParams(query);
  if (build === "scoped") params.set("build", "scoped");
  await page.goto(site.url(`/test/fixtures/toast.html${params.size ? `?${params}` : ""}`));
  await page.waitForLoadState("load");
  // The toasts open from the start are read out; what opens within 50 ms of them is said with them
  await page.waitForFunction(() => window.__toggles !== undefined);
  await page.clock.runFor(100);
  return page;
}
// Does what opens a toast and waits until the script has handled its toggle event. That event is
// a task of its own: on a busy machine (CI) it came after the next runFor(), so the toast's time
// started late and it was still open when it should have closed. No timers here: they're the clock's
async function opens(page, action) {
  const before = await page.evaluate(() => window.__toggles);
  await action();
  await page.evaluate((b) => window.__toggles > b || new Promise((resolve) => (window.__onToggle = resolve)), before);
}
const isOpen = (page, id) => page.$eval(`#${id}`, (t) => t.matches(":popover-open"));
const said = (page, role) => page.evaluate((r) => document.querySelector(`body > [role="${r}"]`)?.textContent ?? null, role);

for (const build of ["global", "scoped"]) {
  test(`${build}: a button shows its toast, read out once; it closes after its time`, async () => {
    const page = await open(build);
    assert.equal(await page.$eval("#saved", (t) => t.hasAttribute("role")), false, "the role is off: the script reads it out");
    await opens(page, () => page.click("#save"));
    assert.equal(await isOpen(page, "saved"), true);
    await page.clock.runFor(100);
    assert.equal(await said(page, "status"), "Saved.", "its text without the close button");
    await page.clock.runFor(2300);
    assert.equal(await isOpen(page, "saved"), true);
    await page.clock.runFor(200);
    assert.equal(await isOpen(page, "saved"), false, "closed after 2500 ms");
    await page.close();
  });

  test(`${build}: the time stops while the pointer is over it, while the focus is in it, and in a background tab`, async () => {
    const page = await open(build);
    await opens(page, () => page.click("#save"));
    await page.clock.runFor(1000);
    await page.hover("#saved");
    await page.clock.runFor(5000);
    assert.equal(await isOpen(page, "saved"), true, "held while pointed at");
    await page.mouse.move(5, 5);
    await page.clock.runFor(1400);
    assert.equal(await isOpen(page, "saved"), true, "the rest of its time, not all of it again");
    await page.clock.runFor(200);
    assert.equal(await isOpen(page, "saved"), false);

    await opens(page, () => page.click("#save"));
    await page.focus("#saved button");
    await page.clock.runFor(5000);
    assert.equal(await isOpen(page, "saved"), true, "held while focused");
    await page.focus("#save");
    await page.clock.runFor(2600);
    assert.equal(await isOpen(page, "saved"), false);

    await opens(page, () => page.click("#save"));
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.clock.runFor(5000);
    assert.equal(await isOpen(page, "saved"), true, "held in a background tab");
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.clock.runFor(2600);
    assert.equal(await isOpen(page, "saved"), false);
    await page.close();
  });

  test(`${build}: at least two seconds; a toast with an action stays; one opened by popovertarget is timed and read out too`, async () => {
    const page = await open(build);
    await opens(page, () => page.click("#native"));
    await page.clock.runFor(100);
    assert.equal(await said(page, "status"), "Too short: two seconds at least.");
    await page.clock.runFor(1800);
    assert.equal(await isOpen(page, "plain"), true, "500 ms asked: two seconds given");
    await page.clock.runFor(200);
    assert.equal(await isOpen(page, "plain"), false);
    await opens(page, () => page.click("#remove"));
    await page.clock.runFor(10000);
    assert.equal(await isOpen(page, "removed"), true, "an Undo (which also closes it): never closes by itself");
    await page.click("#removed button[rel=prev]");
    assert.equal(await isOpen(page, "removed"), false);
    await page.close();
  });

  test(`${build}: a button closes its dialog and shows a toast; an alert for a danger toast`, async () => {
    const page = await open(build);
    await page.click("#open-dialog");
    await page.click("#apply");
    assert.equal(await page.$eval("#settings", (d) => d.open), false, "the dialog closed");
    assert.equal(await isOpen(page, "applied"), true, "and the toast is shown");
    await opens(page, () => page.evaluate(() => PeakToast.show("failed")));
    await page.clock.runFor(100);
    assert.equal(await said(page, "alert"), "Couldn't save.", 'role="alert": read out as an alert');
    assert.equal(await page.$eval("#failed", (t) => t.hasAttribute("role")), false);
    await page.close();
  });

  test(`${build}: a form's toast shows when it's sent, not for clicks in it nor while invalid`, async () => {
    const page = await open(build);
    await page.click("#open-rename");
    await page.click("#new-name");
    assert.equal(await isOpen(page, "renamed"), false, "a click inside the form");
    await page.click("#rename-save");
    assert.equal(await isOpen(page, "renamed"), false, "invalid: the browser doesn't send it");
    assert.equal(await page.$eval("#rename", (d) => d.open), true);
    await page.fill("#new-name", "Ada");
    await page.click("#rename-save");
    assert.equal(await page.$eval("#rename", (d) => d.open), false, "sent: method=dialog closes the dialog");
    assert.equal(await isOpen(page, "renamed"), true, "and the toast is shown");
    await page.close();
  });

  test(`${build}: shown by the page's address, the parameter then taken out; every visit`, async () => {
    let page = await open(build);
    assert.equal(await isOpen(page, "always"), true, "data-peak-toast-open without a value: on every visit");
    assert.equal(await isOpen(page, "welcome"), false);
    await page.close();
    page = await open(build, "sent");
    assert.equal(await isOpen(page, "welcome"), true, "?sent");
    const address = new URL(page.url());
    assert.equal(address.searchParams.has("sent"), false, "taken out of the address");
    assert.equal(address.searchParams.get("build"), build === "scoped" ? "scoped" : null, "the rest stays");
    await page.close();
  });

  test(`${build}: toasts open at the same time stack, the newest nearest to the corner`, async () => {
    const page = await open(build);
    await page.evaluate(() => PeakToast.hide("always"));
    await page.click("#save");
    await page.click("#remove");
    // After the move (inset-block-end is transitioned)
    await page.waitForTimeout(600);
    const box = (id) => page.$eval(`#${id}`, (t) => t.getBoundingClientRect().toJSON());
    const [saved, removed] = [await box("saved"), await box("removed")];
    const corner = await page.evaluate(() => document.documentElement.clientHeight - parseFloat(getComputedStyle(document.getElementById("removed")).insetBlockEnd));
    assert.ok(Math.abs(removed.bottom - corner) < 1.5, `the newest in the corner (${removed.bottom} vs ${corner})`);
    assert.ok(removed.top > saved.bottom, "the newer one below");
    assert.ok(Math.abs(removed.top - saved.bottom - 8) < 1.5, `8px apart (${removed.top - saved.bottom})`);
    await page.click("#removed button[rel=prev]");
    await page.waitForTimeout(600);
    assert.equal(await page.$eval("#saved", (t) => t.style.getPropertyValue("--peak-toast-offset")), "0px", "back in the corner");
    await page.close();
  });

  test(`${build}: PeakToast.show({ message, variant, duration, close }) makes a toast and removes it once closed`, async () => {
    const page = await open(build);
    const id = "made";
    await opens(page, () =>
      page.evaluate(() => {
        PeakToast.show({ message: "Copied to the clipboard.", variant: "success", close: "Schließen" }).id = "made";
      }),
    );
    assert.deepEqual(
      await page.$eval(`#${id}`, (t) => [t.className, t.getAttribute("popover"), t.querySelector("button").getAttribute("aria-label"), t.querySelector("button").getAttribute("rel"), t.matches(":popover-open")]),
      ["peak-toast success", "manual", "Schließen", "prev", true],
    );
    await page.clock.runFor(100);
    assert.equal(await said(page, "status"), "Copied to the clipboard.");
    await page.clock.runFor(4800);
    assert.equal(await isOpen(page, id), true);
    await page.clock.runFor(200);
    // Closed, it may already be gone: only Chromium waits for its exit transition
    assert.equal(await page.evaluate((i) => document.getElementById(i)?.matches(":popover-open") ?? false, id), false, "5 seconds by default");
    await page.waitForFunction((i) => !document.getElementById(i), id, { timeout: 3000 });
    const stays = await page.evaluate(() => PeakToast.show({ message: "Stays", duration: 0 }).hasAttribute("data-peak-toast-duration"));
    assert.equal(stays, false, "duration 0: stays open");
    await page.close();
  });
}

test("the read-out stays hidden when only a part of the page has the class peak (scoped build)", async () => {
  const page = await open("scoped");
  await page.evaluate(() => {
    document.documentElement.classList.remove("peak");
    document.getElementById("main").classList.add("peak");
  });
  await opens(page, () => page.click("#save"));
  await page.clock.runFor(100);
  const box = await page.$eval('body > [role="status"]', (s) => s.getBoundingClientRect().toJSON());
  assert.ok(box.width <= 1 && box.height <= 1, `hidden: ${box.width}×${box.height}`);
  await page.close();
});
