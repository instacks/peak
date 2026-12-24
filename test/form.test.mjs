// peak-form.js (src/js/), in the global and scoped builds: messages under the fields in place of
// the browser's bubbles (after a field, a .peak-input, a checkbox's label, a radio group's
// fieldset), their words (the browser's, or data-peak-error-*), the summary and the focus, a field
// checked again as it is corrected, a server's message reused, formnovalidate, a form left to the
// browser, a form sent by its own script; counters; a form sent only once; the colors.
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

async function open(build) {
  const page = await browser.newPage();
  await page.goto(site.url(`/test/fixtures/form.html${build === "scoped" ? "?build=scoped" : ""}`));
  await page.waitForLoadState("load");
  return page;
}
// The message the field names first in aria-describedby, with where it sits
const message = (page, id) =>
  page.$eval(`#${id}`, (field) => {
    const first = document.getElementById((field.getAttribute("aria-describedby") || "").split(/\s+/)[0]);
    return first?.hasAttribute("data-peak-error") && !first.hidden
      ? { text: first.textContent, after: first.previousElementSibling?.id || first.previousElementSibling?.className || first.previousElementSibling?.localName, color: getComputedStyle(first).color }
      : null;
  });
const danger = (page) => page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--pico-del-color").trim());
const rgb = (page, color) =>
  page.evaluate((c) => {
    const probe = document.createElement("i");
    probe.style.color = c;
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  }, color);

