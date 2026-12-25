/*!
 * peak-form.js: error messages under the fields, an error summary, character counters and a form
 * that is sent only once (docs: site/pages/forms.html#validation-script). Load it anywhere on the
 * page (defer is fine).
 *
 *   <form method="post" action="/contact" data-peak-validate data-peak-submit-once>
 *     <div class="peak-callout danger" data-peak-summary hidden
 *          data-peak-summary-one="One field needs another look"
 *          data-peak-summary-other="{n} fields need another look">
 *       <p><strong data-peak-summary-title></strong></p>
 *     </div>
 *     <label>Email <input type="email" name="email" required></label>
 *     <label>Message <textarea name="message" maxlength="500" data-peak-count></textarea></label>
 *     <button type="submit">Send</button>
 *   </form>
 *
 * data-peak-validate: the browser still decides what is valid (required, type, minlength, pattern,
 * min/max, setCustomValidity()), but instead of its bubbles each invalid field gets
 * aria-invalid="true" and its message in a <small> after it, which Peak colors (after the label
 * for a checkbox, after the fieldset for a group of radios, after a .peak-input or a field joined
 * with its button, role="group" or "search"). The message is
 * named first in the field's aria-describedby; a hint already there stays, second. A <small
 * data-peak-error> the field names in aria-describedby is used instead of a new one (a message the
 * server wrote). On a send the first invalid field takes the focus, or the summary if there is
 * one. After that a field is checked again as it changes, and its message goes as soon as it is
 * valid. The script sets novalidate on the form: without it, the browser's own validation stays.
 * A submit button with formnovalidate sends without the check.
 *
 * The words are the browser's, in the visitor's language. data-peak-error-<state> on the field or
 * any ancestor (the form, for all of its fields) replaces them for one kind of error:
 * value-missing, type-mismatch, pattern-mismatch, too-short, too-long, range-underflow,
 * range-overflow, step-mismatch, bad-input; data-peak-error on the field for any. A field's title
 * is added to the browser's words for a pattern, as the browser's bubble shows it.
 *
 * data-peak-summary (inside the form, or data-peak-summary="<form id>" anywhere): shown after a
 * send with errors, with a list of links to the fields ("Email: Please enter an email address"),
 * the field's name taken from its label (or data-peak-label). Its [data-peak-summary-title] gets
 * data-peak-summary-one or -other ({n}, plural rules of the page's language). Write it hidden;
 * it takes the focus, so it is read out.
 *
 * data-peak-count on an <input> or a <textarea> with maxlength: a counter after it, "12 / 500"
 * (or the words of data-peak-count: {count}, {max}, {left}), in tabular figures, in the danger
 * color at the limit. Screen readers find it in the field's description, and hear how many are
 * left at a pause in typing near the limit, the last fifth (data-peak-count-left: "{left}
 * characters left").
 *
 * data-peak-submit-once: once the form is sent, its submit buttons are aria-disabled and the
 * button that sent it aria-busy (Peak's spinner); a second send in the meantime does nothing.
 * They come back when the visitor returns to the page (the browser's back button), or after
 * 10 seconds, in case the answer was a download or opened elsewhere. A form whose own script
 * sends it (event.preventDefault()) isn't held, nor is one with method="dialog".
 */
import { announcer } from "./lib/announce.js";
import { each } from "./lib/each.js";

