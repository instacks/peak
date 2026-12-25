// What the club example found (docs/PLAN.md B71–B74, §7.3): date badges, lists of events and of
// files, a long form in sections with errors, hints and checkbox messages, a progress bar on a
// primary band, a meta line over a card's title. Both builds.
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
const px = (value) => parseFloat(value);

for (const file of ["peak.css", "peak.scoped.css"]) {
  test(`${file}: a date badge: the month on a band in the button color, the day large, the weekday muted`, async () => {
    const page = await openFixture(browser, "club.html", file);
    const [month, day, weekday] = [await rect(page, "date-month"), await rect(page, "date-day"), await rect(page, "date-weekday")];
    assert.ok(month.bottom <= day.top + 0.5 && day.bottom <= weekday.top + 0.5, "month, day, weekday from top to bottom");
    assert.equal(await style(page, "date-month", "backgroundColor"), await style(page, "button", "backgroundColor"));
    assert.equal(await style(page, "date-month", "color"), await style(page, "button", "color"));
    assert.equal(await style(page, "date-month", "textTransform"), "uppercase");
    assert.ok(px(await style(page, "date-day", "fontSize")) > 1.4 * px(await style(page, "text", "fontSize")), "the day is large");
    assert.equal(await style(page, "date-day", "fontVariantNumeric"), "tabular-nums");
    assert.notEqual(await style(page, "date-weekday", "color"), await style(page, "date-day", "color"), "the weekday is muted");
    assert.equal(await style(page, "date", "borderTopColor"), await style(page, "button", "backgroundColor"));
    // A one-digit day is as wide as a two-digit one: dates in a list line up
    const [a, b] = [await rect(page, "date"), await rect(page, "date-short")];
    assert.ok(Math.abs(a.width - b.width) < 0.5, `${a.width} vs ${b.width}`);
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    assert.ok(Math.abs(a.width - 3.5 * rem) < 0.5, "--peak-date-size's default");
    for (const tone of ["accent", "secondary", "contrast"]) {
      assert.equal(await style(page, `${tone}-month`, "backgroundColor"), await style(page, `${tone}-badge`, "backgroundColor"), tone);
      assert.equal(await style(page, `${tone}-month`, "color"), await style(page, `${tone}-badge`, "color"), tone);
    }
    await page.close();
  });

  test(`${file}: a list: no bullets or indent, a line between items, a media item without its margin`, async () => {
    const page = await openFixture(browser, "club.html", file);
    const [list, item, main] = [await rect(page, "events"), await rect(page, "event-1"), await rect(page, "main")];
    assert.ok(Math.abs(item.left - main.left) < 1 && Math.abs(list.left - main.left) < 1, "no indent");
    assert.equal(await style(page, "event-1", "listStyleType"), "none");
    assert.equal(await style(page, "event-1", "borderTopStyle"), "none", "no line above the first");
    assert.equal(await style(page, "event-2", "borderTopStyle"), "solid");
    assert.equal(await style(page, "event-1", "marginBottom"), "0px", "the media object's margin is the list's padding");
    assert.equal(await style(page, "event-1", "paddingTop"), await style(page, "event-2", "paddingBottom"));
    await page.close();
  });

  test(`${file}: a list of files: an icon in the link color, the type and size muted on the line below`, async () => {
    const page = await openFixture(browser, "club.html", file);
    const [link, size] = [await rect(page, "file-link"), await rect(page, "file-size")];
    assert.ok(size.top >= link.bottom - 1, "the size under the link");
    assert.ok(Math.abs(size.left - link.left) < 1, "aligned with the link, after the icon");
    const item = await rect(page, "file-1");
    assert.ok(link.left - item.left > 16, "room for the icon");
    assert.equal(await style(page, "file-1", "backgroundColor", "::before"), await style(page, "file-link", "color"));
    assert.match(await style(page, "file-1", "maskImage", "::before"), /data:image\/svg/);
    assert.notEqual(await style(page, "file-size", "color"), await style(page, "text", "color"));
    assert.match(await style(page, "file-3", "maskImage", "::before"), /circle/, "--peak-list-icon");
    await page.close();
  });

  test(`${file}: B74: a meta line over a card's title stays close to it`, async () => {
    const page = await openFixture(browser, "club.html", file);
    const [meta, title] = [await rect(page, "meta"), await rect(page, "meta-title")];
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    assert.ok(title.top - meta.bottom <= 0.5 * rem + 1, `gap ${title.top - meta.bottom}`);
    await page.close();
  });

  test(`${file}: a form in sections: a legend with a heading size is a heading; a plain one stays a label`, async () => {
    const page = await openFixture(browser, "club.html", file);
    assert.equal(await style(page, "legend", "fontWeight"), await style(page, "heading", "fontWeight"));
    assert.equal(await style(page, "legend", "fontFamily"), await style(page, "heading", "fontFamily"));
    assert.equal(await style(page, "legend", "color"), await style(page, "heading", "color"));
    assert.notEqual(await style(page, "plain-legend", "fontWeight"), await style(page, "heading", "fontWeight"));
    assert.ok(px(await style(page, "section", "marginBottom")) > px(await style(page, "plain", "marginBottom")), "more space after a section");
    await page.close();
  });

  test(`${file}: B146: a legend above choices in a row keeps its space below, as above a list of them`, async () => {
    const page = await openFixture(browser, "club.html", file);
    for (const [row, reference] of [["row", "legend"], ["row-plain", "plain-legend"]]) {
      const [legend, chip] = [await rect(page, `${row}-legend`), await rect(page, `${row}-chip`)];
      const space = px(await style(page, reference, "marginBottom"));
      assert.ok(space > 0);
      assert.ok(Math.abs(chip.top - legend.bottom - space) <= 1, `${row}: ${chip.top - legend.bottom}px, not ${space}px`);
    }
    await page.close();
  });

  test(`${file}: B72: a hint after a field's error follows it closely, muted; the error keeps its color`, async () => {
    const page = await openFixture(browser, "club.html", file);
    const [field, error, hint] = [await rect(page, "iban"), await rect(page, "iban-error"), await rect(page, "iban-hint")];
    const fieldToError = error.top - field.bottom;
    assert.ok(hint.top - error.bottom <= fieldToError + 4, `the hint ${hint.top - error.bottom}px under the error (${fieldToError}px under the field)`);
    assert.equal(await style(page, "iban-error", "color"), await style(page, "email-error", "color"), "danger");
    assert.equal(await style(page, "iban-hint", "color"), await style(page, "name-hint", "color"), "muted");
    await page.close();
  });

  test(`${file}: B73: a checkbox's message is under its text, colored when the box is invalid or valid`, async () => {
    const page = await openFixture(browser, "club.html", file);
    const [box, label, error, next] = [await rect(page, "statutes"), await rect(page, "statutes-label"), await rect(page, "statutes-error"), await rect(page, "privacy-label")];
    assert.equal(await style(page, "statutes-error", "color"), await style(page, "email-error", "color"), "danger");
    assert.notEqual(await style(page, "privacy-ok", "color"), await style(page, "photos-hint", "color"), "success");
    assert.notEqual(await style(page, "photos-hint", "color"), await style(page, "text", "color"), "muted");
    const textStart = (id) =>
      page.evaluate((id) => {
        const range = document.createRange();
        const node = [...document.getElementById(id).childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
        range.selectNodeContents(node);
        return range.getBoundingClientRect().left;
      }, id);
    assert.ok(Math.abs((await textStart("statutes-error")) - (await textStart("statutes-label"))) < 1.5, "under the label's text, not the box");
    assert.ok(error.left < box.right);
    assert.ok(error.top >= label.bottom - 6, "below the label");
    assert.ok(next.top - error.bottom >= 8, `space before the next checkbox: ${next.top - error.bottom}`);
    await page.close();
  });

  test(`${file}: B71: a progress bar on a primary band draws in the band's text color`, async () => {
    const page = await openFixture(browser, "club.html", file);
    const band = await style(page, "band", "color");
    assert.equal(await style(page, "band-progress", "color"), band);
    assert.notEqual(await style(page, "band-progress", "color"), await style(page, "band", "backgroundColor"));
    assert.notEqual(await style(page, "band-progress", "backgroundColor"), await style(page, "page-progress", "backgroundColor"));
    assert.equal(await style(page, "page-progress", "color"), await style(page, "button", "backgroundColor"), "on the page it stays the primary");
    await page.close();
  });
}
