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
 *   data-peak-csv-groups      a row with only its first field filled is a group label: one
 *                             <th scope="rowgroup"> across the row
 *   data-peak-csv-marks       yes/no fields become marks (.peak-icon.check, .minus): yes, y, true,
 *                             x, ✓, ✔ and no, n, false, -, –, —, ✗, ✕ (any case), and the words of
 *                             data-peak-csv-yes / data-peak-csv-no, which also label the marks
 *                             for screen readers ("Yes", "No" by default)
 * Body cells get data-peak-label from the header row, for .peak-table.stacked on narrow screens. A
 * table written in the page (HTML, Markdown) gets those labels too: data-peak-labels on its
 * .peak-table (the header's last row, colspan counted).
 * Quoted fields ("a, b", "say ""hi""", line breaks) follow RFC 4180; unquoted fields are trimmed.
 * A file must be UTF-8 (a byte order mark is skipped) and on the same site, or allow CORS (a
 * published Google Sheet does). If it can't be loaded the link stays and the element gets
 * data-peak-csv-error. The cells are text, never HTML.
 */
import { each } from "./lib/each.js";

(() => {
  // Once per page, also when the script comes twice (on its own and in peak.js): its handlers
  // would run twice (a sidebar toggled open and shut again by one click)
  const once = Symbol.for("@instacks/peak/csv");
  if (globalThis[once]) return;
  globalThis[once] = true;
  const guess = (text) => {
    // The first line with something in it, without its quoted fields (they may hold line breaks)
    const line = text.replace(/"[^"]*"/g, "\"\"").replace(/^\s*[\r\n]/, "").split(/[\r\n]/, 1)[0];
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

  // The words a yes/no field may hold, besides the ones its labels name
  const yes = ["yes", "y", "true", "x", "✓", "✔"];
  const no = ["no", "n", "false", "-", "–", "—", "✗", "✕"];

  const build = (rows, options) => {
    const table = document.createElement("table");
    const width = Math.max(...rows.map((r) => r.length));
    const labels = options.header ? rows[0] : [];
    const cell = (tag, text, scope) => {
      const el = document.createElement(tag);
      el.textContent = text ?? "";
      if (scope) el.scope = scope;
      return el;
    };
    const mark = (td, text) => {
      const word = (text ?? "").trim().toLowerCase();
      const kind = yes.includes(word) || word === options.yes.toLowerCase() ? "check" : no.includes(word) || word === options.no.toLowerCase() ? "minus" : "";
      if (!kind) return;
      const icon = document.createElement("span");
      icon.className = `peak-icon ${kind}`;
      icon.setAttribute("role", "img");
      icon.setAttribute("aria-label", kind === "check" ? options.yes : options.no);
      td.replaceChildren(icon);
    };
    if (options.header) {
      const tr = table.createTHead().insertRow();
      for (let i = 0; i < width; i++) tr.append(cell("th", rows[0][i], "col"));
    }
    const body = table.createTBody();
    for (const r of options.header ? rows.slice(1) : rows) {
      const tr = body.insertRow();
      if (options.groups && width > 1 && r[0] && r.slice(1).every((f) => f === "")) {
        const th = cell("th", r[0], "rowgroup");
        th.colSpan = width;
        tr.append(th);
        continue;
      }
      for (let i = 0; i < width; i++) {
        if (i === 0 && options.rowHeaders) {
          tr.append(cell("th", r[i], "row"));
          continue;
        }
        const td = cell("td", r[i]);
        if (labels[i]) td.dataset.peakLabel = labels[i];
        if (options.marks) mark(td, r[i]);
        tr.append(td);
      }
    }
    return table;
  };

  // Labels for a table that is already in the page: each body cell gets the text of the header
  // cell above it (the header's last row; a colspan covers as many columns)
  const label = (table) => {
    const head = table.tHead?.rows;
    if (!head?.length) return;
    const names = [];
    for (const th of head[head.length - 1].cells) {
      for (let n = 0; n < th.colSpan; n++) names.push(th.textContent.trim());
    }
    for (const body of table.tBodies) {
      for (const tr of body.rows) {
        let column = 0;
        for (const c of tr.cells) {
          if (c.tagName === "TD" && names[column] && !c.hasAttribute("data-peak-label")) c.dataset.peakLabel = names[column];
          column += c.colSpan;
        }
      }
    }
  };

  const render = (el, text) => {
    text = text.replace(/^﻿/, "");
    const option = el.dataset.peakCsvDelimiter;
    const rows = parse(text, option === "tab" ? "\t" : option || guess(text));
    if (!rows.length) return;
    const table = build(rows, {
      header: el.dataset.peakCsvHeader !== "none",
      rowHeaders: el.hasAttribute("data-peak-csv-row-headers"),
      groups: el.hasAttribute("data-peak-csv-groups"),
      marks: el.hasAttribute("data-peak-csv-marks"),
      yes: el.dataset.peakCsvYes || "Yes",
      no: el.dataset.peakCsvNo || "No",
    });
    const fallback = el.querySelector(":scope > pre, :scope > a");
    if (fallback) fallback.replaceWith(table);
    else el.append(table);
    el.removeAttribute("data-peak-csv-error");
  };

  each("[data-peak-labels]", (el) => {
    for (const table of el.matches("table") ? [el] : el.querySelectorAll("table")) label(table);
  });
  each("[data-peak-csv]", (el) => {
    // Its table is there already: a copy of the page as it was (a cache of a page loader)
    if (el.querySelector(":scope > table")) return;
    const url = el.dataset.peakCsv;
    if (!url) {
      const pre = el.querySelector(":scope > pre");
      if (pre) render(el, pre.textContent);
      return;
    }
    fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(response.status);
        return response.text();
      })
      .then((text) => render(el, text))
      .catch(() => el.setAttribute("data-peak-csv-error", ""));
  });
})();