(() => {
  // Once per page, also when the script comes twice (on its own and in peak.js): a field would get
  // two messages, a form two holds
  const once = Symbol.for("@instacks/peak/form");
  if (globalThis[once]) return;
  globalThis[once] = true;

  const STATES = ["valueMissing", "typeMismatch", "patternMismatch", "tooShort", "tooLong", "rangeUnderflow", "rangeOverflow", "stepMismatch", "badInput"];
  const kebab = (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  // Fields that the browser checks; a group of radios counts once (its first)
  const checked = (form) => {
    const seen = new Set();
    return [...form.elements].filter((el) => {
      if (!el.willValidate) return false;
      if (el.type !== "radio" || !el.name) return true;
      if (seen.has(el.name)) return false;
      seen.add(el.name);
      return true;
    });
  };
  const group = (field) => (field.type === "radio" && field.name && field.form ? [...field.form.elements].filter((el) => el.type === "radio" && el.name === field.name) : [field]);
  const managed = (field) => field.form?.hasAttribute("data-peak-validate");
  let ids = 0;
  const idOf = (el, prefix) => el.id || (el.id = `peak-${prefix}-${++ids}`);

  const announce = announcer();

  const messageText = (field) => {
    const v = field.validity;
    for (const state of STATES) {
      if (!v[state]) continue;
      const own = field.closest(`[data-peak-error-${kebab(state)}]`);
      if (own) return own.getAttribute(`data-peak-error-${kebab(state)}`);
    }
    const own = field.getAttribute("data-peak-error");
    if (own) return own;
    // The browser's bubble shows a pattern's title under its words, but validationMessage leaves it
    // out (Chrome, Safari): add it, unless the browser did already (Firefox) or a script set its own
    const text = field.validationMessage;
    const title = field.title.trim();
    return v.patternMismatch && !v.customError && title && !text.includes(title) ? `${text} ${title}` : text;
  };

  // Where the message goes: after the field, its .peak-input, its checkbox's label or its radios' fieldset
  const anchorOf = (field) => {
    if (field.type === "radio") return field.closest("fieldset") ?? field.closest("label") ?? field;
    if (field.type === "checkbox") return field.closest("label") ?? field;
    // A field joined with its button (role="group" or "search"): after the group, not between them
    const joined = field.parentElement?.matches('[role="group"], [role="search"]') ? field.parentElement : null;
    return field.closest(".peak-input") ?? joined ?? field;
  };
  const describedBy = (field) => (field.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
  // A message stays the field's once found: hidden, it leaves aria-describedby (hidden text there
  // would still be read)
  const messages = new WeakMap();
  const existingMessage = (field) => {
    const known = messages.get(group(field)[0]);
    if (known?.isConnected) return known;
    const found = describedBy(field)
      .map((id) => document.getElementById(id))
      .find((el) => el?.hasAttribute("data-peak-error"));
    if (found) messages.set(group(field)[0], found);
    return found;
  };

  const mark = (field, text) => {
    const fields = group(field);
    let message = existingMessage(field);
    if (!message) {
      message = document.createElement("small");
      message.setAttribute("data-peak-error", "");
      message.setAttribute("data-peak-made", "");
      idOf(message, "error");
      anchorOf(field).after(message);
      messages.set(group(field)[0], message);
    }
    message.textContent = text;
    message.hidden = false;
    for (const f of fields) {
      f.setAttribute("aria-invalid", "true");
      const ids = describedBy(f).filter((id) => id !== message.id);
      f.setAttribute("aria-describedby", [message.id, ...ids].join(" "));
    }
    if (field.type === "radio") field.closest("fieldset")?.setAttribute("aria-invalid", "true");
  };

  const unmark = (field) => {
    const message = existingMessage(field);
    for (const f of group(field)) {
      f.removeAttribute("aria-invalid");
      if (message) {
        const ids = describedBy(f).filter((id) => id !== message.id);
        if (ids.length) f.setAttribute("aria-describedby", ids.join(" "));
        else f.removeAttribute("aria-describedby");
      }
    }
    if (field.type === "radio") field.closest("fieldset")?.removeAttribute("aria-invalid");
    if (message?.hasAttribute("data-peak-made")) message.remove();
    else if (message) message.hidden = true;
  };

  // field.validity, not checkValidity(): that fires "invalid" events another script may act on
  const check = (field) => {
    const valid = field.validity.valid;
    if (valid) unmark(field);
    else mark(field, messageText(field));
    return valid;
  };

  const labelOf = (field) => {
    const own = field.getAttribute("data-peak-label");
    if (own) return own;
    const source = field.type === "radio" ? (field.closest("fieldset")?.querySelector("legend") ?? field.labels?.[0]) : field.labels?.[0];
    if (!source) return field.getAttribute("aria-label") || field.name || "";
    const copy = source.cloneNode(true);
    // Only the label's words: not the field, its messages and hints, a counter or a prefix
    copy.querySelectorAll("input, select, textarea, small, button, .peak-input, [data-peak-error]").forEach((el) => el.remove());
    return copy.textContent.replace(/\s+/g, " ").trim().replace(/[.:*]+$/, "").trim();
  };

  // getAttribute(): form.id is the field, not the id, when a field is named "id"
  // A field in closed <details> can't take the focus: they open first. Where their opening is
  // animated, the field is there only a frame or two later
  const focusOn = (field, frames = 5) => {
    for (let el = field.closest("details:not([open])"); el; el = el.parentElement?.closest("details:not([open])")) el.open = true;
    field.focus();
    if (document.activeElement !== field && frames) requestAnimationFrame(() => focusOn(field, frames - 1));
  };

  const summaryOf = (form) => {
    const id = form.getAttribute("id");
    return form.querySelector("[data-peak-summary]") ?? (id ? document.querySelector(`[data-peak-summary="${CSS.escape(id)}"]`) : null);
  };

  const summarize = (form, invalid) => {
    const summary = summaryOf(form);
    if (!summary) return null;
    summary.hidden = !invalid.length;
    if (!invalid.length) return null;
    const title = summary.querySelector("[data-peak-summary-title]");
    const plural = new Intl.PluralRules(document.documentElement.lang || undefined).select(invalid.length);
    const words = summary.getAttribute(`data-peak-summary-${plural}`) ?? summary.getAttribute("data-peak-summary-other");
    if (title && words) title.textContent = words.replaceAll("{n}", invalid.length);
    let list = summary.querySelector("ul[data-peak-made]");
    if (!list) {
      list = document.createElement("ul");
      list.setAttribute("data-peak-made", "");
      summary.append(list);
    }
    list.replaceChildren(
      ...invalid.map((field) => {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = `#${idOf(field, "field")}`;
        const name = labelOf(field);
        link.textContent = name ? `${name}: ${messageText(field)}` : messageText(field);
        item.append(link);
        return item;
      }),
    );
    if (!summary.hasAttribute("tabindex")) summary.setAttribute("tabindex", "-1");
    return summary;
  };

  const prepare = (form) => {
    if (form.hasAttribute("data-peak-validate") && !form.noValidate) {
      form.noValidate = true;
      form.setAttribute("data-peak-novalidate", "");
    }
  };

  // ---------------------------------------------------------------------------------------------
  // Sending. Capture: an invalid form stops here, before a handler of its own sends it (the
  // browser's validation doesn't fire submit at all for an invalid form either).

  const HOLD = 10000;
  const held = new WeakMap();
  const release = (form) => {
    const hold = held.get(form);
    if (!hold) return;
    clearTimeout(hold.timer);
    for (const button of hold.buttons) {
      if (hold.disabled.has(button)) button.removeAttribute("aria-disabled");
      button.removeAttribute("aria-busy");
    }
    held.delete(form);
  };

  document.addEventListener(
    "submit",
    (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      if (held.has(form)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (!form.hasAttribute("data-peak-validate")) return;
      if (event.submitter?.formNoValidate) return;
      const invalid = checked(form).filter((field) => !check(field));
      if (!invalid.length) {
        summarize(form, []);
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      const summary = summarize(form, invalid);
      if (summary) summary.focus();
      else focusOn(invalid[0]);
    },
    true,
  );

  // On the window: after the page's own handlers, also those on the document, had their say
  addEventListener("submit", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || event.defaultPrevented || !form.hasAttribute("data-peak-submit-once")) return;
    // method="dialog" closes the dialog and sends nothing: the form may be used again at once
    if ((event.submitter?.getAttribute("formmethod") ?? form.getAttribute("method"))?.toLowerCase() === "dialog") return;
    // form.elements leaves image buttons out
    const buttons = [...document.querySelectorAll("button, input[type=submit], input[type=image]")].filter((el) => el.form === form && (el.type === "submit" || el.type === "image"));
    const disabled = new Set(buttons.filter((b) => b.getAttribute("aria-disabled") !== "true"));
    for (const button of disabled) button.setAttribute("aria-disabled", "true");
    event.submitter?.setAttribute("aria-busy", "true");
    held.set(form, { buttons, disabled, timer: setTimeout(() => release(form), HOLD) });
  });

  // aria-disabled keeps a button focusable and clickable: a click on a held one does nothing
  document.addEventListener(
    "click",
    (event) => {
      const button = event.target.closest?.("button, input[type=submit], input[type=image]");
      if (button?.form && held.has(button.form)) event.preventDefault();
    },
    true,
  );

  // Back on the page (the back/forward cache keeps it as it was): the buttons work again
  addEventListener("pageshow", (event) => {
    if (event.persisted) for (const form of document.forms) release(form);
  });

  // ---------------------------------------------------------------------------------------------
  // Checking again while the visitor corrects a field: as it changes once it is marked, and when it
  // is left changed (as :user-invalid)

  document.addEventListener("input", (event) => {
    const field = event.target;
    if (field.willValidate && managed(field) && field.getAttribute("aria-invalid") === "true") check(field);
  });
  document.addEventListener("change", (event) => {
    const field = event.target;
    if (field.willValidate && managed(field)) check(field);
  });
  // A reset empties the fields after this event: the messages, the summary and the counters follow
  document.addEventListener("reset", (event) => {
    const form = event.target;
    setTimeout(() => {
      if (event.defaultPrevented) return;
      if (form.matches("[data-peak-validate]")) {
        for (const field of form.elements) if (field.getAttribute("aria-invalid") === "true") unmark(field);
        summarize(form, []);
      }
      for (const field of form.elements) if (field.matches("[data-peak-count]")) count(field, false);
    });
  });
  // A link of the summary moves the focus to its field (a fragment only scrolls to it)
  document.addEventListener("click", (event) => {
    const link = event.target.closest?.("[data-peak-summary] a[href^='#']");
    const field = link && document.getElementById(decodeURIComponent(link.hash.slice(1)));
    if (!field) return;
    event.preventDefault();
    focusOn(field);
  });

  // ---------------------------------------------------------------------------------------------
  // Counters

  const counters = new WeakMap();
  const pauses = new WeakMap();
  const counterOf = (field) => {
    let counter = counters.get(field);
    if (counter) return counter;
    counter = document.createElement("small");
    counter.className = "peak-count";
    counter.setAttribute("aria-hidden", "true");
    idOf(counter, "count");
    // After the field and its messages and hints
    let after = anchorOf(field);
    while (after.nextElementSibling?.localName === "small") after = after.nextElementSibling;
    after.after(counter);
    field.setAttribute("aria-describedby", [...describedBy(field), counter.id].join(" "));
    counters.set(field, counter);
    return counter;
  };
  const near = (left, max) => left <= Math.max(1, Math.ceil(max / 5));
  const count = (field, speak) => {
    const max = field.maxLength;
    if (!(max > 0)) return;
    const counter = counterOf(field);
    const length = field.value.length;
    const left = Math.max(0, max - length);
    const words = field.getAttribute("data-peak-count") || "{count} / {max}";
    const fill = (text) => text.replaceAll("{count}", length).replaceAll("{max}", max).replaceAll("{left}", left);
    counter.textContent = fill(words);
    counter.toggleAttribute("data-peak-count-full", left === 0);
    clearTimeout(pauses.get(field));
    if (speak && near(left, max)) {
      const spoken = field.getAttribute("data-peak-count-left") || "{left} characters left";
      pauses.set(field, setTimeout(() => announce(fill(spoken)), 1000));
    }
  };
  document.addEventListener("input", (event) => {
    if (event.target.matches?.("[data-peak-count]")) count(event.target, true);
  });

  each("form[data-peak-validate]", prepare);
  each("input[data-peak-count], textarea[data-peak-count]", (field) => count(field, false));
})();