for (const build of ["global", "scoped"]) {
  test(`${build}: a send with errors: messages under the fields, the summary with links, the focus, nothing sent`, async () => {
    const page = await open(build);
    assert.equal(await page.$eval("#join", (f) => f.noValidate), true, "the browser's bubbles are off");
    assert.equal(await page.$eval("#plain", (f) => f.noValidate), false, "a form without data-peak-validate keeps them");
    const url = page.url();
    await page.click("#send");
    assert.equal(page.url(), url, "nothing was sent");
    assert.equal(await page.$eval("#summary", (s) => s.hidden), false);
    assert.equal(await page.evaluate(() => document.activeElement.id), "summary", "the summary takes the focus");
    assert.equal(await page.$eval("#summary [data-peak-summary-title]", (t) => t.textContent), "5 fields need another look");
    assert.deepEqual(await page.$$eval("#summary li a", (as) => as.map((a) => [a.textContent, a.getAttribute("href")])), [
      ["Name: Please fill this in", "#name"],
      ["Email: Please fill this in", "#email"],
      ["Your price: Please fill this in", "#price"],
      ["Membership type: Please fill this in", "#adult"],
      ["I accept the statutes: Please fill this in", "#statutes"],
    ]);
    const red = await rgb(page, await danger(page));
    // Where each message sits, and its color
    assert.deepEqual(await message(page, "name"), { text: "Please fill this in", after: "name", color: red });
    const email = await message(page, "email");
    assert.equal(email.after, "email", "the message comes before the hint");
    assert.equal(await page.$eval("#email", (f) => f.getAttribute("aria-describedby").split(" ")[1]), "email-hint", "the hint stays, second");
    assert.notEqual(await page.$eval("#email-hint", (h) => getComputedStyle(h).color), red, "the hint stays muted");
    assert.deepEqual(await message(page, "price"), { text: "Please fill this in", after: "peak-input", color: red });
    assert.deepEqual(await message(page, "adult"), { text: "Please fill this in", after: "type-set", color: red });
    assert.equal(await page.$eval("#youth", (f) => f.getAttribute("aria-invalid")), "true", "every radio of the group");
    assert.equal(await page.$eval("#type-set", (f) => f.getAttribute("aria-invalid")), "true");
    assert.equal((await message(page, "statutes")).color, red, "a checkbox's message, after its label");
    assert.equal(await page.$eval("#statutes", (f) => f.closest("label").nextElementSibling.textContent), "Please fill this in");
    // The postcode is empty and not required: valid, so the server's message goes
    assert.equal(await page.$eval("#postcode", (f) => f.hasAttribute("aria-invalid")), false);
    assert.equal(await page.$eval("#postcode-error", (m) => m.hidden), true);
    await page.close();
  });

  test(`${build}: a field is checked again as it is corrected; a summary link focuses its field; a server's message is reused`, async () => {
    const page = await open(build);
    await page.click("#send");
    await page.click("#summary a[href='#email']");
    assert.equal(await page.evaluate(() => document.activeElement.id), "email");
    await page.fill("#name", "Ada");
    assert.equal(await message(page, "name"), null, "valid: the message goes at once");
    assert.equal(await page.$eval("#name", (f) => f.hasAttribute("aria-invalid") || f.hasAttribute("aria-describedby")), false);
    await page.fill("#email", "ada");
    assert.equal((await message(page, "email")).text, "An address with an @, please", "data-peak-error-type-mismatch");
    await page.check("#youth");
    assert.equal(await message(page, "adult"), null, "one radio chosen: the group is valid");
    assert.equal(await page.$eval("#type-set", (f) => f.hasAttribute("aria-invalid")), false);
    // Left changed and invalid (as :user-invalid): marked on the change
    await page.fill("#postcode", "12");
    await page.press("#postcode", "Tab");
    const postcode = await message(page, "postcode");
    assert.ok(postcode && postcode.text !== "Five digits (from the server)", "the browser's words for a pattern");
    assert.ok(postcode.text.length > "Five digits, like 12345.".length && postcode.text.endsWith(" Five digits, like 12345."), `the pattern's title after the browser's words: "${postcode.text}"`);
    assert.equal(await page.$$eval("#postcode ~ small", (s) => s.length), 1, "the server's <small> is used, not a new one");
    await page.fill("#postcode", "12345");
    assert.equal(await page.$eval("#postcode-error", (m) => m.hidden), true);
    await page.close();
  });

  test(`${build}: formnovalidate sends without the check; a form left to the browser; a form sent by its own script`, async () => {
    const page = await open(build);
    await Promise.all([page.waitForURL(/\?/), page.click("#draft")]);
    await page.goto(site.url(`/test/fixtures/form.html${build === "scoped" ? "?build=scoped" : ""}`));
    const url = page.url();
    await page.click("#plain-send");
    assert.equal(page.url(), url, "the browser stopped it");
    assert.equal(await page.$eval("#q", (f) => f.matches(":invalid") && !f.hasAttribute("aria-invalid")), true, "left to the browser");
    await page.click("#scripted-send");
    assert.equal(await page.evaluate(() => window.sent), 0, "invalid: the form's own handler doesn't run");
    await page.fill("#x", "y");
    await page.click("#scripted-send");
    await page.click("#scripted-send");
    assert.equal(await page.evaluate(() => window.sent), 2, "sent by its own script: not held");
    assert.equal(await page.$eval("#scripted-send", (b) => b.hasAttribute("aria-disabled")), false);
    await page.close();
  });

  test(`${build}: a field joined with its button (role="group"): the message after the group, spaced and red`, async () => {
    const page = await open(build);
    await page.click("#joined-send");
    const m = await message(page, "joined-email");
    assert.ok(m, "a message");
    const where = await page.$eval("#joined-email", (field) => {
      const first = document.getElementById(field.getAttribute("aria-describedby").split(/\s+/)[0]);
      const group = field.parentElement;
      return { sibling: first.previousElementSibling === group, inGroup: group.contains(first), gap: first.getBoundingClientRect().top - group.getBoundingClientRect().bottom, display: getComputedStyle(first).display };
    });
    assert.equal(where.sibling, true, "right after the group");
    assert.equal(where.inGroup, false, "not between the field and its button");
    assert.equal(where.display, "block");
    assert.ok(where.gap > -20 && where.gap < 8, `close under the group (${where.gap})`);
    assert.equal(m.color, await rgb(page, await danger(page)), "in the danger color");
    await page.close();
  });

  test(`${build}: on a primary band the message takes the band's text color (B96)`, async () => {
    const page = await open(build);
    await page.click("#band-send");
    const m = await message(page, "band-email");
    assert.ok(m, "a message");
    assert.equal(m.color, await page.$eval("#band", (b) => getComputedStyle(b).color), "not red on the fill");
    assert.notEqual(m.color, await rgb(page, await danger(page)));
    await page.close();
  });

  test(`${build}: sent once: the buttons are held while it goes, a second send does nothing`, async () => {
    const page = await open(build);
    let requests = 0;
    await page.route(/form\.html\?name=/, async (route) => {
      requests++;
      await new Promise((r) => setTimeout(r, 1500));
      await route.fulfill({ status: 204 });
    });
    await page.fill("#name", "Ada");
    await page.fill("#email", "ada@example.com");
    await page.fill("#price", "5");
    await page.check("#adult");
    await page.check("#statutes");
    await page.click("#send");
    assert.equal(await page.$eval("#send", (b) => [b.getAttribute("aria-disabled"), b.getAttribute("aria-busy")].join()), "true,true");
    assert.equal(await page.$eval("#draft", (b) => [b.getAttribute("aria-disabled"), b.getAttribute("aria-busy")].join()), "true,", "the other submit button too, not busy");
    assert.equal(await page.$eval("#summary", (s) => s.hidden), true);
    // force: Playwright waits for an aria-disabled button to be enabled again (after the hold)
    await page.click("#send", { force: true });
    await page.press("#name", "Enter");
    await page.waitForTimeout(1800);
    assert.equal(requests, 1, "sent once");
    await page.close();
  });

  test(`${build}: counters: after the hint, in the description, tabular, red at the limit, read out near it`, async () => {
    const page = await open(build);
    const counter = (id) =>
      page.$eval(`#${id}`, (field) => {
        const c = [...document.querySelectorAll(".peak-count")].find((el) => field.getAttribute("aria-describedby").split(" ").includes(el.id));
        return { text: c.textContent, previous: c.previousElementSibling.id || c.previousElementSibling.localName, hidden: c.getAttribute("aria-hidden"), numeric: getComputedStyle(c).fontVariantNumeric, align: getComputedStyle(c).textAlign, color: getComputedStyle(c).color };
      });
    const first = await counter("message");
    assert.deepEqual([first.text, first.previous, first.hidden, first.numeric, first.align], ["0 / 20", "message-hint", "true", "tabular-nums", "end"]);
    assert.equal(await page.$eval("#message", (f) => f.getAttribute("aria-describedby").split(" ")[0]), "message-hint", "the hint first, the counter after");
    await page.fill("#message", "x".repeat(20));
    const full = await counter("message");
    assert.equal(full.text, "20 / 20");
    assert.equal(full.color, await rgb(page, await danger(page)));
    assert.equal((await counter("note")).text, "10 left", "data-peak-count's words");
    await page.type("#note", "123456789");
    assert.equal((await counter("note")).text, "1 left");
    await page.waitForFunction(() => [...document.querySelectorAll('[role="status"]')].some((s) => s.textContent === "1 to go"), null, { timeout: 3000 });
    await page.close();
  });
}

test("a status message stays hidden when only a part of the page has the class peak (scoped build)", async () => {
  const page = await open("scoped");
  await page.evaluate(() => {
    document.documentElement.classList.remove("peak");
    document.getElementById("main").classList.add("peak");
  });
  await page.type("#note", "123456789");
  await page.waitForFunction(() => [...document.querySelectorAll('[role="status"]')].some((s) => s.textContent));
  const box = await page.$eval('body > [role="status"]', (s) => s.getBoundingClientRect().toJSON());
  assert.ok(box.width <= 1 && box.height <= 1, `hidden: ${box.width}×${box.height}`);
  await page.close();
});
