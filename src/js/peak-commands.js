/*!
 * peak-commands.js: command/commandfor and closedby="any" for browsers that don't have them yet
 * (docs: site/pages/dialogs.html), and Peak's own commands --peak-dismiss (callouts.html#banner),
 * --peak-collapse (navigation.html#collapsible-sidebar), --peak-load (elements.html#load-on-request)
 * and --peak-print (utilities.html#print).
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
 * <button command="--peak-collapse" commandfor="id"> toggles data-peak-collapsed on the element with that
 * id (a sidebar) and keeps aria-expanded of every button that controls it in step. With
 * data-peak-collapse="remember" on it, the state carries over to later pages (localStorage).
 *
 * <button command="--peak-load" commandfor="id"> loads an embed that waits to be asked (nothing
 * reaches the provider before, for privacy rules such as the GDPR): the element with that id (a
 * .peak-embed with data-peak-load) gets the content of its <template> in place of the cover with
 * the button, scripts in it included, and the focus moves to the loaded frame. A checked
 * [data-peak-remember] checkbox in it remembers the host of the template's first src
 * (localStorage "peak-loaded-hosts"), and from then on embeds from that host load at once.
 * Removing that key withdraws the consent.
 *
 * <button command="--peak-print" commandfor="id"> opens the browser's print dialog, where a visitor
 * can also save the page as a PDF (a "Download CV" button). The page is printed whole; commandfor
 * names any element (Invoker Commands need a target), e.g. the part the button belongs to.
 *
 * It also closes a [data-tooltip] with Escape (overlays.html#tooltips), which CSS can't (WCAG 1.4.13).
 */
import { each } from "./lib/each.js";

