/*!
 * peak-commands.js: command/commandfor and closedby="any" for browsers that don't have them yet
 * (docs: site/pages/dialogs.html), and Peak's own commands --peak-dismiss (callouts.html#banner)
 * and --peak-collapse (navigation.html#collapsible-sidebar).
 *
 * Peak's dialogs and drawers open and close with attributes only (Invoker Commands,
 * <button command="show-modal" commandfor="id">), which reached the major browsers during 2025,
 * after Peak's browser baseline. Load this anywhere on the page (defer is fine) to make those
 * buttons work in older browsers too. Where the browser has both features that part does nothing.
 *
 * <button command="--peak-dismiss" commandfor="id"> hides the element with that id (a banner).
 * With data-peak-dismiss="remember" on it, it stays hidden on later pages too (localStorage, by
 * id: give a new announcement a new id). Load the script without defer to hide a remembered one
 * before the first paint.
 *
 * <button command="--peak-collapse" commandfor="id"> toggles data-collapsed on the element with that
 * id (a sidebar) and keeps aria-expanded of every button that controls it in step. With
 * data-peak-collapse="remember" on it, the state carries over to later pages (localStorage).
 */
(() => {
  const KEY = "peak-dismissed";
  const COLLAPSED = "peak-collapsed";
  const read = (key) => {
    try {
      const list = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(list) ? list.filter((id) => typeof id === "string") : [];
    } catch {
      return [];
    }
  };
  const write = (key, list) => {
    try {
      localStorage.setItem(key, JSON.stringify([...new Set(list)]));
    } catch {
      // Storage blocked: this page only
    }
  };
  const remembered = () => read(KEY);
  const ready = (fn) => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", fn) : fn());
  const dismiss = (target) => {
    target.hidden = true;
    if (target.dataset.peakDismiss === "remember" && target.id) write(KEY, [...remembered(), target.id]);
  };

  const controls = (target) =>
    target.id ? document.querySelectorAll(`button[command="--peak-collapse"][commandfor="${CSS.escape(target.id)}"]`) : [];
  const expanded = (target) => {
    for (const button of controls(target)) button.setAttribute("aria-expanded", String(!target.hasAttribute("data-collapsed")));
  };
  const collapse = (target) => {
    target.toggleAttribute("data-collapsed");
    expanded(target);
    if (target.dataset.peakCollapse === "remember" && target.id) {
      const others = read(COLLAPSED).filter((id) => id !== target.id);
      write(COLLAPSED, target.hasAttribute("data-collapsed") ? [...others, target.id] : others);
    }
  };

  // Collapsed ones from earlier pages, and every toggle's aria-expanded from the start
  ready(() => {
    for (const id of read(COLLAPSED)) {
      const el = document.getElementById(id);
      if (el?.dataset.peakCollapse === "remember") el.setAttribute("data-collapsed", "");
    }
    for (const button of document.querySelectorAll('button[command="--peak-collapse"][commandfor]')) {
      const target = document.getElementById(button.getAttribute("commandfor"));
      if (target) button.setAttribute("aria-expanded", String(!target.hasAttribute("data-collapsed")));
    }
  });

  // Remembered ones: a style rule now (before they are parsed), the hidden attribute once they are
  const ids = remembered();
  if (ids.length) {
    const style = document.createElement("style");
    style.textContent = ids.map((id) => `[id="${CSS.escape(id)}"][data-peak-dismiss="remember"]{display:none!important}`).join("");
    document.head.append(style);
    const hide = () => {
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el?.dataset.peakDismiss === "remember") el.hidden = true;
      }
    };
    ready(hide);
  }

  // Browsers with Invoker Commands send custom commands as a command event to the target
  document.addEventListener(
    "command",
    (event) => {
      // A cancelled command does nothing (a toggle must not run twice)
      if (event.defaultPrevented) return;
      if (event.command === "--peak-dismiss") dismiss(event.target);
      else if (event.command === "--peak-collapse") collapse(event.target);
    },
    true,
  );

  if (!("command" in HTMLButtonElement.prototype)) {
    document.addEventListener("click", (event) => {
      const button = event.target.closest?.("button[commandfor]");
      if (!button) return;
      const target = document.getElementById(button.getAttribute("commandfor"));
      const command = button.getAttribute("command");
      if (!target) return;
      if (command === "--peak-dismiss") dismiss(target);
      else if (command === "--peak-collapse") collapse(target);
      else if (command === "show-modal") target.showModal();
      else if (command === "close") target.close(button.value || undefined);
      else if (command === "request-close") (target.requestClose ?? target.close).call(target);
      else if (command === "toggle-popover") target.togglePopover();
      else if (command === "show-popover") target.showPopover();
      else if (command === "hide-popover") target.hidePopover();
    });
  }

  // closedby="any": a click on the dialog's own box outside its content (the backdrop) closes it
  if (typeof HTMLDialogElement !== "undefined" && !("closedBy" in HTMLDialogElement.prototype)) {
    document.addEventListener("click", (event) => {
      const dialog = event.target;
      if (dialog instanceof HTMLDialogElement && dialog.open && dialog.getAttribute("closedby") === "any") dialog.close();
    });
  }
})();
