// Builds the documentation site (site/ → _site/) for GitHub Pages. No dependencies: the pages are
// plain HTML with a small front matter block, styled by Peak itself (dist/peak.min.css, so run
// `npm run build` first).
//
//   node scripts/docs.mjs [--out <dir>]
//
// Custom elements in the page sources, expanded at build time:
//   <peak-example [preview-class="…"] [preview-style="…"] [code="hidden"] [layout="split"]>HTML</peak-example>
//       a live preview of the HTML plus its source, highlighted, with a copy button (split: side
//       by side on wide screens)
//   <peak-code lang="html|css|js|bash">text</peak-code>
//       a code block; the text is escaped here, so it's written as is
//   <peak-inputs [group="Color"]></peak-inputs>
//       the --peak-* inputs from tokens.json as a table (all groups, or one)
//   <peak-swatches names="--peak-bg --peak-surface …"></peak-swatches>
//       live color swatches of tokens
//   <peak-customizer></peak-customizer>
//       the controls of the theme customizer, generated from tokens.json (site/assets/docs.js)
//   <peak-classes></peak-classes>
//       the class reference from classes.json: per group an h2 and a table of its classes (each row
//       has the class as its id), then Peak's data attributes and commands
//   <peak-examples></peak-examples>
//       the gallery of site/examples/*.html: per example an h2, its description, a live preview in
//       an iframe, links to the full page and its source, the docs pages it uses (front matter
//       `uses`) and its theme (the contents of its <style data-peak-theme>)
//   <peak-facts></peak-facts>
//       Peak in numbers (inputs, classes, gzipped size, dependencies), counted at build time
//   <peak-showcase></peak-showcase>
//       a card per example site: a live thumbnail of its first page, the site's name and the start of
//       the page's description. Its other pages are in the gallery, linked below the cards
// Front matter `group: Legal` (the imprint and the privacy policy) keeps a page out of the page list,
// the pager, llms.txt and llms-full.txt; every footer links to them.
// Front matter `layout: home` gives a page the home layout: full width, no page list, table of
// contents, page header or pager (its body brings its own h1), and a footer with link columns.
// h2 and h3 outside examples get an id (from their text) and a .peak-anchor link; the h2s make
// the page's table of contents.
//
// For search engines the site gets sitemap.xml (every docs page, the legal pages and the examples,
// at their absolute addresses; the home page as the site's root) and a robots.txt that names it.
//
// For language models and other tools the site also gets llms.txt (llmstxt.org: the pages, linked
// and described, by sidebar group), llms-full.txt (every page as Markdown, examples as code),
// tokens.json and classes.json (copies of the package's), and a schema.org SoftwareSourceCode
// block (JSON-LD) in the introduction's <head>.
//
// site/examples/*.html are complete documents (front matter, then doctype, head and body), styled
// by Peak alone: they're copied to _site/examples/ with the front matter stripped and the
// customizer's theme script added to <head>, and never get docs.css or docs.js.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync, rmSync, existsSync } from "node:fs";
import { gzipSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argOut = process.argv.indexOf("--out");
const out = path.resolve(argOut > 0 ? process.argv[argOut + 1] : path.join(root, "_site"));
const read = (...p) => readFileSync(path.join(root, ...p), "utf8");

const pkg = JSON.parse(read("package.json"));
const tokens = JSON.parse(read("tokens.json"));
const classes = JSON.parse(read("classes.json"));
const repoUrl = "https://github.com/instacks/peak";
// Absolute addresses (llms.txt, JSON-LD): the docs site is the package's homepage
const siteUrl = pkg.homepage.endsWith("/") ? pkg.homepage : `${pkg.homepage}/`;
// Site search (Siteweiser): one script per page sets up every [data-siteweiser-search] box, in
// its own shadow DOM. The key is the site's public one; it is sent with every query.
const SEARCH_SCRIPT = `<script src="https://api.siteweiser.com/widget/search.js" data-site="pk_dsum6dvfxkey4z1ddkgnajyn" defer></script>`;
const searchBox = (where) => `<div class="docs-search docs-search-${where}" data-siteweiser-search data-mode="dropdown"></div>`;

// Sidebar groups, in order. A page's `group` must be one of these.
const GROUPS = ["Getting started", "About", "Foundations", "Layout", "Components", "Examples", "Reference"];
// Pages outside the page list, linked from every footer instead
const LEGAL = "Legal";
const legalLinks = `<a href="imprint.html">Imprint</a> · <a href="privacy.html">Privacy</a>`;

// A theme saved by the customizer, applied before the first paint (docs pages and examples)
const THEME_SCRIPT =
  `<script>/* A theme saved by the customizer, before the first paint */try{const t=JSON.parse(localStorage.getItem("peak-docs-theme")||"{}");for(const k in t)if(k.startsWith("--peak-"))document.documentElement.style.setProperty(k,t[k])}catch{}</script>`;

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const slug = (s) =>
  s
    .replace(/<[^>]*>/g, "")
    .replace(/&[a-z]+;/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

// Strip the indentation the source lines share, and leading/trailing blank lines
function dedent(text) {
  const lines = text.replace(/\t/g, "  ").split("\n");
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines.at(-1).trim()) lines.pop();
  const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
  return lines.map((l) => l.slice(indent)).join("\n");
}

function attrs(source) {
  const result = {};
  for (const m of source.matchAll(/([\w-]+)(?:\s*=\s*"([^"]*)")?/g)) result[m[1]] = m[2] ?? "";
  return result;
}

// ---------------------------------------------------------------------------------------------
// Syntax highlighting (build time, a few token classes; docs.css colors them)
// ---------------------------------------------------------------------------------------------

const span = (cls, text) => `<span class="tok-${cls}">${text}</span>`;

function highlightHtml(src) {
  const tag = /<!--[\s\S]*?-->|<\/?[a-zA-Z][\w-]*(?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*\s*\/?>/g;
  let html = "";
  let last = 0;
  for (const m of src.matchAll(tag)) {
    html += esc(src.slice(last, m.index));
    if (m[0].startsWith("<!--")) {
      html += span("c", esc(m[0]));
    } else {
      const [, open, name, rest, close] = m[0].match(/^(<\/?)([\w-]+)([\s\S]*?)(\/?>)$/);
      const attrsHtml = rest.replace(
        /([^\s=]+)(\s*=\s*)?("[^"]*"|'[^']*'|[^\s>]+)?|(\s+)/g,
        (all, n, eq, value, space) => {
          if (space) return space;
          return span("a", esc(n)) + (eq ? esc(eq) : "") + (value ? span("s", esc(value)) : "");
        },
      );
      html += esc(open) + span("t", name) + attrsHtml + esc(close);
    }
    last = m.index + m[0].length;
  }
  return html + esc(src.slice(last));
}

function highlightCss(src) {
  return src
    .split(/(\/\*[\s\S]*?\*\/)/)
    .map((part, i) => {
      if (i % 2) return span("c", esc(part));
      return part
        .split("\n")
        .map((line) => {
          const decl = line.match(/^(\s*)(--?[\w-]+|[a-z-]+)(\s*:\s*)(.*?)(;?)(\s*)$/);
          if (decl && !line.trimEnd().endsWith("{") && !line.trimEnd().endsWith(",")) {
            const [, indent, prop, colon, value, semi, tail] = decl;
            return indent + span("p", esc(prop)) + esc(colon) + span("v", esc(value)) + semi + tail;
          }
          const at = line.match(/^(\s*)(@[\w-]+)(.*)$/);
          if (at) return at[1] + span("t", esc(at[2])) + esc(at[3]);
          if (/[{,]\s*$/.test(line)) {
            const m = line.match(/^(\s*)(.*?)(\s*[{,]\s*)$/);
            return m[1] + span("sel", esc(m[2])) + esc(m[3]);
          }
          return esc(line);
        })
        .join("\n");
    })
    .join("");
}

function highlightJs(src) {
  const re = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|\b(const|let|var|function|return|if|else|for|of|new|import|from|export|await|async|true|false|null)\b/g;
  let html = "";
  let last = 0;
  for (const m of src.matchAll(re)) {
    html += esc(src.slice(last, m.index));
    html += m[1] ? span("c", esc(m[1])) : m[2] ? span("s", esc(m[2])) : span("t", m[3]);
    last = m.index + m[0].length;
  }
  return html + esc(src.slice(last));
}

function highlightBash(src) {
  return src
    .split("\n")
    .map((line) => (line.trimStart().startsWith("#") ? span("c", esc(line)) : esc(line).replace(/(\s#.*)$/, (c) => span("c", c))))
    .join("\n");
}

const highlighters = { html: highlightHtml, css: highlightCss, js: highlightJs, bash: highlightBash };

function codeBlock(text, lang = "html") {
  const highlighted = (highlighters[lang] ?? esc)(text);
  return (
    `<div class="docs-code" data-lang="${lang}">` +
    // Peak's peak-copy.js adds the copy button
    `<pre data-peak-copy><code class="language-${lang}">${highlighted}</code></pre></div>`
  );
}

// ---------------------------------------------------------------------------------------------
// Generated content: token tables, swatches and the customizer
// ---------------------------------------------------------------------------------------------

function formatValue(def, value) {
  if (value === null || value === undefined) return null;
  if (def.type === "length") return `${value}${def.unit}`;
  if (def.type === "time") return `${value}${def.unit}`;
  return String(value);
}

function range(def) {
  if (def.type === "color") return "any color";
  if (def.type === "flag") return "0 or 1";
  if (def.options || def.optionsFrom) {
    const options = def.options ?? tokens.groups.flatMap((g) => Object.entries(g.tokens)).find(([k]) => k === def.optionsFrom)[1].options;
    return options.map((o, i) => (i === 0 && def.firstOptionTitle ? def.firstOptionTitle : o.title)).join(", ");
  }
  const unit = def.type === "length" || def.type === "time" ? def.unit : "";
  return `${def.min}–${def.max}${unit}`;
}

// Inline code spans from the backticks in tokens.json docs
const inline = (text) => esc(text).replace(/`([^`]+)`/g, "<code>$1</code>");

function inputsTable(groupTitle) {
  const groups = tokens.groups.filter((g) => !groupTitle || g.title === groupTitle);
  if (!groups.length) throw new Error(`<peak-inputs group="${groupTitle}">: no such group in tokens.json`);
  return groups
    .map((g) => {
      const rows = Object.entries(g.tokens)
        .map(([name, def]) => {
          const value = formatValue(def, def.default);
          return (
            `<tr><td><code>--peak-${name}</code></td>` +
            `<td>${value === null ? "<small>unset</small>" : `<code>${esc(value)}</code>`}</td>` +
            `<td><small>${esc(range(def))}</small></td>` +
            `<td><strong>${esc(def.label)}.</strong> ${inline(def.doc ?? "")}</td></tr>`
          );
        })
        .join("\n");
      const heading = groupTitle ? "" : `<h3 id="inputs-${slug(g.title)}">${esc(g.title)}</h3>\n`;
      return (
        heading +
        `<div class="overflow-auto docs-table"><table class="striped"><thead><tr>` +
        `<th scope="col">Input</th><th scope="col">Default</th><th scope="col">Range</th><th scope="col">Description</th>` +
        `</tr></thead><tbody>\n${rows}\n</tbody></table></div>`
      );
    })
    .join("\n");
}

// The class reference (classes.json). `hold` keeps the tables out of the heading pass; the h2s go
// through it, so they get anchors and make the table of contents.
function classReference(pages, hold) {
  const pageTitle = (docs) => {
    const file = docs.split("#")[0];
    const page = pages.find((p) => p.file === file);
    if (!page) throw new Error(`classes.json: "${docs}" is no docs page`);
    return page.title;
  };
  const details = (e) => {
    const parts = [];
    const list = (title, obj, name) =>
      parts.push(
        `<p class="peak-mb-0"><small><strong>${title}</strong></small></p><ul>` +
          Object.entries(obj)
            .map(([k, v]) => `<li><small><code>${esc(name(k))}</code> ${inline(v)}</small></li>`)
            .join("") +
          `</ul>`,
      );
    if (e.modifiers) list("Modifiers", e.modifiers, (m) => `.${m}`);
    if (e.attributes) list("Attributes", e.attributes, (a) => a);
    if (e.knobs) parts.push(`<p class="peak-mb-0"><small><strong>Knobs</strong> ${e.knobs.map((k) => `<code>${esc(k)}</code>`).join(", ")}</small></p>`);
    if (e.script) parts.push(`<p class="peak-mb-0"><small><strong>Script</strong> <code>${esc(e.script)}</code> or <code>peak.js</code></small></p>`);
    return parts.join("");
  };
  const table = (head, rows) =>
    `<div class="overflow-auto docs-table docs-classes"><table class="striped"><thead><tr>` +
    `<th scope="col">${head}</th><th scope="col">Description</th>` +
    `</tr></thead><tbody>\n${rows.join("\n")}\n</tbody></table></div>`;
  const row = (id, name, e, on) =>
    `<tr id="${id}"><th scope="row"><code>${esc(name)}</code>${on ? `<br><small>on <code>${esc(on)}</code></small>` : ""}</th>` +
    `<td><p class="peak-mb-0">${inline(e.summary)} <a href="${e.docs}">${esc(pageTitle(e.docs))}</a></p>${details(e)}</td></tr>`;
  const groups = classes.groups.map(
    (g) =>
      `<h2>${esc(g.title)}</h2>\n` +
      hold(`<p>${inline(g.doc)}</p>\n` + table("Class", Object.entries(g.classes).map(([c, e]) => row(c, `.${c}`, e, e.on)))),
  );
  const attributes =
    `<h2>Data attributes</h2>\n` +
    hold(`<p>Attributes Peak reads on any element; those of a single class are in its row above.</p>\n` +
      table("Attribute", Object.entries(classes.attributes).map(([a, e]) => row(a, a, e)))) +
    `\n<h2>Commands</h2>\n` +
    hold(`<p>Values of a button's <code>command</code> attribute, with <code>commandfor</code> naming the element: Peak's own, after the browser's (<code>show-modal</code>, <code>close</code>…).</p>\n` +
      table("Command", Object.entries(classes.commands).map(([c, e]) => row(`command${c}`, c, e))));
  return [...groups, attributes].join("\n");
}

function swatches(names) {
  return (
    `<ul class="docs-swatches">` +
    names
      .split(/\s+/)
      .filter(Boolean)
      .map((n) => `<li><span class="docs-swatch" style="background: var(${n})"></span><code>${esc(n)}</code></li>`)
      .join("") +
    `</ul>`
  );
}

// The customizer's form; docs.js wires it up. Each control carries the token name and how to
// write its value.
function customizer() {
  const controls = tokens.groups
    .map((g, gi) => {
      const fields = Object.entries(g.tokens)
        .map(([name, def]) => {
          const id = `c-${name}`;
          // Unset by default: a checkbox sets it. Selects have an "unset" option of their own.
          const optional = def.default === null && !(def.options || def.optionsFrom);
          const start = def.default ?? def.start;
          const data = `data-token="--peak-${name}" data-type="${def.type}" data-unit="${esc(def.unit ?? "")}"`;
          const help = `<small id="${id}-help">${inline(def.doc ?? "")}</small>`;
          let control;
          if (def.type === "color") {
            control = `<input type="color" id="${id}" value="${esc((start ?? "#000000").toLowerCase())}" ${data} aria-describedby="${id}-help">`;
          } else if (def.type === "flag") {
            return (
              `<div class="docs-field"><label><input type="checkbox" role="switch" id="${id}" ${data} aria-describedby="${id}-help"> ${esc(def.label)}</label>${help}</div>`
            );
          } else if (def.options || def.optionsFrom) {
            const options =
              def.options ?? tokens.groups.flatMap((x) => Object.entries(x.tokens)).find(([k]) => k === def.optionsFrom)[1].options;
            control =
              `<select id="${id}" ${data} aria-describedby="${id}-help">` +
              options
                .map((o, i) => {
                  const title = i === 0 && def.firstOptionTitle ? def.firstOptionTitle : o.title;
                  const selected = (def.default ?? "") === o.value ? " selected" : "";
                  return `<option value="${esc(o.value)}"${selected}>${esc(title)}</option>`;
                })
                .join("") +
              `</select>`;
          } else {
            const unit = def.type === "length" || def.type === "time" ? def.unit : (def.units ?? "");
            control =
              `<div class="docs-range"><input type="range" id="${id}" min="${def.min}" max="${def.max}" step="${def.step}" value="${start}" ${data} aria-describedby="${id}-help">` +
              `<output for="${id}">${start}${esc(unit)}</output></div>`;
          }
          const label = `<label for="${id}">${esc(def.label)}</label>`;
          const toggle = optional
            ? `<label class="docs-toggle"><input type="checkbox" data-enables="${id}"> ${esc(def.toggle ?? "Set")}</label>`
            : "";
          return `<div class="docs-field${optional ? " is-optional" : ""}">${toggle}${label}${control}${help}</div>`;
        })
        .join("\n");
      return `<details name="customizer"${gi === 1 ? " open" : ""}><summary>${esc(g.title)}</summary>\n${fields}\n</details>`;
    })
    .join("\n");
  return `<form class="docs-customizer" id="customizer">${controls}</form>`;
}

// ---------------------------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------------------------

function frontMatter(source, file) {
  const m = source.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) throw new Error(`${file}: missing front matter`);
  const meta = Object.fromEntries(
    m[1].split("\n").map((line) => {
      const i = line.indexOf(":");
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
    }),
  );
  return { ...meta, order: Number(meta.order ?? 0), body: source.slice(m[0].length) };
}

function parsePage(file) {
  const page = { file, ...frontMatter(read("site", "pages", file), file) };
  if (!GROUPS.includes(page.group) && page.group !== LEGAL) throw new Error(`${file}: unknown group "${page.group}"`);
  return page;
}

// ---------------------------------------------------------------------------------------------
// Examples: whole pages built with Peak (site/examples/)
// ---------------------------------------------------------------------------------------------

function parseExample(file) {
  const name = `examples/${file}`;
  const example = { file, ...frontMatter(read("site", "examples", file), name) };
  for (const key of ["title", "description"]) if (!example[key]) throw new Error(`${name}: no ${key} in the front matter`);
  if (!/^<!doctype html>/i.test(example.body)) throw new Error(`${name}: not a complete document`);
  if (/docs\.(css|js)/.test(example.body)) throw new Error(`${name}: examples are styled by Peak alone, no docs.css or docs.js`);
  const themes = [...example.body.matchAll(/<style data-peak-theme>([\s\S]*?)<\/style>/g)];
  if (themes.length !== 1) throw new Error(`${name}: needs exactly one <style data-peak-theme>`);
  // Inline styles may only set Peak's knobs (--peak-grid-min…), as a user would, and a
  // background image (.peak-backdrop's picture is content, set where the element is)
  const custom = [...example.body.matchAll(/\sstyle="([^"]*)"/g)]
    .flatMap((m) => m[1].replaceAll("&quot;", '"').split(";"))
    .filter((d) => d.trim() && !/^\s*(--peak-[\w-]+|background-image)\s*:/.test(d));
  if ((example.body.match(/<style\b/g) ?? []).length !== 1 || custom.length) {
    throw new Error(`${name}: no CSS besides <style data-peak-theme> and --peak-* knobs (a gap in Peak goes in docs/PLAN.md)`);
  }
  example.theme = dedent(themes[0][1]);
  example.uses = (example.uses ?? "").split(/\s+/).filter(Boolean);
  return example;
}

function renderExample(example) {
  if (!/<\/head>/i.test(example.body)) throw new Error(`examples/${example.file}: no </head>`);
  return example.body.replace(/<\/head>/i, `${THEME_SCRIPT}\n</head>`);
}

// The site an example belongs to: front matter `site`, or its title up to a colon ("Club: team").
// The gallery gives each site one h2, the first page's, named after the site in the table of
// contents; the site's other pages get h3s, so the table of contents lists sites, not pages.
const siteOf = (x) => x.site ?? x.title.split(":")[0].trim();

// The gallery; `hold` keeps the generated markup out of the heading pass, the headings go through it
function gallery(examples, pages, hold) {
  const sites = new Set();
  return examples
    .map((x) => {
      const site = siteOf(x);
      const first = !sites.has(site);
      sites.add(site);
      const heading = first ? `<h2 data-toc="${esc(site)}">${esc(x.title)}</h2>` : `<h3>${esc(x.title)}</h3>`;
      const href = `examples/${x.file}`;
      const uses = x.uses
        .map((file) => {
          const page = pages.find((p) => p.file === file);
          if (!page) throw new Error(`examples/${x.file}: uses "${file}", which is no docs page`);
          return `<a href="${file}">${esc(page.title)}</a>`;
        })
        .join(", ");
      return (
        `${heading}\n` +
        hold(
          `<p>${esc(x.description)}</p>\n` +
            `<div class="docs-frame"><iframe src="${href}" loading="lazy" title="${esc(x.title)} (example)"></iframe></div>\n` +
            `<div class="peak-cluster docs-frame-actions"><a href="${href}" role="button">Open full page</a>` +
            `<a href="${repoUrl}/blob/main/site/examples/${x.file}" role="button" class="secondary outline">View source</a></div>\n` +
            (uses ? `<p><small>Built with: ${uses}</small></p>\n` : "") +
            `<p><small>Its theme:</small></p>\n${codeBlock(x.theme, "css")}`,
        )
      );
    })
    .join("\n");
}

// Peak in numbers, counted from the package so the home page never goes stale
function facts() {
  const inputs = tokens.groups.reduce((n, g) => n + Object.keys(g.tokens).length, 0);
  const classCount = classes.groups.reduce((n, g) => n + Object.keys(g.classes).length, 0);
  const kb = (file) => Math.round(gzipSync(readFileSync(path.join(root, "dist", file))).length / 1024);
  return [
    ["Inputs", String(inputs)],
    ["Classes", String(classCount)],
    ["Gzipped", `${kb("peak.min.css")} kB`],
    ["Dependencies", "0"],
  ];
}

const factsHtml = () =>
  `<dl class="peak-stats docs-facts">${facts()
    .map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`)
    .join("")}</dl>`;

// The start of an example's description: "A marketing page for an invented note-taking product"
const shortDescription = (x) => x.description.split(/[:.]/)[0];

// Thumbnails are the real pages in iframes, drawn at desktop width and scaled down (docs.css);
// the card's link is the only way in, so the frame is out of the tab order and the a11y tree
function showcase(examples) {
  const first = examples.filter((x, i) => examples.findIndex((y) => siteOf(y) === siteOf(x)) === i);
  return (
    `<div class="peak-grid-auto docs-showcase" style="--peak-grid-min: 18rem">` +
    first
      .map(
        (x) =>
          `<article class="peak-lift">` +
          `<div class="docs-thumb" aria-hidden="true"><iframe src="examples/${x.file}" loading="lazy" tabindex="-1" title="${esc(x.title)} (preview)"></iframe></div>` +
          `<h3><a class="peak-card-link contrast" href="examples/${x.file}">${esc(siteOf(x))}</a></h3>` +
          `<p>${esc(shortDescription(x))}.</p></article>`,
      )
      .join("") +
    `</div>\n<p class="peak-text-center"><a href="examples.html" role="button" class="secondary outline">See all ${examples.length} example pages</a></p>`
  );
}

function renderBody(page, pages, examples) {
  // Examples and code first, kept out of the heading pass by placeholders
  const held = [];
  const hold = (html) => `\u0000${held.push(html) - 1}\u0000`;

  let body = page.body
    .replace(/<peak-example([^>]*)>([\s\S]*?)<\/peak-example>/g, (all, attrSource, inner) => {
      const a = attrs(attrSource);
      const code = dedent(inner);
      const preview =
        `<div class="docs-preview${a["preview-class"] ? ` ${a["preview-class"]}` : ""}"` +
        `${a["preview-style"] ? ` style="${a["preview-style"]}"` : ""}>\n${code}\n</div>`;
      return hold(`<div class="docs-example${a.layout === "split" ? " split" : ""}">${preview}${a.code === "hidden" ? "" : codeBlock(code, "html")}</div>`);
    })
    .replace(/<peak-code(?:\s+lang="(\w+)")?>([\s\S]*?)<\/peak-code>/g, (all, lang, inner) =>
      hold(codeBlock(dedent(inner), lang ?? "html")),
    )
    .replace(/<peak-inputs(?:\s+group="([^"]*)")?><\/peak-inputs>/g, (all, group) => hold(inputsTable(group)))
    .replace(/<peak-swatches names="([^"]*)"><\/peak-swatches>/g, (all, names) => hold(swatches(names)))
    .replace(/<peak-customizer><\/peak-customizer>/g, () => hold(customizer()))
    .replace(/<peak-classes><\/peak-classes>/g, () => classReference(pages, hold))
    .replace(/<peak-examples><\/peak-examples>/g, () => gallery(examples, pages, hold))
    .replace(/<peak-facts><\/peak-facts>/g, () => hold(factsHtml()))
    .replace(/<peak-showcase><\/peak-showcase>/g, () => hold(showcase(examples)));

  // Headings: ids, anchor links, table of contents
  const toc = [];
  const seen = new Set();
  body = body.replace(/<(h[23])([^>]*)>([\s\S]*?)<\/\1>/g, (all, level, attrSource, text) => {
    let id = attrSource.match(/\bid="([^"]+)"/)?.[1];
    if (!id) {
      id = slug(text);
      attrSource += ` id="${id}"`;
    }
    if (seen.has(id)) throw new Error(`${page.file}: duplicate heading id "${id}"`);
    seen.add(id);
    // data-toc: a shorter name in the table of contents (the example gallery's sites)
    const tocText = attrSource.match(/\sdata-toc="([^"]*)"/)?.[1];
    attrSource = attrSource.replace(/\sdata-toc="[^"]*"/, "");
    if (level === "h2") toc.push({ id, text: tocText ?? text.replace(/<[^>]*>/g, "") });
    // The home page is a landing page: ids, but no # links
    if (page.layout === "home") return `<${level}${attrSource}>${text}</${level}>`;
    return `<${level}${attrSource}>${text} <a class="peak-anchor" href="#${id}" aria-label="Link to this section">#</a></${level}>`;
  });

  body = body.replace(/\u0000(\d+)\u0000/g, (all, i) => held[i]);
  if (body.includes("<peak-")) throw new Error(`${page.file}: unexpanded <peak-…> element`);
  return { body, toc };
}

