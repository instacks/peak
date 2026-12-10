/*!
 * peak-commands.js: command/commandfor and closedby="any" for browsers that don't have them yet
 * (docs: site/pages/dialogs.html), and Peak's own command --peak-dismiss (callouts.html#banner).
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
 */
(() => {
  const KEY = "peak-dismissed";
  const remembered = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY) || "[]");
    } catch {
      return [];
    }
  };
  const dismiss = (target) => {
    target.hidden = true;
    if (target.dataset.peakDismiss === "remember" && target.id) {
      try {
        localStorage.setItem(KEY, JSON.stringify([...new Set([...remembered(), target.id])]));
      } catch {
        // Storage blocked: hidden on this page only
      }
    }
  };

  // Remembered ones: a style rule now (before they are parsed), the hidden attribute once they are
  const ids = remembered().filter((id) => typeof id === "string");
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
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", hide);
    else hide();
  }

  // Browsers with Invoker Commands send custom commands as a command event to the target
  document.addEventListener(
    "command",
    (event) => {
      if (event.command === "--peak-dismiss") dismiss(event.target);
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
