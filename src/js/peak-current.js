/*!
 * peak-current.js: marks the links to the page you are on (docs:
 * site/pages/navigation.html#current-page). Load it anywhere on the page (defer is fine).
 *
 *   <nav class="peak-site-nav" aria-label="Main" data-peak-current>
 *     <ul><li><a href="/">Home</a></li><li><a href="/shop/">Shop</a></li></ul>
 *   </nav>
 *
 * For a menu that is the same on every page (an include, a page builder's shared part), where
 * nothing can write aria-current="page" into the right link. Every link in it whose address is
 * this page's gets it; /shop/, /shop and /shop/index.html are the same page. A link with a query
 * (?page=2) needs the same query; a link to a place on a page (#contact), one to another site and
 * one with an aria-current of its own are left alone, and so is what has
 * data-peak-current="off", a link or a part of the menu. Without the script no link is marked.
 */
import { changed, each } from "./lib/each.js";

(() => {
  // Once per page, also when the script comes twice (on its own and in peak.js)
  const once = Symbol.for("@instacks/peak/current");
  if (globalThis[once]) return;
  globalThis[once] = true;

  const page = (path) => {
    try {
      path = decodeURIComponent(path);
    } catch {
      // A malformed escape: compared as written
    }
    return path.replace(/\/index\.(html?|php)$/i, "").replace(/\/+$/, "");
  };

  const mark = () => {
    for (const a of document.querySelectorAll("[data-peak-current] a[href]")) {
      if (a.hasAttribute("aria-current") || a.closest("[data-peak-current]").dataset.peakCurrent === "off") continue;
      // protocol and host: a file's origin is "null", the same for every site
      if (a.hash || a.getAttribute("href").includes("#") || a.protocol !== location.protocol || a.host !== location.host) continue;
      if (page(a.pathname) === page(location.pathname) && (!a.search || a.search === location.search)) a.setAttribute("aria-current", "page");
    }
  };

  let started = false;
  each("[data-peak-current]", () => {
    started = true;
    mark();
  });
  changed(() => started && mark());
})();