function sidebarNav(pages, current) {
  return GROUPS.map((group) => {
    const items = pages
      .filter((p) => p.group === group)
      .map((p) => {
        const currentAttr = p.file === current.file ? ' aria-current="page"' : "";
        return `<li><a href="${p.file}"${currentAttr}>${esc(p.title)}</a></li>`;
      })
      .join("");
    return `<p class="docs-nav-group">${esc(group)}</p><ul>${items}</ul>`;
  }).join("\n");
}

// GitHub's mark, from its icon set Octicons (MIT): Lucide has no brand icons
const GITHUB_ICON = `url('data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M10.226 17.284c-2.965-.36-5.054-2.493-5.054-5.256 0-1.123.404-2.336 1.078-3.144-.292-.741-.247-2.314.09-2.965.898-.112 2.111.36 2.83 1.01.853-.269 1.752-.404 2.853-.404 1.1 0 1.999.135 2.807.382.696-.629 1.932-1.1 2.83-.988.315.606.36 2.179.067 2.942.72.854 1.101 2 1.101 3.167 0 2.763-2.089 4.852-5.098 5.234.763.494 1.28 1.572 1.28 2.807v2.336c0 .674.561 1.056 1.235.786 4.066-1.55 7.255-5.615 7.255-10.646C23.5 6.188 18.334 1 11.978 1 5.62 1 .5 6.188.5 12.545c0 4.986 3.167 9.12 7.435 10.669.606.225 1.19-.18 1.19-.786V20.63a2.9 2.9 0 0 1-1.078.224c-1.483 0-2.359-.808-2.987-2.313-.247-.607-.517-.966-1.034-1.033-.27-.023-.359-.135-.359-.27 0-.27.45-.471.898-.471.652 0 1.213.404 1.797 1.235.45.651.921.943 1.483.943.561 0 .92-.202 1.437-.719.382-.381.674-.718.944-.943"/></svg>').replace(/'/g, "%27")}')`;

