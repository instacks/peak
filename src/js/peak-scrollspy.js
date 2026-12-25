/*!
 * peak-scrollspy.js: marks the section being read in a table of contents or any nav of links to
 * the page's own sections (docs: site/pages/navigation.html#scrollspy). Load it anywhere on the
 * page (defer is fine).
 *
 *   <nav class="peak-toc" aria-label="On this page" data-peak-scrollspy>
 *     <ul><li><a href="#install">Install</a></li> …</ul>
 *   </nav>
 *
 * Every link in it to an element on this page (href="#id") watches that element. The link of the
 * last one whose top has passed a line near the top of the window gets aria-current="true", which
 * Peak styles in a table of contents, a sidebar nav, the site nav and a tab nav. The line sits a
 * quarter of the way down the window, below a sticky header (the target's scroll-margin and
 * the page's scroll-padding). At the end of the page the last section counts, as it may be too
 * short to reach the line; above the first, none. A link clicked (or a #hash opened) stays marked
 * while its section is in view. A long table of contents or a row of tabs that scrolls on its own
 * keeps the marked link in view. It works the same when the content scrolls in a box of its own (an app shell).
 * Other links and aria-current="page" are left alone. Without the script no link is marked.
 */
import { changed, each } from "./lib/each.js";

(() => {
  // Once per page, also when the script comes twice (on its own and in peak.js): two would mark
  // and unmark the same links
  const once = Symbol.for("@instacks/peak/scrollspy");
  if (globalThis[once]) return;
  globalThis[once] = true;
  let navs = [];
  let pinned = null;
  let frame = 0;
  let stale = false;

  const scrolls = (el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight;
  // The box that scrolls the sections: the page, or an ancestor that scrolls (an app shell's main)
  const scrollerOf = (el) => {
    for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) if (scrolls(p)) return p;
    return document.scrollingElement || document.documentElement;
  };
  const px = (value) => parseFloat(value) || 0;
  const decode = (id) => {
    try {
      return decodeURIComponent(id);
    } catch {
      // A malformed escape: the id as written
      return id;
    }
  };

  const collect = () => {
    stale = false;
    navs = [...document.querySelectorAll("[data-peak-scrollspy]")]
      .map((nav) => {
        const links = [];
        for (const a of nav.querySelectorAll('a[href^="#"]')) {
          const id = decode(a.getAttribute("href").slice(1));
          const target = id && document.getElementById(id);
          if (target) links.push({ a, target });
        }
        // In page order: a table of contents in another order still marks the section being read
        links.sort((x, y) => (x.target.compareDocumentPosition(y.target) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
        return links.length ? { nav, links } : null;
      })
      .filter(Boolean);
  };

  // Not in a closed dialog, or hidden (a filter, a tab): its position would read as 0, passed
  const shown = (el) => el.getClientRects().length > 0;

  const current = (spy) => {
    const links = spy.links.filter((l) => shown(l.target));
    if (!links.length) return null;
    // Looked up each time: what scrolls changes with its content, and as a dialog opens
    const scroller = scrollerOf(links[0].target);
    const page = scroller === document.scrollingElement || scroller === document.documentElement;
    const top = page ? 0 : scroller.getBoundingClientRect().top + scroller.clientTop;
    const height = page ? innerHeight : scroller.clientHeight;
    const padding = px(getComputedStyle(scroller).scrollPaddingTop);
    if (pinned) {
      const hit = links.find((l) => l.target === pinned);
      if (hit) {
        const r = pinned.getBoundingClientRect();
        if (r.top < top + height && r.bottom > top) return hit;
      }
    }
    // At the end: the last section, which may be too short to reach the line
    if (scroller.scrollHeight > scroller.clientHeight + 1 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2) return links.at(-1);
    let found = null;
    for (const link of links) {
      const offset = padding + px(getComputedStyle(link.target).scrollMarginTop);
      const line = offset + (height - offset) / 4;
      if (link.target.getBoundingClientRect().top - top <= line) found = link;
      else break;
    }
    return found;
  };

  // A nav that scrolls on its own shows the marked link; never scrolls the page
  const reveal = (nav, a) => {
    for (let box = a.parentElement; box && box !== nav.parentElement; box = box.parentElement) {
      const r = a.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      // A row that scrolls sideways (a tab nav on a phone); by distances, so right to left as well
      if (/(auto|scroll)/.test(getComputedStyle(box).overflowX) && box.scrollWidth > box.clientWidth) {
        if (r.left < b.left) box.scrollLeft -= b.left - r.left;
        else if (r.right > b.right) box.scrollLeft += r.right - b.right;
      }
      if (!scrolls(box)) continue;
      if (r.top < b.top) box.scrollTop -= b.top - r.top;
      else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom;
      return;
    }
  };

  const update = () => {
    frame = 0;
    if (stale) collect();
    for (const spy of navs) {
      const hit = current(spy);
      for (const { a } of spy.links) {
        if (hit && a === hit.a) {
          if (a.getAttribute("aria-current") !== "true") {
            a.setAttribute("aria-current", "true");
            reveal(spy.nav, a);
          }
        } else if (a.getAttribute("aria-current") === "true") a.removeAttribute("aria-current");
      }
    }
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };

  const pin = (id) => {
    const target = id && document.getElementById(id);
    pinned = target && navs.some((spy) => spy.links.some((l) => l.target === target)) ? target : null;
    schedule();
  };
  const hash = () => decode(location.hash.slice(1));

  // The visitor scrolling on their own ends a pin
  const unpin = () => {
    if (pinned) {
      pinned = null;
      schedule();
    }
  };

  let started = false;
  const start = () => {
    started = true;
    collect();
    pin(hash());
    // Capture: the scroll of a box of its own (an app shell's main) doesn't bubble
    document.addEventListener("scroll", schedule, { capture: true, passive: true });
    addEventListener("resize", schedule, { passive: true });
    addEventListener("load", schedule);
    // A dialog, details or popover opened or closed
    document.addEventListener("toggle", schedule, true);
    new MutationObserver(schedule).observe(document, { subtree: true, attributes: true, attributeFilter: ["open", "hidden"] });
    addEventListener("hashchange", () => pin(hash()));
    document.addEventListener("click", (event) => {
      const a = event.target.closest?.('[data-peak-scrollspy] a[href^="#"]');
      if (a) pin(decode(a.getAttribute("href").slice(1)));
    });
    for (const type of ["wheel", "touchstart", "keydown"]) addEventListener(type, unpin, { passive: true });
    update();
  };

  // Nothing is watched on a page without such a nav. Sections may come and go: collected anew
  each("[data-peak-scrollspy]", () => started || start());
  changed(() => {
    if (!started) return;
    stale = true;
    schedule();
  });
})();
