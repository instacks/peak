// Puts Peak's own banner (the package, its version, the license) first in a built stylesheet, before
// the notices of Blades and Pico, as rollup.config.mjs does for the scripts.
//   node scripts/banner.mjs dist/peak.css
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { version, license } = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));

// `name` is the readable file's: peak.min.css is peak.css too
export const banner = (name) => `/*! @instacks/peak ${version} · ${name} · ${license} License · https://peakcss.com/ */`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const file of process.argv.slice(2)) {
    const css = readFileSync(file, "utf8");
    if (!css.startsWith("/*! @instacks/peak ")) writeFileSync(file, `${banner(path.basename(file).replace(".min", ""))}\n${css}`);
  }
}