// The header's links. The one of this page is marked, or Docs on every other page of the page list,
// which Peak shows bold
const HEADER = [["Docs", "getting-started.html"], ["Customize", "customize.html"], ["Examples", "examples.html"]];
function headerLinks(page) {
  const own = HEADER.some(([, file]) => file === page.file);
  const inDocs = !own && page.layout !== "home" && GROUPS.includes(page.group);
  return HEADER.map(([label, file], i) => {
    const current = file === page.file ? ' aria-current="page"' : inDocs && i === 0 ? ' aria-current="true"' : "";
    return `<li class="docs-header-link"><a href="${file}" class="secondary"${current}>${label}</a></li>`;
  }).join("\n");
}

// The home layout: the body is a run of full-width sections; a footer with link columns
function homeMain(body) {
  const column = (id, title, links) =>
    `<nav class="site-footer-nav stacked" aria-labelledby="footer-${id}"><p id="footer-${id}"><strong>${title}</strong></p><ul>` +
    links.map(([href, text]) => `<li><a href="${href}">${text}</a></li>`).join("") +
    `</ul></nav>`;
  return `<main id="content" class="docs-home container" tabindex="-1" style="--peak-section-spacing: clamp(3rem, 7vw, 5rem)">
${body}
</main>
<footer class="site-footer docs-home-footer">
<div class="container">
<div class="peak-grid-auto" style="--peak-grid-min: 9rem">
<div class="docs-home-brand"><p><a class="site-title" href="index.html"><img src="assets/favicon.svg" alt="" width="28" height="28"> Peak CSS</a></p><p><small class="peak-text-muted">Modern CSS for semantic HTML. Version ${esc(pkg.version)}, MIT licensed.</small></p></div>
${column("docs", "Docs", [["getting-started.html", "Getting started"], ["theming.html", "Theming"], ["cards.html", "Components"], ["customize.html", "Customizer"]])}
${column("reference", "Reference", [["tokens.html", "Tokens"], ["classes.html", "Class reference"], ["examples.html", "Examples"], ["accessibility.html", "Accessibility"]])}
${column("project", "Project", [[repoUrl, "GitHub"], [`https://www.npmjs.com/package/${pkg.name}`, "npm"], [`${repoUrl}/releases`, "Releases"], [`${repoUrl}/issues`, "Issues"]])}
${column("about", "About", [["why.html", "Why Peak"], ["vs-pico.html", "Peak vs Pico"], ["vs-bootstrap.html", "Peak vs Bootstrap"], ["vs-tailwind.html", "Peak vs Tailwind"]])}
${column("tools", "For tools", [["llms.txt", "llms.txt"], ["llms-full.txt", "llms-full.txt"], ["tokens.json", "tokens.json"], ["classes.json", "classes.json"]])}
</div>
<p class="site-footer-text">Built on <a href="https://blades.dev/">Blades CSS</a>, a maintained fork of <a href="https://picocss.com/">Pico CSS</a>. This site is styled by Peak itself. ${legalLinks}</p>
</div>
</footer>
`;
}

// Code blocks and wide tables scroll, so they take the keyboard focus (Safari needs the attribute):
// every one in a page that doesn't say so itself. A table is named after the heading it stands under.
function focusable(html) {
  let heading = "";
  return html.replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>|<pre(?![^>]*tabindex)|<div class="overflow-auto[^>]*>/g, (all, title) => {
    if (title !== undefined) heading = title.replace(/<a class="peak-anchor"[\s\S]*?<\/a>/g, "").replace(/<[^>]+>/g, "").trim();
    else if (all === "<pre") return '<pre tabindex="0"';
    else if (!all.includes("tabindex")) return all.replace(/>$/, ` tabindex="0" role="region" aria-label="Table: ${heading.replace(/"/g, "&quot;")}">`);
    return all;
  });
}

