/*!
 * peak-csv.js: a table from CSV (docs: site/pages/elements.html#csv), for a page builder whose
 * editor has no table, or data kept in a spreadsheet. Load it anywhere on the page (defer is fine).
 *
 *   <div class="peak-table" data-peak-csv><pre>Plan,Price
 *   Basic,9.00</pre></div>                          CSV in the page
 *   <div class="peak-table" data-peak-csv="prices.csv"><a href="prices.csv">Prices (CSV)</a></div>
 *
 * The table takes the place of the <pre> or the link; without the script they stay (the text, a
 * link to the file). Options on the same element:
 *   data-peak-csv-delimiter   ",", ";" or "tab"; by default the one the first line has most of
 *                             (a tie between "," and ";" goes to ";": decimal commas)
 *   data-peak-csv-header      "none": no header row (by default the first row is the header)
 *   data-peak-csv-row-headers the first column as row headers (<th scope="row">)
 * Quoted fields ("a, b", "say ""hi""", line breaks) follow RFC 4180; unquoted fields are trimmed.
 * A file must be UTF-8 (a byte order mark is skipped) and on the same site, or allow CORS (a
 * published Google Sheet does). If it can't be loaded the link stays and the element gets
 * data-peak-csv-error. The cells are text, never HTML.
 */
(() => {
  // Once per page, also when the script comes twice (on its own and in peak.js): its handlers
  // would run twice (a sidebar toggled open and shut again by one click)
  const once = Symbol.for("@instacks/peak/csv");
  if (globalThis[once]) return;
  globalThis[once] = true;
  const guess = (text) => {
    const line = text.slice(0, text.search(/\r|\n/) >>> 0).replace(/"[^"]*"/g, "");
    const count = (c) => line.split(c).length - 1;
    // A tie goes to ";" (a spreadsheet saved with decimal commas): "Äpfel;1,50"
    return [";", "\t"].reduce((best, c) => (count(c) > 0 && count(c) >= count(best) ? c : best), ",");
  };

  const parse = (text, delimiter) => {
    const rows = [];
    let row = [];
    let field = "";
    let quoted = false;
    let wasQuoted = false;
    const end = () => {
      row.push(wasQuoted ? field : field.trim());
      field = "";
      wasQuoted = false;
    };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c !== '"') field += c;
        else if (text[i + 1] === '"') field += text[i++];
        else quoted = false;
      } else if (c === '"' && field.trim() === "") {
        quoted = wasQuoted = true;
        field = "";
      } else if (c === delimiter) end();
      else if (c === "\n" || c === "\r") {
        end();
        rows.push(row);
        row = [];
        if (c === "\r" && text[i + 1] === "\n") i++;
      } else field += c;
    }
    if (field !== "" || wasQuoted || row.length) {
      end();
      rows.push(row);
    }
    return rows.filter((r) => r.some((f) => f !== ""));
  };

  const build = (rows, header, rowHeaders) => {
    const table = document.createElement("table");
    const width = Math.max(...rows.map((r) => r.length));
    const cell = (tag, text, scope) => {
      const el = document.createElement(tag);
      el.textContent = text ?? "";
      if (scope) el.scope = scope;
      return el;
    };
    if (header) {
      const tr = table.createTHead().insertRow();
      for (let i = 0; i < width; i++) tr.append(cell("th", rows[0][i], "col"));
    }
    const body = table.createTBody();
    for (const r of header ? rows.slice(1) : rows) {
      const tr = body.insertRow();
      for (let i = 0; i < width; i++) tr.append(i === 0 && rowHeaders ? cell("th", r[i], "row") : cell("td", r[i]));
    }
    return table;
  };

  const render = (el, text) => {
    text = text.replace(/^﻿/, "");
    const option = el.dataset.peakCsvDelimiter;
    const rows = parse(text, option === "tab" ? "\t" : option || guess(text));
    if (!rows.length) return;
    const table = build(rows, el.dataset.peakCsvHeader !== "none", el.hasAttribute("data-peak-csv-row-headers"));
    const fallback = el.querySelector(":scope > pre, :scope > a");
    if (fallback) fallback.replaceWith(table);
    else el.append(table);
    el.removeAttribute("data-peak-csv-error");
  };

  const start = () => {
    for (const el of document.querySelectorAll("[data-peak-csv]")) {
      const url = el.dataset.peakCsv;
      if (!url) {
        const pre = el.querySelector(":scope > pre");
        if (pre) render(el, pre.textContent);
        continue;
      }
      fetch(url)
        .then((response) => {
          if (!response.ok) throw new Error(response.status);
          return response.text();
        })
        .then((text) => render(el, text))
        .catch(() => el.setAttribute("data-peak-csv-error", ""));
    }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
