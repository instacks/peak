/*!
 * peak-copy.js: copy buttons (docs: site/pages/typography.html#copy). Load it anywhere on the page
 * (defer is fine).
 *
 *   <pre data-peak-copy><code>npm i @instacks/peak</code></pre>     a button in this code block
 *   <article data-peak-copy> … </article>                          in every <pre> inside (CMS text)
 *   <button command="--peak-copy" commandfor="id">Copy</button>     copies the element with that id
 *   <button command="--peak-copy" value="hello@example.com">…      copies its value
 *
 * A code block gets <span class="peak-copy"><button type="button">Copy</button></span> as its first
 * child: Peak's CSS keeps it in the block's top corner while the code scrolls, and it hides with
 * the block. It copies the block's <code> (or its text), without the button. A <pre> with
 * data-peak-copy="off" gets none, nor does CSV waiting for peak-csv.js. A command button copies
 * its value, or else its target's: an input's or textarea's value, any other element's text as
 * shown. Without the script there's no button, and a command button does nothing.
 *
 * After a copy the button reads "Copied" for two seconds (a command button only when it holds
 * nothing but text) and has data-peak-copied; a status message tells screen readers. If the browser
 * refuses, the text is selected for the visitor to copy, and the button says so. The words come
 * from the nearest element (the button, the block, <html>…) with
 *   data-peak-copy-label "Copy"   data-peak-copy-done "Copied"   data-peak-copy-failed "Press Ctrl+C"
 * so <html lang="de" data-peak-copy-label="Kopieren" data-peak-copy-done="Kopiert"> sets them once.
 */
(() => {
  // Once per page, also when the script comes twice (on its own and in peak.js): every block would
  // get two buttons
  const once = Symbol.for("@instacks/peak/copy");
  if (globalThis[once]) return;
  globalThis[once] = true;
  const DEFAULTS = { label: "Copy", done: "Copied", failed: "Press Ctrl+C" };
  const word = (el, key) => el.closest(`[data-peak-copy-${key}]`)?.getAttribute(`data-peak-copy-${key}`) || DEFAULTS[key];
  const timers = new WeakMap();
  let status;

  const announce = (text) => {
    if (!status) {
      status = document.createElement("span");
      // Its own style, not .peak-visually-hidden: in the scoped build Peak's classes may not
      // reach <body> (B95)
      status.setAttribute("style", "position:absolute;inline-size:1px;block-size:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap");
      status.setAttribute("role", "status");
      document.body.append(status);
    }
    // Emptied first, so the same message twice is announced twice
    status.textContent = "";
    setTimeout(() => (status.textContent = text), 50);
  };

  // A block's text without its button: its <code>, or every node but the button
  const blockText = (pre) => {
    const code = pre.querySelector(":scope > code");
    const text = code ? code.textContent : [...pre.childNodes].filter((n) => !n.classList?.contains("peak-copy")).map((n) => n.textContent).join("");
    return text.replace(/\n$/, "");
  };

  const textOf = (el) => {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return el.value;
    if (el.localName === "pre") return blockText(el);
    return (el.innerText || el.textContent).trim();
  };

  // The Clipboard API needs a secure page (https, localhost); elsewhere the older copy command
  const write = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
      const focused = document.activeElement;
      document.body.append(area);
      area.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch {
        // No copy command either
      }
      area.remove();
      focused?.focus?.({ preventScroll: true });
      return ok;
    }
  };

  const select = (el) => {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) el.select();
    else getSelection()?.selectAllChildren(el.localName === "pre" ? el.querySelector(":scope > code") || el : el);
  };

  const copy = async (button, text, target) => {
    const ok = await write(text);
    if (!ok && target) select(target);
    const message = word(button, ok ? "done" : "failed");
    // A button with an icon or markup keeps it; data-peak-copied is there for CSS
    const plain = button.children.length === 0;
    if (!timers.has(button)) button.dataset.peakCopyText = button.textContent;
    clearTimeout(timers.get(button));
    if (plain) button.textContent = message;
    button.setAttribute("data-peak-copied", ok ? "" : "failed");
    announce(message);
    timers.set(
      button,
      setTimeout(() => {
        if (plain) button.textContent = button.dataset.peakCopyText;
        delete button.dataset.peakCopyText;
        button.removeAttribute("data-peak-copied");
        timers.delete(button);
      }, 2000),
    );
  };

  const addButton = (pre) => {
    if (pre.querySelector(":scope > .peak-copy") || pre.getAttribute("data-peak-copy") === "off" || pre.closest("[data-peak-csv]")) return;
    const bar = document.createElement("span");
    bar.className = "peak-copy";
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = word(pre, "label");
    bar.append(button);
    pre.prepend(bar);
  };

  document.addEventListener("click", (event) => {
    const button = event.target.closest?.("button");
    if (!button) return;
    if (button.parentElement?.classList.contains("peak-copy") && button.parentElement.parentElement?.localName === "pre") {
      const pre = button.parentElement.parentElement;
      copy(button, blockText(pre), pre);
    } else if (button.getAttribute("command") === "--peak-copy") {
      const target = document.getElementById(button.getAttribute("commandfor"));
      if (button.value) copy(button, button.value, null);
      else if (target) copy(button, textOf(target), target);
    }
  });

  const start = () => {
    for (const el of document.querySelectorAll("[data-peak-copy]")) {
      if (el.localName === "pre") addButton(el);
      else for (const pre of el.querySelectorAll("pre")) addButton(pre);
    }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
