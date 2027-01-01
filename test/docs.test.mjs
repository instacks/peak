// The documentation site (scripts/docs.mjs, site/): it builds, documents every class and input,
// has no broken internal links, loads without errors, fits a phone, and the customizer works. The
// example pages (_site/examples/) are checked for links, errors and width too.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { launch, root } from "./helpers.mjs";

const out = mkdtempSync(path.join(tmpdir(), "peak-docs-"));
execFileSync(process.execPath, [path.join(root, "scripts", "docs.mjs"), "--out", out]);
const docs = readdirSync(out).filter((f) => f.endsWith(".html"));
const examples = readdirSync(path.join(out, "examples"))
  .filter((f) => f.endsWith(".html"))
  .map((f) => `examples/${f}`);
const pages = [...docs, ...examples];
const html = Object.fromEntries(pages.map((f) => [f, readFileSync(path.join(out, f), "utf8")]));
// What counts as documentation: the docs pages, not the examples (a class shown only in an
// example isn't documented) and not the class reference, which lists every class from
// classes.json: each must still be explained on a topic page
const all = docs.filter((f) => f !== "classes.html").map((f) => html[f]).join("\n");
const url = (file) => pathToFileURL(path.join(out, file)).href;

let browser;
before(async () => {
  browser = await launch();
});
after(() => {
  rmSync(out, { recursive: true, force: true });
  return browser?.close();
});

function cssFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? cssFiles(path.join(dir, e.name)) : e.name.endsWith(".css") ? [path.join(dir, e.name)] : [],
  );
}

// The site search widget is a third-party script: stubbed, so the tests run offline and the
// pages are checked without it
const SEARCH_WIDGET = "https://api.siteweiser.com/widget/search.js";
async function newPage(options) {
  const page = await browser.newPage(options);
  await page.route(SEARCH_WIDGET, (route) => route.fulfill({ contentType: "text/javascript", body: "" }));
  return page;
}

const mentioned = (name) => new RegExp(`(?<![\\w-])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-])`).test(all);

test("every Peak and site class in src is documented", () => {
  const source = cssFiles(path.join(root, "src"))
    .map((f) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, ""))
    .join("\n");
  const classes = new Set(source.match(/\.(?:peak|site)-[a-z0-9-]+/g).map((c) => c.slice(1)));
  classes.add("peak-nav-sticky");
  const missing = [...classes].filter((c) => !mentioned(c));
  assert.deepEqual(missing, [], `undocumented classes: ${missing.join(", ")}`);
});

test("every input in tokens.json and every component knob is documented", () => {
  const tokens = JSON.parse(readFileSync(path.join(root, "tokens.json"), "utf8"));
  const inputs = tokens.groups.flatMap((g) => Object.keys(g.tokens)).map((n) => `--peak-${n}`);
  // Without comments: "--peak-x: set by a script" in one isn't a declaration
  const source = cssFiles(path.join(root, "src"))
    .map((f) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, ""))
    .join("\n");
  // Read with a fallback but declared nowhere: a knob set per element
  const declared = new Set(source.match(/--peak-[a-z0-9-]+(?=\s*:)/g));
  const knobs = [...new Set(source.match(/var\(--peak-[a-z0-9-]+(?=,)/g).map((v) => v.slice(4)))].filter((k) => !declared.has(k));
  const missing = [...inputs, ...knobs].filter((t) => !mentioned(t));
  assert.deepEqual(missing, [], `undocumented: ${missing.join(", ")}`);
});

test("every data attribute and command in classes.json is documented", () => {
  const data = JSON.parse(readFileSync(path.join(root, "classes.json"), "utf8"));
  const names = [
    ...Object.keys(data.attributes),
    ...Object.keys(data.commands),
    ...data.groups.flatMap((g) => Object.values(g.classes).flatMap((e) => Object.keys(e.attributes ?? {}))),
  ];
  const missing = [...new Set(names)].filter((n) => !mentioned(n));
  assert.deepEqual(missing, [], `undocumented: ${missing.join(", ")}`);
});