function layout(page, pages, { body, toc }) {
  const index = pages.indexOf(page);
  const prev = index > -1 && pages[index - 1];
  const next = index > -1 && pages[index + 1];
  const nav = sidebarNav(pages, page);
  const pager = [
    prev ? `<article class="docs-pager-prev"><small>Previous</small><a class="peak-card-link" href="${prev.file}">${esc(prev.title)}</a></article>` : "",
    next ? `<article class="docs-pager-next"><small>Next</small><a class="peak-card-link" href="${next.file}">${esc(next.title)}</a></article>` : "",
  ].join("");
  const tocHtml = toc.length && page.toc !== "false"
    ? `<nav class="docs-toc" aria-labelledby="toc-title" data-peak-scrollspy><p id="toc-title">On this page</p><ul>${toc
        .map((t) => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`)
        .join("")}</ul></nav>`
    : "";
  const home = page.layout === "home";
  const title = home ? `Peak CSS · ${page.tagline ?? page.title}` : `${page.title} · Peak CSS`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${esc(title)}</title>
<meta name="description" content="${esc(page.description ?? "")}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(page.description ?? "")}">
<meta property="og:type" content="website">
<meta property="og:url" content="${siteUrl}${page.file}">
<meta property="og:image" content="${siteUrl}assets/peak-og.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(page.description ?? "")}">
<meta name="twitter:image" content="${siteUrl}assets/peak-og.png">
<link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="assets/peak.min.css">
<link rel="stylesheet" href="assets/docs.css">
<script src="assets/peak.min.js"></script>
${THEME_SCRIPT}
<script src="assets/docs.js" defer></script>
${SEARCH_SCRIPT}
${page.file === "index.html" ? jsonLd() : ""}</head>
<body id="top" class="docs" data-page="${page.file.replace(/\.html$/, "")}">
<a class="peak-skip-link" href="#content">Skip to content</a>
<header class="site-header docs-header" data-peak-nav-style="bordered">
<nav class="site-nav container-fluid" aria-label="Site">
<ul>
<li><button type="button" class="docs-menu-button secondary outline" command="show-modal" commandfor="docs-drawer" aria-label="Open the page list"><span class="peak-icon menu" aria-hidden="true"></span></button></li>
<li><a class="site-title" href="index.html"><img src="assets/favicon.svg" alt="" width="28" height="28"> Peak</a><small class="docs-version">v${esc(pkg.version)}</small></li>
</ul>
<ul>
<li class="docs-header-search">${searchBox("header")}</li>
${headerLinks(page)}
<li class="docs-header-link"><a href="${repoUrl}" class="secondary" aria-label="GitHub" title="GitHub"><span class="peak-icon" style="--peak-icon: ${GITHUB_ICON}" aria-hidden="true"></span></a></li>
<li><select class="peak-scheme" aria-label="Color scheme"><option value="">Auto</option><option value="light">Light</option><option value="dark">Dark</option></select></li>
</ul>
</nav>
</header>
<dialog class="peak-drawer start docs-drawer" id="docs-drawer" closedby="any" aria-label="Pages">
<article>
<header><button aria-label="Close" rel="prev" command="close" commandfor="docs-drawer"></button><strong>Peak</strong></header>
${searchBox("drawer")}
<nav class="peak-sidebar-nav docs-nav" aria-label="Pages">${nav}
<p class="docs-nav-group">Links</p><ul><li><a href="${repoUrl}">GitHub</a></li><li><a href="https://www.npmjs.com/package/${pkg.name}">npm</a></li></ul>
</nav>
</article>
</dialog>
${home ? homeMain(body) : `<div class="docs-layout container-fluid${page.wide === "true" ? " is-wide" : ""}">
<aside class="docs-sidebar" aria-label="Documentation">
<nav class="peak-sidebar-nav docs-nav" aria-label="Pages">${nav}</nav>
</aside>
<main id="content" class="docs-main" tabindex="-1">
<header class="docs-page-header">
<hgroup><p>${esc(page.group)}</p><h1>${esc(page.title)}</h1></hgroup>
${page.description ? `<p class="peak-lead">${esc(page.description)}</p>` : ""}
</header>
${body}
<nav class="docs-pager peak-grid-auto" aria-label="Previous and next page">${pager}</nav>
<footer class="docs-footer">
<p>Peak ${esc(pkg.version)} · MIT licensed · built on <a href="https://blades.dev/">Blades CSS</a>, a fork of <a href="https://picocss.com/">Pico CSS</a>.
<a href="${repoUrl}/edit/main/site/pages/${page.file}">Edit this page</a></p>
<p>${legalLinks}</p>
</footer>
</main>
${tocHtml ? `<aside class="docs-aside">${tocHtml}</aside>` : ""}
</div>
`}</body>
</html>
`;
}

