// peak-csv.js (src/js/): a table from CSV in the page or from a file, inside .peak-table.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, fixtureUrl } from "./helpers.mjs";

let browser;
before(async () => {
  browser = await launch();
});
after(() => browser?.close());

const table = (page, id) =>
  page.evaluate((id) => {
    const t = document.querySelector(`#${id} > table`);
    if (!t) return null;
    const rows = (sel) => [...t.querySelectorAll(sel)].map((tr) => [...tr.children].map((c) => `${c.tagName.toLowerCase()}${c.scope ? `[${c.scope}]` : ""}:${c.textContent}`));
    return { head: rows("thead tr"), body: rows("tbody tr"), pre: !!document.querySelector(`#${id} > pre`) };
  }, id);

async function open() {
  const page = await browser.newPage();
  await page.route("https://data.example/**", (route) =>
    route.request().url().endsWith("prices.csv")
      ? route.fulfill({ status: 200, contentType: "text/csv", headers: { "access-control-allow-origin": "*" }, body: "﻿Plan,Price\r\nBasic,9.00\r\nPro,129.00\r\n" })
      : route.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" }, body: "" }),
  );
  await page.goto(fixtureUrl("csv.html"));
  await page.waitForLoadState("load");
  return page;
}

test("peak-csv.js: pasted CSV becomes a table in place of the <pre>: header row, quotes, trimmed fields", async () => {
  const page = await open();
  assert.deepEqual(await table(page, "pasted"), {
    head: [["th[col]:Plan", "th[col]:Price", "th[col]:Note"]],
    body: [
      ["td:Basic", "td:9.00", "td:Small, simple"],
      ["td:Pro", "td:129.00", 'td:Says "hi"'],
      ["td:Team", "td:1290.00", "td:Two\nlines"],
    ],
    pre: false,
  });
  // Peak's table options apply: numbers at the end
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("#pasted tbody td:nth-child(2)")).textAlign), "end");
  await page.close();
});

test("peak-csv.js: semicolons guessed (decimal commas kept), no header row, row headers; a tab delimiter; text never HTML", async () => {
  const page = await open();
  assert.deepEqual(await table(page, "semicolon"), { head: [], body: [["th[row]:Äpfel", "td:1,50"], ["th[row]:Birnen", "td:2,25"]], pre: false });
  assert.deepEqual((await table(page, "tab")).body, [["td:x", "td:y"]]);
  assert.deepEqual((await table(page, "tab")).head, [["th[col]:A,1", "th[col]:B"]]);
  assert.deepEqual((await table(page, "html")).body, [["td:<b>bold</b>"]]);
  assert.equal(await page.evaluate(() => document.querySelector("#html b")), null);
  await page.close();
});

test("peak-csv.js: a file is fetched (byte order mark and CRLF), the link replaced; a missing one keeps its link", async () => {
  const page = await open();
  await page.waitForSelector("#file > table");
  assert.deepEqual(await table(page, "file"), { head: [["th[col]:Plan", "th[col]:Price"]], body: [["td:Basic", "td:9.00"], ["td:Pro", "td:129.00"]], pre: false });
  await page.waitForSelector("#missing[data-peak-csv-error]");
  assert.ok(await page.evaluate(() => !!document.getElementById("missing-link")), "the link stays");
  await page.close();
});

test("peak-csv.js: group rows, yes/no marks with their labels, data-peak-label from the header row", async () => {
  const page = await open();
  const cells = (id) =>
    page.evaluate((id) =>
      [...document.querySelectorAll(`#${id} tbody tr`)].map((tr) =>
        [...tr.children].map((c) => {
          const icon = c.querySelector(".peak-icon");
          const what = icon ? `${icon.className}(${icon.getAttribute("role")}:${icon.getAttribute("aria-label")})` : c.textContent;
          return `${c.tagName.toLowerCase()}${c.scope ? `[${c.scope}]` : ""}${c.colSpan > 1 ? `*${c.colSpan}` : ""}${c.dataset.peakLabel ? `{${c.dataset.peakLabel}}` : ""}:${what}`;
        }),
      ),
    id);
  assert.deepEqual(await cells("compare"), [
    ["th[rowgroup]*4:Sharing"],
    ["th[row]:Links", "td{Basic}:peak-icon check(img:Ja)", "td{Pro}:peak-icon check(img:Ja)", "td{Note}:"],
    ["th[row]:Passwords", "td{Basic}:peak-icon minus(img:Nein)", "td{Pro}:peak-icon check(img:Ja)", "td{Note}:maybe"],
    ["th[rowgroup]*4:Support"],
    ["th[row]:Phone", "td{Basic}:peak-icon minus(img:Nein)", "td{Pro}:peak-icon check(img:Ja)", "td{Note}:"],
  ]);
  // Without the options the same CSV keeps its words and empty rows; the labels come anyway
  assert.deepEqual((await cells("pasted"))[0], ["td{Plan}:Basic", "td{Price}:9.00", "td{Note}:Small, simple"]);
  // A table in the page: labels from the header's last row, colspan counted, a label of its own kept
  assert.deepEqual(await cells("labelled"), [
    ["th[row]:9:00", "td{Talk}:Opening", "td{Where}:Hall"],
    ["th[rowgroup]*3:Afternoon"],
    ["td*2{Time}:Lunch", "td{Room}:Foyer"],
  ]);
  // Stacked on a phone: each value shows its label above it
  await page.setViewportSize({ width: 390, height: 800 });
  const before = await page.evaluate(() => getComputedStyle(document.querySelector("#compare tbody tr:nth-child(2) td"), "::before").content);
  assert.equal(before, '"Basic"');
  // An empty cell would be a label without a value (B153); in a wide table it holds its column
  const empty = () => page.evaluate(() => getComputedStyle(document.querySelector("#compare tbody tr:nth-child(2) td:last-child")).display);
  assert.equal(await empty(), "none");
  await page.setViewportSize({ width: 1280, height: 800 });
  assert.equal(await empty(), "table-cell");
  await page.close();
});