test("internal links point to pages and anchors that exist", () => {
  const ids = Object.fromEntries(pages.map((f) => [f, new Set([...html[f].matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))]));
  const broken = [];
  for (const file of pages) {
    // Relative to the file's folder (examples/ links up with ../)
    const resolve = (target) => path.posix.normalize(path.posix.join(path.posix.dirname(file), target));
    for (const [, href] of html[file].matchAll(/\shref="([^"]+)"/g)) {
      if (/^(https?:|mailto:|tel:)/.test(href)) continue;
      // A query (?calendar=Athletics: a filter chosen through data-peak-filter-url) isn't part of the page
      const [address, hash] = href.split("#");
      const target = address.split("?")[0];
      const page = target ? resolve(target) : file;
      if (target && !existsSync(path.join(out, page))) broken.push(`${file}: ${href}`);
      else if (hash && page.endsWith(".html") && !ids[page]?.has(hash)) broken.push(`${file}: ${href}`);
    }
    for (const [, src] of html[file].matchAll(/\ssrc="([^"]+)"/g)) {
      if (!/^https?:/.test(src) && !existsSync(path.join(out, resolve(src)))) broken.push(`${file}: src ${src}`);
    }
  }
  assert.deepEqual(broken, []);
});

test("the picture for shared links is part of the site", () => {
  const home = readFileSync(path.join(out, "index.html"), "utf8");
  const pictures = [...home.matchAll(/(?:property="og:image"|name="twitter:image") content="([^"]+)"/g)].map((m) => new URL(m[1]).pathname);
  assert.equal(pictures.length, 2);
  for (const picture of pictures) assert.ok(existsSync(path.join(out, picture)), picture);
});

test("pages load without errors and fit a phone screen", async () => {
  const problems = [];
  for (const width of [390, 1280]) {
    const page = await newPage({ viewport: { width, height: 844 } });
    page.on("console", (m) => m.type() === "error" && problems.push(`${width} console: ${m.text()}`));
    page.on("pageerror", (e) => problems.push(`${width} error: ${e.message}`));
    for (const file of pages) {
      await page.goto(url(file));
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (overflow > 0) problems.push(`${width} ${file}: ${overflow}px sideways scroll`);
      const styled = await page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--peak-hue").trim());
      if (!styled) problems.push(`${width} ${file}: Peak's stylesheet didn't load`);
    }
    await page.close();
  }
  assert.deepEqual(problems, []);
});

test("page list: a sidebar on wide screens, a drawer on phones; the current page marked", async () => {
  const wide = await newPage({ viewport: { width: 1280, height: 800 } });
  await wide.goto(url("cards.html"));
  assert.equal(await wide.isVisible(".docs-sidebar"), true);
  assert.equal(await wide.isVisible(".docs-menu-button"), false);
  assert.equal(await wide.textContent('.docs-sidebar [aria-current="page"]'), "Cards");
  await wide.close();

  const phone = await newPage({ viewport: { width: 390, height: 844 } });
  await phone.goto(url("cards.html"));
  assert.equal(await phone.isVisible(".docs-sidebar"), false);
  await phone.click(".docs-menu-button");
  await phone.waitForTimeout(400);
  const drawer = await phone.evaluate(() => {
    const r = document.querySelector("#docs-drawer > article").getBoundingClientRect();
    return { open: document.getElementById("docs-drawer").open, left: r.left, height: r.height };
  });
  assert.ok(drawer.open && Math.abs(drawer.left) < 1 && Math.abs(drawer.height - 844) < 1, JSON.stringify(drawer));
  await phone.close();
});

test("on a phone: the page list button centers its icon; the Copy button covers no code", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const phone = await context.newPage();
  await phone.route(SEARCH_WIDGET, (route) => route.fulfill({ contentType: "text/javascript", body: "" }));
  await phone.goto(url("index.html"));
  assert.equal(await phone.evaluate(() => matchMedia("(hover: none)").matches), true);
  const r = await phone.evaluate(() => {
    const box = (el) => el.getBoundingClientRect();
    const button = box(document.querySelector(".docs-menu-button"));
    const icon = box(document.querySelector(".docs-menu-button .peak-icon.menu"));
    const code = document.querySelector(".docs-code");
    const copy = code.querySelector(".peak-copy > button");
    const line = code.querySelector("pre code");
    const range = document.createRange();
    range.selectNodeContents(line);
    return {
      icon: Math.abs(icon.top + icon.height / 2 - (button.top + button.height / 2)) + Math.abs(icon.left + icon.width / 2 - (button.left + button.width / 2)),
      copyBottom: box(copy).bottom,
      firstLine: range.getClientRects()[0].top,
      background: getComputedStyle(copy).backgroundColor,
    };
  });
  assert.ok(r.icon < 1, `the icon is centered: off by ${r.icon}px`);
  assert.ok(r.firstLine >= r.copyBottom, `the code starts below the button: ${r.firstLine} < ${r.copyBottom}`);
  assert.notEqual(r.background, "rgba(0, 0, 0, 0)", "the button has a background");
  await context.close();
});

