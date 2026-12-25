/*!
 * peak-toast.js: toasts that close by themselves, shown by a button, by the page's address or by a
 * script, several at once stacked in the corner (docs: site/pages/callouts.html#toast-script).
 * Load it anywhere on the page (defer is fine).
 *
 *   <button type="button" data-peak-toast="saved">Save</button>
 *   <div id="saved" class="peak-toast success" popover="manual" role="status" data-peak-toast-duration="4000">
 *     Saved. <button rel="prev" aria-label="Close" popovertarget="saved" popovertargetaction="hide"></button>
 *   </div>
 *
 *   PeakToast.show({ message: "Saved.", variant: "success" });
 *
 * data-peak-toast="<id>" on a button shows that toast when clicked, whatever else the button does:
 * a button with command="close" closes its dialog and shows the toast. On a form, it shows the
 * toast when the form is sent, so only once it's valid (an invalid form is never sent, by the
 * browser or by peak-form.js): for a form that stays on the page (method="dialog", or sent by a
 * script); after a form that loads another page, use data-peak-toast-open there. data-peak-toast-open on a
 * toast shows it when the page opens; with a value, only when the address has that parameter
 * (data-peak-toast-open="sent" for /contact/?sent, where a form's service sends the visitor
 * back), which is then taken out of the address so a reload doesn't show it again.
 *
 * data-peak-toast-duration="<milliseconds>" closes the toast after that time, at least 2 seconds.
 * The time stops while the pointer is over the toast, while the focus is in it, and while the
 * tab is in the background. A toast with a link or a button of its own, other than its × close
 * button (rel="prev" or .close), never closes by itself, even an Undo that also closes the
 * toast: a visitor must be able to take as long as they need (WCAG 2.2.1).
 *
 * PeakToast.show({ message, variant, duration, close }) makes a toast and shows it, and removes it
 * once it closes: message is text (or a node), variant one of Peak's colors (success, danger,
 * ...), duration in milliseconds (5000 by default; 0 keeps it open), close the close button's
 * label ("Close"). PeakToast.show(element or id) shows a toast already in the page, and
 * PeakToast.hide(element or id) closes one. Both return the toast.
 *
 * Every toast that opens, however it was opened, is read out: the script says its text in a
 * status message of its own (or an alert, for a toast with role="alert"), since screen readers
 * don't reliably read a popover's live region as it appears; it takes the role off the toasts, so
 * nothing is read twice. Toasts open at the same time stack in their corner, the newest nearest
 * to it (--peak-toast-offset, set by the script).
 */
import { announcer, topDialog } from "./lib/announce.js";
import { each } from "./lib/each.js";

// Once per page, also when the script comes twice (on its own and in peak.js): one click would
// show a toast twice and start two timers; a second copy hands out the first one's methods
const once = Symbol.for("@instacks/peak/toast");
const PeakToast = globalThis[once] ?? (globalThis[once] = create());
// peak.js carries it without being its export (that is the slider): the global is set here too
if (typeof window !== "undefined") window.PeakToast ??= PeakToast;
export default PeakToast;

