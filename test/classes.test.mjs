// classes.json, the class reference (docs: site/pages/classes.html, llms.txt): every class Peak
// defines is in it, and everything it lists exists in src/: modifiers, attributes, knobs, scripts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const files = (dir, ext) =>
  readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? files(p, ext) : p.endsWith(ext) ? [p] : [];
  });
const css = files(path.join(root, "src"), ".css")
  .map((f) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, ""))
  .join("\n");
const js = files(path.join(root, "src", "js"), ".js")
  .map((f) => readFileSync(f, "utf8"))
  .join("\n");
const data = JSON.parse(readFileSync(path.join(root, "classes.json"), "utf8"));
const listed = Object.fromEntries(data.groups.flatMap((g) => Object.entries(g.classes)));
const own = (c) => /^peak-/.test(c);

test("classes.json lists every class in src, and no other", () => {
  const inSrc = new Set(css.match(/\.peak-[a-z0-9-]+/g).map((c) => c.slice(1)));
  assert.deepEqual([...inSrc].filter((c) => !listed[c]).sort(), [], "missing from classes.json");
  assert.deepEqual(Object.keys(listed).filter((c) => !inSrc.has(c)).sort(), [], "not in src");
  const all = data.groups.flatMap((g) => Object.keys(g.classes));
  assert.equal(new Set(all).size, all.length, "each class once");
});

test("classes.json lists every modifier of a class, and only those", () => {
  // .peak-x.mod (the last Peak class of a chain owns the modifiers after it), :is(.peak-x, …).mod
  // and .peak-x:is(.mod, …)
  const found = {};
  const add = (c, m) => (found[c] ??= new Set()).add(m);
  for (const [, chain] of css.matchAll(/((?:\.[a-z][a-z0-9-]*)+)/g)) {
    let owner = null;
    for (const c of chain.split(".").filter(Boolean)) {
      if (own(c)) owner = c;
      else if (owner) (found[owner] ??= new Set()).add(c);
    }
  }
  for (const [, list, mod] of css.matchAll(/:is\(((?:\.peak-[a-z0-9-]+,?\s*)+)\)\.([a-z][a-z0-9-]*)/g)) {
    for (const c of list.match(/peak-[a-z0-9-]+/g)) add(c, mod);
  }
  for (const [, c, list] of css.matchAll(/\.(peak-[a-z0-9-]+):is\(((?:\.[a-z][a-z0-9-]*,?\s*)+)\)/g)) {
    for (const m of list.match(/[a-z][a-z0-9-]*/g)) if (!own(m)) add(c, m);
  }
  // Classes Peak combines with but doesn't own as modifiers: Pico's and page builders' own
  const notModifiers = new Set(["out", "stacks_in", "close"]);
  const problems = [];
  for (const [c, entry] of Object.entries(listed)) {
    const have = new Set(Object.keys(entry.modifiers ?? {}));
    const seen = new Set([...(found[c] ?? [])].filter((m) => !notModifiers.has(m) || have.has(m)));
    for (const m of seen) if (!have.has(m)) problems.push(`${c}: .${m} is in src, not in classes.json`);
    for (const m of have) if (!seen.has(m)) problems.push(`${c}: .${m} is in classes.json, not in src`);
  }
  assert.deepEqual(problems, []);
});

test("classes.json: attributes, commands, knobs and scripts exist", () => {
  const problems = [];
  const attrs = [
    ...Object.keys(data.attributes),
    ...Object.values(listed).flatMap((e) => Object.keys(e.attributes ?? {})),
  ];
  for (const a of attrs) if (!css.includes(a) && !js.includes(a)) problems.push(`attribute ${a}`);
  for (const c of Object.keys(data.commands)) if (!js.includes(`"${c}"`)) problems.push(`command ${c}`);
  const knobs = Object.values(listed).flatMap((e) => e.knobs ?? []);
  for (const k of knobs) if (!new RegExp(`${k}(?![\\w-])`).test(css)) problems.push(`knob ${k}`);
  const scripts = [...Object.values(listed), ...Object.values(data.attributes), ...Object.values(data.commands)]
    .map((e) => e.script)
    .filter(Boolean);
  for (const s of scripts) if (!existsSync(path.join(root, "src", "js", s))) problems.push(`script ${s}`);
  for (const e of [...Object.values(listed), ...Object.values(data.attributes), ...Object.values(data.commands)]) {
    if (!/^[a-z-]+\.html#[a-z0-9-]+$/.test(e.docs)) problems.push(`docs link ${e.docs}`);
    if (!e.summary?.endsWith(".")) problems.push(`summary "${e.summary}" should be a sentence`);
  }
  assert.deepEqual(problems, []);
});

test("every class of Peak's own starts with peak-", () => {
  const names = data.groups.flatMap((g) => Object.keys(g.classes));
  assert.ok(names.length > 100, "found them");
  assert.deepEqual(names.filter((n) => !n.replace(/^\./, "").startsWith("peak-")), []);
  // The names before 2.1
  assert.deepEqual([...new Set((css + js).match(/\.(?:site-[a-z-]+|nav-sticky)/g) ?? [])], []);
});

test("data attributes and commands of Peak's own start with peak", () => {
  // Blades' and Pico's names, and the search widget the nav gives its colors (.peak-site-search)
  const upstream = new Set(["data-theme", "data-tooltip", "data-placement", "data-compact", "data-caption", "data-siteweiser-search"]);
  const code = js.replace(/\/\*[\s\S]*?\*\/|(?<=\s)\/\/.*/g, "");
  const attrs = [...(css + code).matchAll(/(?<![\w-])data-[a-z][a-z-]*/g)].map((m) => m[0]);
  const read = [...code.matchAll(/dataset\.(\w+)/g)].map((m) => m[1]);
  const commands = [...code.matchAll(/case "(--[\w-]+)"|command === "(--[\w-]+)"/g)].map((m) => m[1] ?? m[2]);
  assert.ok(attrs.length > 100 && read.length > 20 && commands.length > 12, "found them");
  assert.deepEqual([...new Set(attrs)].filter((a) => !a.startsWith("data-peak-") && !upstream.has(a)), []);
  assert.deepEqual([...new Set(read)].filter((k) => !k.startsWith("peak")), []);
  assert.deepEqual([...new Set(commands)].filter((c) => !c.startsWith("--peak-")), []);
  assert.deepEqual([...new Set(commands)].sort(), Object.keys(data.commands).filter((c) => c !== "--peak-copy").sort());
});