test("imprint and privacy policy: linked from every docs footer, listed nowhere else", () => {
  for (const file of ["imprint.html", "privacy.html"]) {
    assert.ok(docs.includes(file), `${file} is built`);
    assert.ok(!html["index.html"].match(/class="peak-sidebar-nav[\s\S]*?<\/nav>/)[0].includes(`href="${file}"`), `${file}: not in the page list`);
    assert.ok(!readFileSync(path.join(out, "llms.txt"), "utf8").includes(file), `${file}: not in llms.txt`);
  }
  for (const file of docs) {
    const footer = html[file].match(/<footer class="(?:docs-footer|peak-site-footer docs-home-footer)">[\s\S]*?<\/footer>/)?.[0];
    assert.ok(footer, `${file}: a footer`);
    for (const link of ["imprint.html", "privacy.html"]) assert.ok(footer.includes(`href="${link}"`), `${file}: footer links ${link}`);
  }
  assert.match(html["imprint.html"], /§ 5 DDG/);
  assert.ok(!html["imprint.html"].includes("docs-pager-next"), "no pager on legal pages");
});

test("no page loads anything from another host but the search script (the privacy policy names only it)", () => {
  for (const file of pages) {
    const external = [...html[file].matchAll(/<(?:img|script|iframe|link|source|video|audio)\b[^>]*?\s(?:src|href|srcset)="(https?:)?\/\/[^"]*"/g)]
      .map((m) => m[0])
      .filter((tag) => !tag.includes(SEARCH_WIDGET) && !/<link\b[^>]*rel="(?:canonical|alternate)"/.test(tag));
    assert.deepEqual(external, [], `${file} loads from another host`);
  }
});

test("the header marks the link of the page, or Docs for the other docs pages, and shows it bold", async () => {
  const page = await newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(url("index.html"));
  assert.ok(await page.getByRole("banner").getByRole("link", { name: "GitHub", exact: true }).locator(".peak-icon").isVisible(), "GitHub is an icon with a name");
  const cases = { "index.html": [], "getting-started.html": ["Docs", "page"], "cards.html": ["Docs", "true"], "customize.html": ["Customize", "page"], "examples.html": ["Examples", "page"], "imprint.html": [] };
  for (const [file, expected] of Object.entries(cases)) {
    await page.goto(url(file));
    const links = await page.$$eval(".docs-header-link a", (as) => as.map((a) => [a.textContent, a.getAttribute("aria-current"), getComputedStyle(a).fontWeight]));
    assert.deepEqual(links.filter(([, current]) => current).flatMap(([label, current]) => [label, current]), expected, file);
    for (const [label, current, weight] of links) assert.equal(weight >= 600, Boolean(current), `${file}: ${label}`);
  }
  await page.close();
});

test("site search: one script per docs page, a box in the header on wide screens, in the drawer on phones", async () => {
  for (const file of docs) {
    assert.equal(html[file].split(SEARCH_WIDGET).length - 1, 1, `${file}: search script`);
    assert.equal((html[file].match(/<div [^>]*data-siteweiser-search/g) ?? []).length, 2, `${file}: search boxes`);
  }
  for (const file of examples) assert.ok(!html[file].includes("siteweiser"), `${file}: no search on example pages`);

  const shown = (page) =>
    page.evaluate(() => ["header", "drawer"].filter((w) => document.querySelector(`.docs-search-${w}`).checkVisibility()));
  const wide = await newPage({ viewport: { width: 1280, height: 800 } });
  await wide.goto(url("cards.html"));
  assert.deepEqual(await shown(wide), ["header"]);
  await wide.close();

  const phone = await newPage({ viewport: { width: 390, height: 844 } });
  await phone.goto(url("cards.html"));
  await phone.click(".docs-menu-button");
  assert.deepEqual(await shown(phone), ["drawer"]);
  await phone.close();
});

test("the customizer writes CSS, themes every page, and resets", async () => {
  const page = await newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(url("customize.html"));
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  assert.match(await page.textContent("#customizer-css"), /defaults/);

  await page.locator("#c-hue").fill("30");
  await page.click('summary:text-is("Spacing and shape")');
  await page.locator("#c-radius").fill("1");
  const css = await page.textContent("#customizer-css");
  assert.match(css, /--peak-hue: 30;/);
  assert.match(css, /--peak-radius: 1rem;/);
  assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue("--peak-hue")), "30");

  // An unset input only applies once its checkbox is on
  await page.click('summary:text-is("Color")');
  await page.locator("#c-accent-color").evaluate((el) => {
    el.value = "#ff0000";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  assert.doesNotMatch(await page.textContent("#customizer-css"), /accent-color/);
  await page.check('[data-enables="c-accent-color"]');
  assert.match(await page.textContent("#customizer-css"), /--peak-accent-color: #ff0000;/);

  // Saved for the other pages
  await page.goto(url("cards.html"));
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--peak-hue").trim()), "30");
  assert.equal(await page.isVisible(".docs-custom-theme"), true);

  // And for the examples, over their own theme
  await page.goto(url("examples/landing.html"));
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--peak-hue").trim()), "30");

  await page.goto(url("customize.html"));
  assert.equal(await page.inputValue("#c-hue"), "30", "controls restored");
  await page.click("#customizer-reset");
  assert.match(await page.textContent("#customizer-css"), /defaults/);
  await page.goto(url("cards.html"));
  assert.equal(await page.isVisible(".docs-custom-theme"), false);
  assert.equal(await page.evaluate(() => document.documentElement.style.length), 0);
  await page.close();
});

test("home page: the hero's playground re-themes the page without saving; the CDN line comes first", async () => {
  const page = await newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(url("index.html"));
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const hue = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--peak-hue").trim());
  assert.equal(await page.inputValue("#playground-hue"), "250", "starts from the default");
  await page.locator("#playground-hue").fill("30");
  await page.locator("#playground-radius").fill("1.25");
  assert.equal(await hue(), "30", "the whole page follows");
  assert.equal(await page.textContent("#playground-css"), ":root {\n  --peak-hue: 30;\n  --peak-radius: 1.25rem;\n}");
  assert.equal(await page.evaluate(() => localStorage.getItem("peak-docs-theme")), null, "nothing saved while trying");
  await page.click("#playground button[type=reset]");
  assert.equal(await hue(), "250");
  assert.equal(await page.evaluate(() => document.documentElement.style.length), 0);

  // The customizer link takes the values along
  await page.locator("#playground-hue").fill("140");
  await Promise.all([page.waitForURL(/customize\.html$/), page.click("#playground-more")]);
  assert.equal(await page.inputValue("#c-hue"), "140");
  // and the playground starts from a saved theme
  await page.goto(url("index.html"));
  assert.equal(await page.inputValue("#playground-hue"), "140");

  // Reset clears the whole saved theme, inputs the playground doesn't show included
  await page.evaluate(() =>
    localStorage.setItem("peak-docs-theme", JSON.stringify({ "--peak-hue": "140", "--peak-font-size-max": "1.25rem", "--peak-section-spacing": "6rem" })),
  );
  await page.reload();
  assert.equal(await page.locator(".docs-custom-theme").count(), 1, "the custom theme badge");
  await page.click("#playground button[type=reset]");
  assert.equal(await page.evaluate(() => localStorage.getItem("peak-docs-theme")), null, "the saved theme is gone");
  assert.equal(await page.evaluate(() => document.documentElement.style.length), 0, "no input left on the page");
  assert.equal(await page.inputValue("#playground-hue"), "250", "the playground is back at the defaults");
  assert.equal(await hue(), "250");
  assert.equal(await page.locator(".docs-custom-theme").count(), 0, "no badge");
  await page.locator("#playground-hue").fill("60");
  await page.click("#playground button[type=reset]");
  assert.equal(await hue(), "250", "a second reset still works");
  await page.goto(url("customize.html"));
  assert.equal(await page.textContent("#customizer-css"), "/* All inputs are at their defaults */", "the customizer starts over");
  await page.goto(url("index.html"));

  // The hero's first code is the stylesheet link from the CDN, pinned to the major version
  const first = await page.textContent(".docs-home-start .docs-cdn pre");
  assert.match(first, /<link rel="stylesheet" href="https:\/\/cdn\.jsdelivr\.net\/npm\/@instacks\/peak@1\/dist\/peak\.min\.css">/);
  await page.close();
});

test("the scheme switch turns the docs dark; examples render live", async () => {
  const page = await newPage({ viewport: { width: 1280, height: 800 }, colorScheme: "light" });
  await page.goto(url("badges.html"));
  await page.evaluate(() => localStorage.clear());
  await page.click("header button.peak-scheme");
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).colorScheme), "dark");
  await page.click("header button.peak-scheme");
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).colorScheme), "light");
  // A preview holds the real markup, and its listing the same markup as text
  const example = await page.evaluate(() => {
    const ex = document.querySelector(".docs-example");
    return { badges: ex.querySelectorAll(".docs-preview .peak-badge").length, code: ex.querySelector("code").textContent };
  });
  assert.ok(example.badges > 0);
  assert.match(example.code, /<span class="peak-badge">Primary<\/span>/);
  await page.close();
});

