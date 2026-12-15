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
