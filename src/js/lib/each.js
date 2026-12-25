// Shared by Peak's scripts (rollup puts it into each): starting what is on the page, and what comes
// later. Not a script of its own.

const watched = [];
const listeners = [];
let observer;

const ready = (fn) => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", fn, { once: true }) : fn());
const run = (root, { selector, fn, seen }) => {
  for (const el of [...(root.matches?.(selector) ? [root] : []), ...root.querySelectorAll(selector)]) {
    if (seen.has(el)) continue;
    seen.add(el);
    fn(el);
  }
};
const observe = () => {
  observer ??= new MutationObserver((changes) => {
    const added = new Set();
    let elements = false;
    for (const { addedNodes, removedNodes } of changes) {
      for (const node of addedNodes) if (node.nodeType === Node.ELEMENT_NODE) added.add(node);
      elements ||= [...removedNodes].some((node) => node.nodeType === Node.ELEMENT_NODE);
    }
    for (const entry of watched) for (const node of added) if (node.isConnected) run(node, entry);
    if (added.size || elements) for (const fn of listeners) fn();
  });
  observer.observe(document, { childList: true, subtree: true });
};

/**
 * Calls fn once for every element that matches: those in the page as soon as it is parsed, then
 * those added to it (content a script loads, a page swapped without a full load), before they are
 * painted. An element that is moved, or taken out and put back, isn't started again.
 */
export const each = (selector, fn) =>
  ready(() => {
    const entry = { selector, fn, seen: new WeakSet() };
    run(document, entry);
    watched.push(entry);
    observe();
  });

/** Calls fn after elements were added to the page or taken out of it */
export const changed = (fn) =>
  ready(() => {
    listeners.push(fn);
    observe();
  });
