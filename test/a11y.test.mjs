// Accessibility: every page and example of the documentation with axe-core (a dev dependency, never
// shipped), for the rules of WCAG 2.2 A and AA, in light and dark; and the names and texts axe can't
// judge: a breadcrumb in another language, its dividers.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { launch, root } from "./helpers.mjs";

const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const out = mkdtempSync(path.join(tmpdir(), "peak-a11y-"));
execFileSync(process.execPath, [path.join(root, "scripts", "docs.mjs"), "--out", out]);
const files = ["", "examples"].flatMap((dir) => readdirSync(path.join(out, dir)).filter((f) => f.endsWith(".html")).map((f) => path.join(dir, f)));
// What a page shows on purpose
const EXCEPT = {
  "oklch.html": [".docs-box"], // white text on pure sRGB hues: the page is about its poor contrast
};

let browser;
before(async () => {
  browser = await launch();
});
after(() => {
  rmSync(out, { recursive: true, force: true });
  return browser?.close();
});

const check = (page, exclude, opened) =>
  page.evaluate(
    async ([exclude, opened]) => {
      if (opened) {
        for (const el of document.querySelectorAll("details")) el.open = true;
        for (const el of document.querySelectorAll("dialog:not([open])")) el.show();
        for (const el of document.querySelectorAll("[popover]")) if (!el.matches(":popover-open")) el.showPopover();
      }
      const { violations } = await axe.run(
        { include: [["html"]], exclude },
        {
          resultTypes: ["violations"],
          iframes: false,
          runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
          // Opened all at once, they lie over each other: only their markup is checked
          rules: { "target-size": { enabled: !opened }, "color-contrast": { enabled: !opened } },
        },
      );
      return violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 160)}: ${n.failureSummary.split("\n")[1]?.trim()}`));
    },
    [exclude.map((s) => [s]), opened],
  );

test("no page or example breaks a rule of WCAG 2.2 A or AA that axe can check", async () => {
  const jobs = files.flatMap((file) => ["light", "dark"].map((colorScheme) => ({ file, colorScheme })));
  const problems = [];
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let job; (job = jobs.shift()); ) {
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: job.colorScheme, reducedMotion: "reduce" });
        await page.route(/^https?:/, (route) => route.abort());
        await page.goto(pathToFileURL(path.join(out, job.file)).href);
        await page.evaluate(axe);
        const found = await check(page, EXCEPT[job.file] ?? [], false);
        if (job.colorScheme === "light") found.push(...(await check(page, EXCEPT[job.file] ?? [], true)));
        problems.push(...found.map((p) => `${job.file} (${job.colorScheme}): ${p}`));
        await page.close();
      }
    }),
  );
  assert.deepEqual(problems, []);
});

test("a breadcrumb looks the same with a name in any language, and its dividers aren't read", async () => {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(path.join(root, "test", "fixtures", "header.html")).href);
  const looks = await page.evaluate(() => {
    const crumbs = (dir, label) => {
      document.body.insertAdjacentHTML("beforeend", `<div dir="${dir}"><nav class="peak-site-breadcrumb" aria-label="${label}"><ul><li><a href="#">Start</a></li><li><a href="#">Shop</a></li><li><span aria-current="page">Jetzt</span></li></ul></nav></div>`);
      const nav = document.body.lastElementChild.firstElementChild;
      const start = nav.getBoundingClientRect();
      const boxes = [...nav.querySelectorAll("li, a, span")].map((el) => el.getBoundingClientRect()).map((r) => [r.x - start.x, r.y - start.y, r.width, r.height].map(Math.round));
      const li = getComputedStyle(nav.querySelector("li"), "::after");
      return { boxes, height: Math.round(start.height), divider: [li.content, li.position, li.width, li.color] };
    };
    return ["ltr", "rtl"].map((dir) => [crumbs(dir, "breadcrumb"), crumbs(dir, "Brotkrümel")]);
  });
  for (const [english, german] of looks) assert.deepEqual(german, english);
  for (const [[{ divider }], sign] of [[looks[0], ">"], [looks[1], "\\\\"]]) assert.equal(divider[0], `"${sign}" / ""`);
  const { nodes } = await (await page.context().newCDPSession(page)).send("Accessibility.getFullAXTree");
  assert.ok(nodes.some((n) => n.role?.value === "navigation" && n.name?.value === "Brotkrümel"));
  assert.ok(!nodes.some((n) => /^[>\\]$/.test(n.name?.value ?? "")), "no divider in the accessibility tree");
  await page.close();
});