test("dialogs in examples open centered, whatever the docs' example styles do", async () => {
  const page = await newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(url("dialogs.html"));
  for (const [button, id] of [["Open dialog", "dialog-basic"], ["Wide dialog", "dialog-wide"]]) {
    await page.click(`text=${button}`);
    await page.waitForTimeout(400);
    const r = await page.evaluate((id) => {
      const b = document.querySelector(`#${id} > article`).getBoundingClientRect();
      return { top: b.top, bottom: innerHeight - b.bottom };
    }, id);
    assert.ok(Math.abs(r.top - r.bottom) < 2, `${id} centered: ${JSON.stringify(r)}`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  await page.close();
});

const exampleOf = (f) => {
  const front = readFileSync(path.join(root, "site", f), "utf8").split("\n---")[0];
  return { file: f, order: Number(front.match(/^order: (.+)$/m)[1]), site: front.match(/^site: (.+)$/m)?.[1] ?? front.match(/^title: (.+)$/m)[1].split(":")[0].trim() };
};

test("the home page shows each example site once, by its first page, and links to all pages", async () => {
  const page = await newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(url("index.html"));
  const cards = await page.$$eval(".docs-showcase > article", (all) =>
    all.map((a) => ({ name: a.querySelector("h3").textContent, href: a.querySelector("h3 a").getAttribute("href"), frame: a.querySelector("iframe").getAttribute("src") })));
  const first = new Map();
  for (const x of examples.map(exampleOf).sort((a, b) => a.order - b.order)) if (!first.has(x.site)) first.set(x.site, x.file);
  assert.deepEqual(cards, [...first].map(([name, file]) => ({ name, href: file, frame: file })));
  assert.ok(cards.length < examples.length);
  assert.equal(await page.textContent('.docs-showcase + p a[href="examples.html"]'), `See all ${examples.length} example pages`);
  await page.close();
});

test("the example gallery: one live preview per example, links to the full pages; one table of contents entry per site", async () => {
  assert.ok(examples.length > 0);
  const page = await newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(url("examples.html"));
  const gallery = await page.evaluate(() => ({
    frames: [...document.querySelectorAll(".docs-frame iframe")].map((f) => f.getAttribute("src")),
    open: [...document.querySelectorAll("a")].filter((a) => a.textContent === "Open full page").map((a) => a.getAttribute("href")),
    toc: [...document.querySelectorAll(".docs-toc a")].map((a) => a.textContent),
  }));
  assert.deepEqual(gallery.frames.toSorted(), examples.toSorted());
  assert.deepEqual(gallery.open.toSorted(), examples.toSorted());
  // A site's sub-pages ("Club: team", or front matter site:) are h3s under its first page
  const sites = new Set(examples.map((f) => exampleOf(f).site));
  assert.deepEqual(gallery.toc.toSorted(), [...sites].toSorted(), "one table of contents entry per site, named after it");
  assert.ok(gallery.toc.length < examples.length);
  // The preview renders the page, styled by Peak
  await page.locator(".docs-frame iframe").first().scrollIntoViewIfNeeded();
  const styled = await page.frameLocator(".docs-frame iframe").first().locator("body").evaluate((b) => getComputedStyle(b).getPropertyValue("--peak-hue").trim());
  assert.notEqual(styled, "");
  await page.close();
});

test("examples are styled by Peak alone", () => {
  for (const file of examples) {
    assert.doesNotMatch(html[file], /docs\.(css|js)/, file);
    assert.match(html[file], /<a class="peak-skip-link" href="#content">/, file);
    assert.match(html[file], /<meta name="color-scheme" content="light dark">/, file);
    assert.match(html[file], /peak-docs-theme/, `${file}: the customizer's theme script`);
    assert.match(html[file], /<script src="\.\.\/assets\/peak\.min\.js"><\/script>/, `${file}: Peak's scripts, in one file`);
    assert.doesNotMatch(html[file], /^---/, `${file}: front matter stripped`);
  }
});

// An example's theme sets Peak's inputs only: a name that isn't one (a typo, a Pico variable,
// --peak-font-family-sans-serif for --peak-font-family) is ignored without a sign
test("examples' themes set only inputs from tokens.json", () => {
  const tokens = JSON.parse(readFileSync(path.join(root, "tokens.json"), "utf8"));
  const inputs = new Set(tokens.groups.flatMap((g) => Object.keys(g.tokens ?? {})).map((n) => `--peak-${n}`));
  assert.ok(inputs.has("--peak-hue") && inputs.has("--peak-font-family"));
  for (const file of examples) {
    const theme = html[file].match(/<style data-peak-theme>([\s\S]*?)<\/style>/)?.[1] ?? "";
    for (const [, name] of theme.matchAll(/(--[\w-]+)\s*:/g)) assert.ok(inputs.has(name), `${file}: ${name} is no Peak input`);
  }
});

test("slider page: the CSS-only examples stay CSS only, the script starts the others", async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  await page.goto(url("slider.html"));
  await page.waitForFunction(() => window.PeakSlider && document.querySelector("[data-peak-gallery] .peak-lightbox-thumb"));
  const r = await page.evaluate(() => {
    const sliders = [...document.querySelectorAll(".docs-example-preview .peak-slider, .peak-example-preview .peak-slider, .peak-slider")];
    const started = (el) => !!PeakSlider.get(el);
    return {
      css: sliders.filter((el) => !el.hasAttribute("data-peak-slider") && !el.closest("[data-peak-gallery] + dialog")).map((el) => [started(el), el.querySelectorAll(":scope > button").length]),
      script: sliders.filter((el) => el.hasAttribute("data-peak-slider")).map((el) => [started(el), el.querySelectorAll(":scope > .peak-slider-next").length]),
      galleries: [...document.querySelectorAll("[data-peak-gallery]")].map((g) => [g.querySelectorAll(".peak-lightbox-thumb:not([hidden])").length, g.nextElementSibling?.id]),
    };
  });
  assert.deepEqual(r.css, [[false, 0], [false, 0], [false, 0], [false, 0]], "four CSS-only sliders (three and the lightbox's), not started");
  assert.ok(r.script.length >= 4 && r.script.every(([s, n]) => s && n === 1), `every [data-peak-slider] started: ${JSON.stringify(r.script)}`);
  assert.deepEqual(r.galleries, [[3, "peak-gallery-1-lightbox"], [1, "peak-gallery-2-lightbox"], [0, "gallery-hidden-lightbox"]]);

  // The script's lightbox opens at the thumbnail's image; the button opens the hidden gallery at its third
  await page.click('[commandfor="lightbox-script"][data-peak-slide="2"]');
  await page.waitForFunction(() => document.getElementById("lightbox-script").open && PeakSlider.get(document.querySelector("#lightbox-script .peak-slider")).index === 2);
  await page.keyboard.press("Escape");
  await page.click('button[data-peak-lightbox="gallery-hidden"]');
  await page.waitForFunction(() => PeakSlider.Gallery.get(document.getElementById("gallery-hidden")).slider.index === 2);
  await page.keyboard.press("Escape");

  // The CSS-only lightbox opens with its command and the script leaves it alone
  await page.click('[commandfor="lightbox-docs"]');
  await page.waitForFunction(() => document.getElementById("lightbox-docs").open);
  assert.equal(await page.evaluate(() => !!PeakSlider.get(document.querySelector("#lightbox-docs .peak-slider"))), false);
  await page.close();
});

test("class reference: a row per class, attribute and command, each linking to its explanation", () => {
  const data = JSON.parse(readFileSync(path.join(root, "classes.json"), "utf8"));
  const page = html["classes.html"];
  const ids = [
    ...data.groups.flatMap((g) => Object.keys(g.classes)),
    ...Object.keys(data.attributes),
    ...Object.keys(data.commands).map((c) => `command${c}`),
  ];
  for (const id of ids) assert.match(page, new RegExp(`<tr id="${id}">`), id);
  for (const g of data.groups) assert.match(page, new RegExp(`<h2[^>]*>${g.title}`), g.title);
  // The links themselves are checked with every other internal link
  assert.equal(new Set(ids).size, ids.length, "row ids are unique");
});

test("for tools and language models: tokens.json, classes.json, llms.txt, llms-full.txt", () => {
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  const site = pkg.homepage.replace(/\/?$/, "/");
  for (const f of ["tokens.json", "classes.json"]) {
    assert.equal(readFileSync(path.join(out, f), "utf8"), readFileSync(path.join(root, f), "utf8"), `${f}: the package's copy`);
    assert.ok(pkg.files.includes(f) && pkg.exports[`./${f}`] === `./${f}`, `${f} ships in the package`);
  }
  const llms = readFileSync(path.join(out, "llms.txt"), "utf8");
  assert.match(llms, /^# Peak\n\n> .+\n/, "llmstxt.org: a title and a summary first");
  // The imprint and the privacy policy are no documentation
  const documentation = docs.filter((f) => !["imprint.html", "privacy.html"].includes(f));
  for (const f of documentation) assert.ok(llms.includes(`](${site}${f})`), `llms.txt links ${f}`);
  for (const f of examples) assert.ok(llms.includes(`](${site}${f})`), `llms.txt links ${f}`);
  for (const f of ["llms-full.txt", "classes.json", "tokens.json"]) assert.ok(llms.includes(`${site}${f}`), `llms.txt links ${f}`);
  const full = readFileSync(path.join(out, "llms-full.txt"), "utf8");
  for (const f of documentation) assert.ok(full.includes(`Source: ${site}${f}\n`), `llms-full.txt has ${f}`);
  const prose = full.replace(/^```[\s\S]*?^```$/gm, "").replace(/`[^`\n]*`/g, "");
  assert.doesNotMatch(prose, /<peak-|\u0000|<\/?[a-z][a-z0-9-]*[\s>]/, "Markdown, no HTML outside code");
  // Every fence closes, and examples come as HTML code
  assert.equal((full.match(/^```/gm) ?? []).length % 2, 0, "fences are balanced");
  assert.match(full, /```html\n<nav class="peak-site-nav" data-peak-menu="1024">/);
  assert.match(full, /\| `\.peak-card` \| A card's look/, "the class reference as a table");
  assert.match(full, /\| `--peak-hue` \| `250` \|/, "the inputs as a table");
});

test("for search engines: sitemap.xml lists every page once, robots.txt names it", () => {
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  const site = pkg.homepage.replace(/\/?$/, "/");
  const xml = readFileSync(path.join(out, "sitemap.xml"), "utf8");
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">\n/);
  assert.match(xml, /<\/urlset>\n$/);
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.equal((xml.match(/<url>/g) ?? []).length, locs.length, "one <loc> per <url>");
  // Every built page, the home page as the root, and nothing else
  const expected = pages.map((f) => (f === "index.html" ? site : `${site}${f}`));
  assert.deepEqual([...locs].sort(), [...expected].sort());
  assert.equal(new Set(locs).size, locs.length, "no page twice");
  assert.ok(locs.includes(`${site}oklch.html`), "the OKLCH reference page");
  assert.equal(readFileSync(path.join(out, "robots.txt"), "utf8"), `User-agent: *\nAllow: /\n\nSitemap: ${site}sitemap.xml\n`);
});

test("JSON-LD: the introduction describes Peak as SoftwareSourceCode", () => {
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  const blocks = docs.filter((f) => html[f].includes("application/ld+json"));
  assert.deepEqual(blocks, ["index.html"]);
  const json = JSON.parse(html["index.html"].match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(json["@context"], "https://schema.org");
  assert.equal(json["@type"], "SoftwareSourceCode");
  assert.equal(json.version, pkg.version);
  assert.equal(json.alternateName, pkg.name);
  assert.equal(json.codeRepository, "https://github.com/instacks/peak");
  assert.equal(json.license, `https://spdx.org/licenses/${pkg.license}.html`);
  assert.deepEqual(json.programmingLanguage.map((l) => l.name), ["CSS", "JavaScript"]);
  assert.ok(json.hasPart.some((p) => p.url.endsWith("/classes.json")) && json.hasPart.some((p) => p.url.endsWith("/tokens.json")));
});
