/*!
 * peak-countdown.js: a countdown to a date and time (docs: site/pages/data.html#countdown).
 * Load it anywhere on the page (defer is fine).
 *
 *   <dl class="peak-stats" id="doors" data-peak-countdown="2027-06-17T09:00+01:00">
 *     <div><dt>Days</dt><dd data-peak-countdown-unit="days">180</dd></div>
 *     <div><dt>Hours</dt><dd data-peak-countdown-unit="hours">06</dd></div> …
 *   </dl>
 *   <p data-peak-countdown-after="doors" hidden>Doors are open.</p>
 *
 * data-peak-countdown is the moment to count down to, as an ISO date and time. Give it an offset
 * (+01:00) or Z, so it is the same moment for every visitor: without one it is the visitor's own
 * clock time. The elements inside with data-peak-countdown-unit (days, hours, minutes, seconds)
 * get the number of that unit left, and nothing else (write only the number in them):
 *   - the largest unit shown takes all that is left (no days: hours can pass 24);
 *   - units below it get two digits (06), in the digits of the page's language;
 *   - the smallest unit shown is rounded up, so the countdown reaches 0 at the moment itself.
 * It changes when the smallest unit does: every second with seconds, else every minute or less
 * often, and it stops while the tab is hidden and catches up when it comes back. The numbers
 * aren't announced to screen readers on every change: say what is counted down to in the text.
 * At the moment, the units read 0, the countdown gets data-peak-countdown-done, elements with
 * data-peak-countdown-after show and those with data-peak-countdown-before hide. Both work on
 * the countdown itself or inside it (no value), or anywhere with the countdown's id as their
 * value; write an "after" element with hidden. A page opened later shows the after state at once.
 * Without the script the numbers stay as written: write a date in the text too.
 */
import { each } from "./lib/each.js";

(() => {
  // Once per page, also when the script comes twice (on its own and in peak.js)
  const once = Symbol.for("@instacks/peak/countdown");
  if (globalThis[once]) return;
  globalThis[once] = true;
  const units = { days: 864e5, hours: 36e5, minutes: 6e4, seconds: 1e3 };
  const order = Object.keys(units);
  const timers = new Map();

  // A countdown's own elements: not those of a countdown inside it
  const own = (root, el) => el.closest("[data-peak-countdown]") === root;
  const linked = (root, name) => [
    ...[root, ...root.querySelectorAll(`[${name}]`)].filter((el) => el.getAttribute(name) === "" && own(root, el)),
    ...(root.id ? document.querySelectorAll(`[${name}="${CSS.escape(root.id)}"]`) : []),
  ];

  const digits = (root, pad) => {
    const lang = root.closest("[lang]")?.lang || undefined;
    try {
      return new Intl.NumberFormat(lang, { minimumIntegerDigits: pad ? 2 : 1, useGrouping: false });
    } catch {
      return new Intl.NumberFormat(undefined, { minimumIntegerDigits: pad ? 2 : 1, useGrouping: false });
    }
  };

  const update = (root) => {
    clearTimeout(timers.get(root));
    timers.delete(root);
    // Taken out of the page
    if (!root.isConnected) return;
    const end = Date.parse(root.dataset.peakCountdown);
    if (Number.isNaN(end)) return;
    const fields = [...root.querySelectorAll("[data-peak-countdown-unit]")].filter((el) => own(root, el) && el.dataset.peakCountdownUnit in units);
    const shown = order.filter((unit) => fields.some((el) => el.dataset.peakCountdownUnit === unit));
    const step = units[shown.at(-1) ?? "seconds"];
    const left = end - Date.now();
    const done = left <= 0;
    let rest = done ? 0 : Math.ceil(left / step) * step;
    const value = {};
    for (const unit of shown) {
      value[unit] = Math.floor(rest / units[unit]);
      rest -= value[unit] * units[unit];
    }
    for (const el of fields) {
      const unit = el.dataset.peakCountdownUnit;
      const text = digits(root, shown.indexOf(unit) > 0).format(value[unit]);
      if (el.textContent !== text) el.textContent = text;
    }
    root.toggleAttribute("data-peak-countdown-done", done);
    for (const el of linked(root, "data-peak-countdown-after")) el.hidden = !done;
    // Only hidden, never shown again: an element its author hid stays hidden
    if (done) for (const el of linked(root, "data-peak-countdown-before")) el.hidden = true;
    if (done || document.hidden) return;
    // The next change: when what is left passes the next whole step (a little after, not before)
    timers.set(
      root,
      setTimeout(() => update(root), (left % step || step) + 20),
    );
  };

  const all = () => {
    for (const root of document.querySelectorAll("[data-peak-countdown]")) update(root);
  };
  // Timers don't run in a hidden tab (or a sleeping computer): catch up when it comes back
  document.addEventListener("visibilitychange", () => document.hidden || all());
  addEventListener("pageshow", (event) => event.persisted && all());

  each("[data-peak-countdown]", update);
})();