(() => {
  // Once per page, also when the script comes twice (on its own and in peak.js): its handlers
  // would run twice (a sidebar toggled open and shut again by one click)
  const once = Symbol.for("@instacks/peak/commands");
  if (globalThis[once]) return;
  globalThis[once] = true;
  const KEY = "peak-dismissed";
  const COLLAPSED = "peak-collapsed";
  const LOADED = "peak-loaded-hosts";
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
  const dismiss = (target) => {
    target.hidden = true;
    if (target.dataset.peakDismiss === "remember" && target.id) write(KEY, [...remembered(), target.id]);
  };

  const controls = (target) =>
    target.id ? document.querySelectorAll(`button[command="--peak-collapse"][commandfor="${CSS.escape(target.id)}"]`) : [];
  const expanded = (target) => {
    for (const button of controls(target)) button.setAttribute("aria-expanded", String(!target.hasAttribute("data-peak-collapsed")));
  };
  const collapse = (target) => {
    target.toggleAttribute("data-peak-collapsed");
    expanded(target);
    if (target.dataset.peakCollapse === "remember" && target.id) {
      const others = read(COLLAPSED).filter((id) => id !== target.id);
      write(COLLAPSED, target.hasAttribute("data-peak-collapsed") ? [...others, target.id] : others);
    }
  };

  const hostOf = (template) => {
    const src = template.content.querySelector("[src]")?.getAttribute("src");
    try {
      return src ? new URL(src, location.href).host : "";
    } catch {
      return "";
    }
  };
  const WAITING = "[data-peak-load]:not([data-peak-load='loaded'])";
  const load = (target, focus = true) => {
    const template = target.querySelector(":scope > template");
    if (!template) return;
    if (target.querySelector("[data-peak-remember]")?.checked) {
      const host = hostOf(template);
      if (host) {
        write(LOADED, [...read(LOADED), host]);
        // The others of that host on this page too, as on every page from now on
        queueMicrotask(() => {
          for (const other of document.querySelectorAll(WAITING)) {
            const waiting = other.querySelector(":scope > template");
            if (waiting && hostOf(waiting) === host) load(other, false);
          }
        });
      }
    }
    const content = document.importNode(template.content, true);
    // A cloned script doesn't always run: a new one does (an embed code's loader)
    for (const old of content.querySelectorAll("script")) {
      const script = document.createElement("script");
      for (const { name, value } of old.attributes) script.setAttribute(name, value);
      script.textContent = old.textContent;
      // A created script is async by default: several would run in any order
      script.async = old.hasAttribute("async");
      old.replaceWith(script);
    }
    const hadFocus = target.contains(document.activeElement);
    target.replaceChildren(content);
    target.setAttribute("data-peak-load", "loaded");
    if (focus && hadFocus) target.querySelector("iframe, video, audio, a[href], button, [tabindex]")?.focus();
  };

  // Embeds of a host that was remembered, sidebars collapsed on earlier pages, and every toggle's
  // aria-expanded from the start
  each(WAITING, (target) => {
    const template = target.querySelector(":scope > template");
    if (template && read(LOADED).includes(hostOf(template))) load(target, false);
  });
  each("[data-peak-collapse='remember'][id]", (target) => {
    if (!read(COLLAPSED).includes(target.id)) return;
    target.setAttribute("data-peak-collapsed", "");
    expanded(target);
  });
  each('button[command="--peak-collapse"][commandfor]', (button) => {
    const target = document.getElementById(button.getAttribute("commandfor"));
    if (target) button.setAttribute("aria-expanded", String(!target.hasAttribute("data-peak-collapsed")));
  });

  // Remembered ones: a style rule now (before they are parsed), the hidden attribute once they are
  const ids = remembered();
  if (ids.length) {
    const style = document.createElement("style");
    style.textContent = ids.map((id) => `[id="${CSS.escape(id)}"][data-peak-dismiss="remember"]{display:none!important}`).join("");
    document.head.append(style);
  }
  each('[data-peak-dismiss="remember"][id]', (el) => {
    if (remembered().includes(el.id)) el.hidden = true;
  });

  // Browsers with Invoker Commands send custom commands as a command event to the target
  document.addEventListener(
    "command",
    (event) => {
      // A cancelled command does nothing (a toggle must not run twice)
      if (event.defaultPrevented) return;
      if (event.command === "--peak-dismiss") dismiss(event.target);
      else if (event.command === "--peak-collapse") collapse(event.target);
      else if (event.command === "--peak-load") load(event.target);
      else if (event.command === "--peak-print") print();
    },
    true,
  );

  // A tooltip closed with Escape stays closed until neither the pointer nor the focus is on its
  // element. The key keeps its other effects: a dialog around it closes too.
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape") return;
      for (const el of document.querySelectorAll("[data-tooltip]:is(:hover, :focus):not([data-peak-tooltip-closed])")) {
        el.setAttribute("data-peak-tooltip-closed", "");
        const left = () => {
          if (el.matches(":hover, :focus")) return;
          el.removeAttribute("data-peak-tooltip-closed");
          el.removeEventListener("pointerleave", left);
          el.removeEventListener("blur", left);
        };
        el.addEventListener("pointerleave", left);
        el.addEventListener("blur", left);
      }
    },
    true,
  );

  // As dialog.requestClose(): a cancel handler may keep it open
  const requestClose = (dialog, value) => {
    if (dialog.requestClose) dialog.requestClose(value);
    else if (dialog.dispatchEvent(new Event("cancel", { cancelable: true }))) dialog.close(value);
  };

  if (!("command" in HTMLButtonElement.prototype)) {
    document.addEventListener("click", (event) => {
      const button = event.target.closest?.("button[commandfor]");
      if (!button || event.defaultPrevented) return;
      // Without a type, a button with a command doesn't send its form
      if (button.form && !button.hasAttribute("type")) event.preventDefault();
      const target = document.getElementById(button.getAttribute("commandfor"));
      const command = button.getAttribute("command");
      if (!target) return;
      if (command === "--peak-dismiss") dismiss(target);
      else if (command === "--peak-collapse") collapse(target);
      else if (command === "--peak-load") load(target);
      else if (command === "--peak-print") print();
      else if (target instanceof HTMLDialogElement && command === "show-modal") target.open || target.showModal();
      else if (target instanceof HTMLDialogElement && command === "close") target.close(button.value || undefined);
      else if (target instanceof HTMLDialogElement && command === "request-close") target.open && requestClose(target, button.value || undefined);
      else if (!target.popover) return;
      else if (command === "toggle-popover") target.togglePopover();
      else if (command === "show-popover") target.matches(":popover-open") || target.showPopover();
      else if (command === "hide-popover") target.matches(":popover-open") && target.hidePopover();
    });
  }

  // closedby="any": a click on the dialog's own box outside its content (the backdrop) closes it
  if (typeof HTMLDialogElement !== "undefined" && !("closedBy" in HTMLDialogElement.prototype)) {
    // A press inside that is let go outside (selecting text) is a click on the dialog too: not that
    let pressed = null;
    document.addEventListener("pointerdown", (event) => (pressed = event.target), true);
    document.addEventListener("click", (event) => {
      const dialog = event.target;
      if (dialog instanceof HTMLDialogElement && dialog === pressed && dialog.open && dialog.getAttribute("closedby") === "any") requestClose(dialog);
    });
  }
})();
