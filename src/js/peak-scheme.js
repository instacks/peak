/*!
 * peak-scheme.js: the light/dark switch, remembered across pages (docs: site/pages/theming.html).
 *
 * Load it in <head> as a classic script (no module, no defer), so a saved scheme is set on <html>
 * before the first paint. It wires up two kinds of switch, and sets data-theme on <html> and on
 * every .peak scope root:
 *   <button type="button" class="peak-scheme" aria-label="Dark mode"></button>
 *     a sun or a moon; one click turns dark mode on or off. aria-pressed says whether it is on
 *   <select class="peak-scheme"> with the values "", "light" and "dark"
 *     works for the current page without this script, too: Peak's CSS reads it with :has()
 */
import { each } from "./lib/each.js";

(() => {
  // Once per page, also when the script comes twice (on its own and in peak.js): its handlers
  // would run twice (a sidebar toggled open and shut again by one click)
  const once = Symbol.for("@instacks/peak/scheme");
  if (globalThis[once]) return;
  globalThis[once] = true;
  const KEY = "peak-scheme";
  const valid = (value) => value === "light" || value === "dark";
  const system = matchMedia("(prefers-color-scheme: dark)");
  // null: nothing chosen, the page's own scheme. "": Auto was chosen, the system's
  let saved = null;
  const read = () => {
    try {
      saved = localStorage.getItem(KEY);
    } catch {
      // Storage blocked (private mode, settings): the switch still works on this page
    }
  };
  read();
  const save = (value) => {
    saved = value;
    try {
      if (value === null) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, value);
    } catch {
      // See above
    }
    applyAll();
  };

  // The data-theme each root came with, to go back to
  const own = new WeakMap();
  const apply = (root) => {
    if (!own.has(root)) own.set(root, root.getAttribute("data-theme"));
    const theme = saved === null ? own.get(root) : valid(saved) ? saved : null;
    if (theme === null) root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", theme);
  };
  // The scheme of a page on which nothing is chosen, and the one it has now
  const preset = () => {
    const theme = own.get(document.documentElement);
    return valid(theme) ? theme : system.matches ? "dark" : "light";
  };
  const current = () => (valid(saved) ? saved : saved === null ? preset() : system.matches ? "dark" : "light");

  const show = (control) => {
    if (control.matches("button")) control.setAttribute("aria-pressed", String(current() === "dark"));
    else if (saved !== null) control.value = valid(saved) ? saved : "";
    else control.selectedIndex = Math.max(0, [...control.options].findIndex((option) => option.defaultSelected));
  };

  const SWITCH = "select.peak-scheme, button.peak-scheme";
  apply(document.documentElement);
  each("html, .peak", apply);
  // A select nothing was saved for keeps what the browser restored
  each(SWITCH, (control) => (saved !== null || control.matches("button")) && show(control));

  const showAll = () => document.querySelectorAll(SWITCH).forEach(show);
  const applyAll = () => {
    for (const root of [document.documentElement, ...document.querySelectorAll(".peak")]) apply(root);
    showAll();
  };

  document.addEventListener("change", (event) => {
    if (event.target.matches?.("select.peak-scheme")) save(valid(event.target.value) ? event.target.value : "");
  });
  // Back at the scheme the page has anyway, the choice is forgotten: the page follows the system
  // again, without a third state to click through
  document.addEventListener("click", (event) => {
    if (!event.target.closest?.("button.peak-scheme")) return;
    const next = current() === "dark" ? "light" : "dark";
    save(next === preset() ? null : next);
  });
  system.addEventListener("change", () => document.querySelectorAll("button.peak-scheme").forEach(show));
  // Back to a page the browser kept as it was: the scheme may have been changed on another since
  addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    const before = saved;
    read();
    if (saved !== null || before !== null) applyAll();
    else showAll();
  });
})();