function create() {
  if (typeof document === "undefined") return { show: () => null, hide: () => null };

  const MIN = 2000;
  const DEFAULT = 5000;
  const GAP = 8;
  const TOAST = ".peak-toast[popover]";
  // Only the × close button: an Undo that also closes the toast is still an action of its own
  const CLOSE = ':is(button, a):is([rel="prev"], .close)';

  const toastOf = (target) => {
    if (typeof target !== "string") return target;
    // One that was moved into a dialog the page has since removed is still there to show
    return document.getElementById(target) ?? [...homes.keys()].find((toast) => toast.id === target) ?? null;
  };
  // In the scoped build Peak's classes reach only what is in a .peak: <body>, or else the first one
  const root = () => (document.body.closest(".peak") ? document.body : (document.querySelector(".peak") ?? document.body));
  const isOpen = (toast) => toast.matches(":popover-open");
  const hasAction = (toast) =>
    [...toast.querySelectorAll("a[href], button, input, select, textarea, [tabindex]")].some((el) => !el.matches(CLOSE));

  // ---------------------------------------------------------------------------------------------
  // Read out: a status message and an alert of the script's own

  const regions = { status: announcer(), alert: announcer("alert") };
  const textOf = (toast) => {
    const copy = toast.cloneNode(true);
    copy.querySelectorAll('button, [aria-hidden="true"]').forEach((el) => el.remove());
    return copy.textContent.replace(/\s+/g, " ").trim();
  };
  const roles = new WeakMap();
  // The role comes off once the script looks after the toast: its own region reads it
  const adopt = (toast) => {
    if (roles.has(toast)) return;
    const role = toast.getAttribute("role");
    roles.set(toast, role === "alert" ? "alert" : "status");
    if (role === "status" || role === "alert") toast.removeAttribute("role");
  };
  // Toasts that open together are said together: a second text would replace the first
  const said = { status: [], alert: [] };
  const announce = (toast) => {
    const role = roles.get(toast);
    const text = textOf(toast);
    if (!text) return;
    if (!said[role].length) setTimeout(() => (said[role] = []), 50);
    said[role].push(text);
    regions[role](said[role].join(" "));
  };

  // ---------------------------------------------------------------------------------------------
  // Closing by itself

  const timers = new Map();
  const durationOf = (toast) => {
    const value = toast.getAttribute("data-peak-toast-duration");
    if (value === null || value.trim() === "") return 0;
    const ms = Number(value);
    return ms > 0 ? Math.max(MIN, ms) : 0;
  };
  const run = (toast) => {
    const t = timers.get(toast);
    if (!t || t.holds.size || t.timer) return;
    t.since = Date.now();
    t.timer = setTimeout(() => hide(toast), t.left);
  };
  const hold = (toast, reason) => {
    const t = timers.get(toast);
    if (!t) return;
    t.holds.add(reason);
    if (!t.timer) return;
    clearTimeout(t.timer);
    t.timer = null;
    t.left = Math.max(0, t.left - (Date.now() - t.since));
  };
  const release = (toast, reason) => {
    const t = timers.get(toast);
    if (!t) return;
    t.holds.delete(reason);
    run(toast);
  };
  const schedule = (toast) => {
    clearTimeout(timers.get(toast)?.timer);
    timers.delete(toast);
    const ms = durationOf(toast);
    if (!ms || hasAction(toast)) return;
    const holds = new Set();
    if (toast.matches(":hover")) holds.add("pointer");
    if (toast.matches(":focus-within")) holds.add("focus");
    if (document.hidden) holds.add("hidden");
    timers.set(toast, { left: ms, since: 0, timer: null, holds });
    run(toast);
  };

  // ---------------------------------------------------------------------------------------------
  // Stacking: the open toasts of a corner, the newest nearest to it

  let opened = 0;
  const order = new WeakMap();
  const cornerOf = (toast) => {
    const style = getComputedStyle(toast);
    return `${style.insetBlockEnd === "auto" ? "top" : "bottom"} ${style.insetInlineEnd === "auto" ? "start" : "end"}`;
  };
  const restack = () => {
    const open = [...document.querySelectorAll(TOAST)].filter(isOpen);
    const corners = new Map();
    for (const toast of open) {
      const corner = cornerOf(toast);
      if (!corners.has(corner)) corners.set(corner, []);
      corners.get(corner).push(toast);
    }
    for (const toasts of corners.values()) {
      toasts.sort((a, b) => (order.get(b) ?? 0) - (order.get(a) ?? 0));
      let offset = 0;
      for (const toast of toasts) {
        toast.style.setProperty("--peak-toast-offset", `${offset}px`);
        offset += toast.offsetHeight + GAP;
      }
    }
  };

  // ---------------------------------------------------------------------------------------------
  // Where it is: a modal dialog makes everything outside it inert, so an open toast moves into the
  // one on top, and out of a dialog that closes. A toast of the page goes back to its place.

  const homes = new Map(); // a toast that was moved → a comment at its own place
  const live = new WeakSet(); // open, and read out
  const moved = new WeakSet(); // shown again by a move: not a toast that opens
  const inClosed = (node) => (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement)?.closest("dialog:not([open])");
  const move = (toast, put) => {
    const open = isOpen(toast);
    put(toast);
    if (!open) return;
    // Taking it out of the document closed it; shown again without its transition, as if it had stayed
    if (live.has(toast)) moved.add(toast);
    const { transition } = toast.style;
    toast.style.transition = "none";
    toast.showPopover();
    toast.getBoundingClientRect();
    toast.style.transition = transition;
  };
  const goHome = (toast) => {
    const home = homes.get(toast);
    if (!home) return;
    homes.delete(toast);
    if (home.isConnected) move(toast, (t) => home.replaceWith(t));
    else move(toast, (t) => root().append(t));
  };
  const place = (toast) => {
    const dialog = topDialog();
    if (dialog ? dialog.contains(toast) && !inClosed(toast) : !homes.has(toast) && !inClosed(toast)) return;
    const home = homes.get(toast);
    if (!dialog && home?.isConnected && !inClosed(home)) return goHome(toast);
    if (!home && !made.has(toast)) {
      const mark = document.createComment(" toast ");
      toast.before(mark);
      homes.set(toast, mark);
    }
    move(toast, (t) => (dialog ?? root()).append(t));
  };
  // Every way a dialog opens or closes changes its open attribute; seen before the next paint
  new MutationObserver((changes) => {
    if (!changes.some(({ target }) => target.localName === "dialog")) return;
    for (const toast of document.querySelectorAll(TOAST)) if (isOpen(toast)) place(toast);
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ["open"] });

  // ---------------------------------------------------------------------------------------------

  const made = new WeakSet();
  const show = (target) => {
    if (target && typeof target === "object" && !(target instanceof Element)) return make(target);
    const toast = toastOf(target);
    if (!toast?.matches?.(TOAST)) return null;
    adopt(toast);
    // Shown again while it is open: read out and timed anew
    if (isOpen(toast)) opening(toast);
    else {
      place(toast);
      toast.showPopover();
    }
    return toast;
  };
  const hide = (target) => {
    const toast = toastOf(target);
    if (toast?.matches?.(TOAST) && isOpen(toast)) toast.hidePopover();
    return toast ?? null;
  };
  const make = ({ message = "", variant = "", duration = DEFAULT, close = "Close" } = {}) => {
    const toast = document.createElement("div");
    toast.className = `peak-toast ${variant}`.trim();
    toast.setAttribute("popover", "manual");
    if (duration > 0) toast.setAttribute("data-peak-toast-duration", String(duration));
    toast.append(message instanceof Node ? message : document.createTextNode(String(message)));
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("rel", "prev");
    button.setAttribute("aria-label", close);
    button.addEventListener("click", () => hide(toast));
    toast.append(" ", button);
    roles.set(toast, variant === "danger" ? "alert" : "status");
    made.add(toast);
    (topDialog() ?? root()).append(toast);
    toast.showPopover();
    return toast;
  };

  const opening = (toast) => {
    adopt(toast);
    // Opened by something else (popovertarget, a script of the page) outside the open dialog
    place(toast);
    live.add(toast);
    order.set(toast, ++opened);
    announce(toast);
    schedule(toast);
    restack();
  };
  const closing = (toast) => {
    clearTimeout(timers.get(toast)?.timer);
    timers.delete(toast);
    live.delete(toast);
    moved.delete(toast);
    restack();
    if (!made.has(toast) && !homes.has(toast)) return;
    // After its exit transition (starting-style.css)
    const done = () => {
      if (isOpen(toast)) return;
      if (made.has(toast)) toast.remove();
      else goHome(toast);
    };
    Promise.all(toast.getAnimations().map((a) => a.finished)).then(done, done);
  };

  // toggle doesn't bubble: caught on the way down
  document.addEventListener(
    "toggle",
    (event) => {
      const toast = event.target;
      if (!toast.matches?.(TOAST)) return;
      if (event.newState === "open" && moved.delete(toast)) restack();
      else if (event.newState === "open") opening(toast);
      else closing(toast);
    },
    true,
  );
  // A form's data-peak-toast is for its submit, not for every click inside it
  document.addEventListener("click", (event) => {
    const button = event.target.closest?.("[data-peak-toast]:not(form)");
    // aria-disabled: such as the button of a form that is being sent (peak-form.js)
    if (button && button.getAttribute("aria-disabled") !== "true") show(button.getAttribute("data-peak-toast"));
  });
  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (form.matches?.("form[data-peak-toast]")) show(form.getAttribute("data-peak-toast"));
  });
  document.addEventListener("pointerover", (event) => {
    const toast = event.target.closest?.(TOAST);
    if (toast) hold(toast, "pointer");
  });
  document.addEventListener("pointerout", (event) => {
    const toast = event.target.closest?.(TOAST);
    if (toast && !toast.contains(event.relatedTarget)) release(toast, "pointer");
  });
  document.addEventListener("focusin", (event) => {
    const toast = event.target.closest?.(TOAST);
    if (toast) hold(toast, "focus");
  });
  // Closed with the focus in it (its × from the keyboard), the focus goes back to where it came
  // from: the browser does that for other popovers, not for manual ones
  const from = new WeakMap();
  let last = null;
  document.addEventListener("focusin", (event) => {
    const toast = event.target.closest?.(TOAST);
    if (!toast) last = event.target;
    else if (!toast.contains(event.relatedTarget)) from.set(toast, last);
  });
  document.addEventListener(
    "beforetoggle",
    (event) => {
      const toast = event.target;
      if (event.newState !== "closed" || !toast.matches?.(TOAST) || !toast.contains(document.activeElement)) return;
      const back = from.get(toast);
      if (back?.isConnected) back.focus({ preventScroll: true });
    },
    true,
  );
  document.addEventListener("focusout", (event) => {
    const toast = event.target.closest?.(TOAST);
    if (toast && !toast.contains(event.relatedTarget)) release(toast, "focus");
  });
  document.addEventListener("visibilitychange", () => {
    for (const toast of timers.keys()) document.hidden ? hold(toast, "hidden") : release(toast, "hidden");
  });
  addEventListener("resize", () => restack());

  // The parameters go only after every toast had its look: several may wait for the same one
  const taken = new Set();
  const clean = () => {
    const address = new URL(location.href);
    for (const param of taken) address.searchParams.delete(param);
    taken.clear();
    history.replaceState(history.state, "", address);
  };
  each(TOAST, (toast) => {
    // One made here is on its way already
    if (made.has(toast)) return;
    adopt(toast);
    const param = toast.getAttribute("data-peak-toast-open")?.trim();
    if (param === undefined || (param && !new URL(location.href).searchParams.has(param))) return;
    if (param) {
      if (!taken.size) queueMicrotask(clean);
      taken.add(param);
    }
    show(toast);
  });

  return { show, hide };
}
