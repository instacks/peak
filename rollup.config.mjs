// Builds every script in src/js the same way, into dist/:
//   <name>.js      readable, for a <script> tag
//   <name>.min.js  minified, with a one-line banner (the package, its version, the license)
//   <name>.mjs     an ES module, for bundlers (import "@instacks/peak/csv")
// each with a source map. A script with an export (the slider, and peak.js, which carries it) is
// UMD and sets its global (window.PeakSlider); the others are an IIFE, never UMD: with an AMD loader
// on the page (RequireJS), UMD hands a script without exports to define() and it never runs.
// peak-toast.js has an export but is an IIFE too, setting window.PeakToast.
// peak.js is all of them in one file. Type declarations (src/js/*.d.ts) are copied (build:js).
import { readFileSync } from "node:fs";
import terser from "@rollup/plugin-terser";

const { version, license } = JSON.parse(readFileSync("package.json", "utf8"));

const scripts = [
  { name: "peak-scheme" },
  { name: "peak-commands" },
  { name: "peak-csv" },
  { name: "peak-copy" },
  { name: "peak-scrollspy" },
  { name: "peak-current" },
  { name: "peak-filter" },
  { name: "peak-countdown" },
  { name: "peak-form" },
  // An export, but an IIFE that sets window.PeakToast: as UMD an AMD loader would take it and it
  // would never run (its toasts would stay open)
  { name: "peak-toast", iife: "PeakToast" },
  { name: "peak-slider", global: "PeakSlider" },
  { name: "peak", global: "PeakSlider" },
];

export default scripts.map(({ name, global, iife }) => {
  const banner = `/*! @instacks/peak ${version} · ${name}.js · ${license} License · https://peakcss.com/ */`;
  // Rollup drops a header comment that sits on an import (peak.js): put it back as the banner
  const source = readFileSync(`src/js/${name}.js`, "utf8");
  const lost = /^\/\*![\s\S]*?\*\/(?=\s*import )/.exec(source);
  const readable = lost ? `${banner}\n${lost[0]}` : banner;
  const classic = global
    ? { format: "umd", name: global, exports: "default" }
    : iife
      ? { format: "iife", name: iife, exports: "default" }
      : { format: "iife" };
  return {
    input: `src/js/${name}.js`,
    output: [
      { file: `dist/${name}.js`, ...classic, banner: readable, sourcemap: true },
      // Only the banner survives: the scripts' own header comments stay in the readable file
      { file: `dist/${name}.min.js`, ...classic, banner, plugins: [terser({ format: { comments: /^! @instacks\/peak / } })], sourcemap: true },
      { file: `dist/${name}.mjs`, format: "esm", banner: readable, sourcemap: true },
    ],
  };
});
