/*!
 * peak-scheme.js: remembers Peak's light/dark switch across pages (docs: site/pages/theming.html).
 *
 * Load it in <head> as a classic script (no module, no defer), so a saved scheme is set on <html>
 * before the first paint. It wires up every <select class="peak-scheme"> (values "", "light",
 * "dark") and sets data-theme on <html> and on every .peak scope root. Without this script the
 * switch still works for the current page: Peak's CSS reads the select with :has().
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
  let saved = null;
  const read = () => {
    try {
      saved = localStorage.getItem(KEY);
    } catch {
      // Storage blocked (private mode, settings): the switch still works on this page
    }
  };
  read();

  const apply = (root) => {
    if (valid(saved)) root.setAttribute("data-theme", saved);
    else root.removeAttribute("data-theme");
  };
  const show = (select) => (select.value = valid(saved) ? saved : "");

  if (valid(saved)) apply(document.documentElement);

  each("html, .peak", (root) => saved !== null && apply(root));
  each("select.peak-scheme", (select) => saved !== null && show(select));

  const applyAll = () => {
    for (const root of [document.documentElement, ...document.querySelectorAll(".peak")]) apply(root);
    for (const select of document.querySelectorAll("select.peak-scheme")) show(select);
  };

  document.addEventListener("change", (event) => {
    if (!event.target.matches?.("select.peak-scheme")) return;
    saved = valid(event.target.value) ? event.target.value : "";
    try {
      localStorage.setItem(KEY, saved);
    } catch {
      // See above
    }
    applyAll();
  });
  // Back to a page the browser kept as it was: the scheme may have been changed on another since
  addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    read();
    if (saved !== null) applyAll();
  });
})();