// ---------------------------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------------------------

// ---------------------------------------------------------------------------------------------
// Machine-readable: JSON-LD, llms.txt, llms-full.txt
// ---------------------------------------------------------------------------------------------

// schema.org SoftwareSourceCode, from package.json. `<` is escaped so no value can end the script.
function jsonLd() {
  const author = { "@type": "Organization", name: pkg.author, url: siteUrl };
  const license = `https://spdx.org/licenses/${pkg.license}.html`;
  const data = {
    "@context": "https://schema.org",
    "@type": "SoftwareSourceCode",
    name: "Peak",
    alternateName: pkg.name,
    description: pkg.description,
    url: siteUrl,
    codeRepository: repoUrl,
    downloadUrl: `https://www.npmjs.com/package/${pkg.name}`,
    version: pkg.version,
    license: license,
    programmingLanguage: [
      { "@type": "ComputerLanguage", name: "CSS" },
      { "@type": "ComputerLanguage", name: "JavaScript" },
    ],
    runtimePlatform: "Web browsers",
    keywords: pkg.keywords,
    author: author,
    isBasedOn: { "@type": "SoftwareSourceCode", name: "Blades CSS", url: "https://blades.dev/", "codeRepository": "https://github.com/open-sveti/blades" },
    hasPart: [
      { "@type": "Dataset", name: "Peak inputs (tokens.json)", url: `${siteUrl}tokens.json`, encodingFormat: "application/json", "description": "Machine-readable JSON specification of all --peak-* CSS custom property inputs for Peak CSS, including types, default values, ranges, units, and documentation.", "license": license, creator: author },
      { "@type": "Dataset", name: "Peak classes (classes.json)", url: `${siteUrl}classes.json`, encodingFormat: "application/json", "description": "Machine-readable JSON reference of all Peak CSS utility and component classes (peak-*, site-*), including modifiers, data attributes, custom property knobs, and scripts.", "license": license, creator: author },
    ],
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>\n`;
}

const decode = (s) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
const fence = (code, lang) => `\n\n\`\`\`${lang}\n${code}\n\`\`\`\n\n`;
const mdRow = (cells) => `| ${cells.map((c) => c.replace(/\|/g, "\\|").replace(/\n+/g, " ").trim()).join(" | ")} |`;
const mdTable = (head, rows) => `\n\n${mdRow(head)}\n${mdRow(head.map(() => "---"))}\n${rows.map(mdRow).join("\n")}\n\n`;

function inputsMarkdown(groupTitle) {
  return tokens.groups
    .filter((g) => !groupTitle || g.title === groupTitle)
    .map(
      (g) =>
        (groupTitle ? "" : `\n\n### ${g.title}`) +
        mdTable(
          ["Input", "Default", "Range", "Description"],
          Object.entries(g.tokens).map(([name, def]) => {
            const value = formatValue(def, def.default);
            return [`\`--peak-${name}\``, value === null ? "unset" : `\`${value}\``, range(def), `${def.label}. ${def.doc ?? ""}`];
          }),
        ),
    )
    .join("");
}

function classesMarkdown() {
  const describe = (e) =>
    [
      e.summary,
      e.on ? `On \`${e.on}\`.` : "",
      e.modifiers ? `Modifiers: ${Object.entries(e.modifiers).map(([m, d]) => `\`.${m}\` ${d}`).join("; ")}.` : "",
      e.attributes ? `Attributes: ${Object.entries(e.attributes).map(([a, d]) => `\`${a}\` ${d}`).join("; ")}.` : "",
      e.knobs ? `Knobs: ${e.knobs.map((k) => `\`${k}\``).join(", ")}.` : "",
      e.script ? `Needs \`${e.script}\` (or \`peak.js\`).` : "",
      `Docs: ${siteUrl}${e.docs}`,
    ]
      .filter(Boolean)
      .join(" ");
  return (
    classes.groups
      .map((g) => `\n\n## ${g.title}\n\n${g.doc}` + mdTable(["Class", "Description"], Object.entries(g.classes).map(([c, e]) => [`\`.${c}\``, describe(e)])))
      .join("") +
    `\n\n## Data attributes` +
    mdTable(["Attribute", "Description"], Object.entries(classes.attributes).map(([a, e]) => [`\`${a}\``, describe(e)])) +
    `\n\n## Commands` +
    mdTable(["Command", "Description"], Object.entries(classes.commands).map(([c, e]) => [`\`${c}\``, describe(e)]))
  );
}

// A docs page's source as Markdown: examples and code as fenced blocks, generated tables as
// Markdown tables, links absolute. Enough HTML for the pages as they are written.
function pageMarkdown(page, examples) {
  const held = [];
  const hold = (md) => `\u0000${held.push(md) - 1}\u0000`;
  const abs = (href) => (/^(https?:|mailto:)/.test(href) ? href : href.startsWith("#") ? `${siteUrl}${page.file}${href}` : `${siteUrl}${href}`);
  let md = page.body
    .replace(/<peak-example[^>]*>([\s\S]*?)<\/peak-example>/g, (all, inner) => hold(fence(dedent(inner), "html")))
    .replace(/<peak-code(?:\s+lang="(\w+)")?>([\s\S]*?)<\/peak-code>/g, (all, lang, inner) => hold(fence(dedent(inner), lang ?? "html")))
    .replace(/<peak-inputs(?:\s+group="([^"]*)")?><\/peak-inputs>/g, (all, group) => hold(inputsMarkdown(group)))
    .replace(/<peak-swatches names="([^"]*)"><\/peak-swatches>/g, (all, names) => hold(`\n\n${names.split(/\s+/).filter(Boolean).map((n) => `- \`${n}\``).join("\n")}\n\n`))
    .replace(/<peak-customizer><\/peak-customizer>/g, () => hold(`\n\n(The interactive customizer: ${siteUrl}${page.file})\n\n`))
    .replace(/<peak-classes><\/peak-classes>/g, () => hold(classesMarkdown()))
    .replace(/<peak-examples><\/peak-examples>/g, () =>
      hold(examples.map((x) => `\n\n## ${x.title}\n\n${x.description}\n\n${siteUrl}examples/${x.file}`).join("") + "\n\n"),
    )
    .replace(/<peak-facts><\/peak-facts>/g, () => hold(`\n\n${facts().map(([label, value]) => `- ${label}: ${value}`).join("\n")}\n\n`))
    .replace(/<peak-showcase><\/peak-showcase>/g, () =>
      hold(`\n\n${examples.map((x) => `- [${x.title}](${siteUrl}examples/${x.file}): ${shortDescription(x)}`).join("\n")}\n\n`),
    )
    .replace(/<svg[\s\S]*?<\/svg>/g, "")
    .replace(/<pre><code[^>]*>([\s\S]*?)<\/code><\/pre>/g, (all, code) => hold(fence(decode(code), "")))
    .replace(/<table[\s\S]*?<\/table>/g, (table) => {
      const rows = [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) =>
        [...r[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => c[1]),
      );
      return rows.length ? mdTable(rows[0], rows.slice(1)) : "";
    });
  md = md
    .replace(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/g, "\n\n## $1\n\n")
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/g, "\n\n### $1\n\n")
    .replace(/<h4[^>]*>([\s\S]*?)<\/h4>/g, "\n\n#### $1\n\n")
    .replace(/<li[^>]*>/g, "\n- ")
    .replace(/<\/?(p|ul|ol|div|section|aside|figure|blockquote|dl)[^>]*>/g, "\n\n")
    .replace(/<dt[^>]*>([\s\S]*?)<\/dt>/g, "\n\n**$1**\n")
    .replace(/<a\s[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g, (all, href, text) => `[${text}](${abs(href)})`)
    .replace(/<code>([\s\S]*?)<\/code>/g, "`$1`")
    .replace(/<\/?(strong|b)>/g, "**")
    .replace(/<\/?(em|i)>/g, "*")
    .replace(/<br\s*\/?>/g, "\n")
    .replace(/<[^>\u0000]+>/g, "");
  md = decode(md)
    .split("\n")
    .map((l) => l.replace(/^\s+(?=- )/, "").replace(/^\s+(?=\S)/, (ws) => (ws.length ? "" : ws)).trimEnd())
    .join("\n")
    .replace(/\u0000(\d+)\u0000/g, (all, i) => held[i])
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return `# ${page.title}\n\nSource: ${siteUrl}${page.file}\n\n${page.description ? `> ${page.description}\n\n` : ""}${md}\n`;
}

function llmsTxt(pages, examples) {
  const link = (url, title, description) => `- [${title}](${url})${description ? `: ${description}` : ""}`;
  const groups = GROUPS.map((group) => {
    const items =
      group === "Examples"
        ? [
            ...pages.filter((p) => p.group === group).map((p) => link(`${siteUrl}${p.file}`, p.title, p.description)),
            ...examples.map((x) => link(`${siteUrl}examples/${x.file}`, `Example: ${x.title}`, x.description)),
          ]
        : pages.filter((p) => p.group === group).map((p) => link(`${siteUrl}${p.file}`, p.title, p.description));
    return `## ${group}\n\n${items.join("\n")}`;
  });
  return `# Peak

> ${pkg.description}

Peak (npm: \`${pkg.name}\`, version ${pkg.version}, ${pkg.license}) is a CSS framework: one stylesheet over semantic HTML, styled further with \`peak-*\` classes (page chrome: \`site-*\`) and themed with \`--peak-*\` custom properties (inputs) that generate the palette, type scale and spacing. It needs no build step. Small optional scripts (all in \`peak.js\`) remember the light/dark choice, add commands (\`--peak-dismiss\`, \`--peak-collapse\`, \`--peak-load\`), build tables from CSV and drive sliders and lightboxes. A scoped build (\`peak.scoped.min.css\`) styles only what's inside \`.peak\`.

- Every class, modifier, data attribute and command: ${siteUrl}classes.json (also \`${pkg.name}/classes.json\`)
- Every input, with default, range and description: ${siteUrl}tokens.json (also \`${pkg.name}/tokens.json\`)
- The whole documentation as Markdown: ${siteUrl}llms-full.txt
- Source: ${repoUrl}

${groups.join("\n\n")}

## Optional

${link(`${siteUrl}llms-full.txt`, "llms-full.txt", "every page above as Markdown, examples as code")}
${link(`${siteUrl}classes.json`, "classes.json", "the class reference as JSON")}
${link(`${siteUrl}tokens.json`, "tokens.json", "the inputs as JSON")}
${link(repoUrl, "Source code", "GitHub repository")}
`;
}

const css = path.join(root, "dist", "peak.min.css");
if (!existsSync(css)) {
  console.error("dist/peak.min.css is missing: run `npm run build` first.");
  process.exit(1);
}

const allPages = readdirSync(path.join(root, "site", "pages"))
  .filter((f) => f.endsWith(".html"))
  .map(parsePage);
// The documentation, in page-list order; the legal pages are built but listed nowhere
const pages = allPages
  .filter((p) => p.group !== LEGAL)
  .sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.order - b.order);
const legalPages = allPages.filter((p) => p.group === LEGAL);

const examples = readdirSync(path.join(root, "site", "examples"))
  .filter((f) => f.endsWith(".html"))
  .map(parseExample)
  .sort((a, b) => a.order - b.order);

rmSync(out, { recursive: true, force: true });
mkdirSync(path.join(out, "assets"), { recursive: true });
mkdirSync(path.join(out, "examples"), { recursive: true });

for (const page of [...pages, ...legalPages]) writeFileSync(path.join(out, page.file), focusable(layout(page, pages, renderBody(page, pages, examples))));
for (const example of examples) writeFileSync(path.join(out, "examples", example.file), renderExample(example));

copyFileSync(css, path.join(out, "assets", "peak.min.css"));
// The scripts are built (rollup), so they come from dist/ like the CSS: the pages and the examples
// load all of them in one file, in <head> without defer (the scheme and a closed banner before the
// first paint)
for (const js of ["peak.min.js", "peak.min.js.map"]) copyFileSync(path.join(root, "dist", js), path.join(out, "assets", js));
for (const f of readdirSync(path.join(root, "site", "assets"))) {
  copyFileSync(path.join(root, "site", "assets", f), path.join(out, "assets", f));
}
// For tools and language models
copyFileSync(path.join(root, "tokens.json"), path.join(out, "tokens.json"));
copyFileSync(path.join(root, "classes.json"), path.join(out, "classes.json"));
writeFileSync(path.join(out, "llms.txt"), llmsTxt(pages, examples));
writeFileSync(
  path.join(out, "llms-full.txt"),
  `# Peak ${pkg.version}: the documentation\n\n> ${pkg.description}\n\n` + pages.map((p) => pageMarkdown(p, examples)).join("\n\n---\n\n"),
);
// For search engines: no <lastmod>, since the Pages build checks out one commit, which would give
// every page the same date
const pageUrl = (file) => (file === "index.html" ? siteUrl : `${siteUrl}${file}`);
const sitemapUrls = [...pages.map((p) => p.file), ...legalPages.map((p) => p.file), ...examples.map((x) => `examples/${x.file}`)];
writeFileSync(
  path.join(out, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    sitemapUrls.map((file) => `  <url><loc>${esc(pageUrl(file))}</loc></url>\n`).join("") +
    `</urlset>\n`,
);
writeFileSync(path.join(out, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}sitemap.xml\n`);
// GitHub Pages: serve files as they are (no Jekyll, which would skip paths starting with _)
writeFileSync(path.join(out, ".nojekyll"), "");

console.log(`docs: ${pages.length} pages (+${legalPages.length} legal), ${examples.length} examples → ${path.relative(root, out) || out}`);
