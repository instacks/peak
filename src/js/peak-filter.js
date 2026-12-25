/*!
 * peak-filter.js: chips that filter a list, a grid or a masonry (docs: site/pages/badges.html#filter).
 * Load it anywhere on the page (defer is fine).
 *
 *   <p class="peak-cluster" role="group" aria-label="Filter projects" data-peak-filter="work">
 *     <button type="button" class="peak-chip" data-peak-filter-value="" aria-pressed="true">All</button>
 *     <button type="button" class="peak-chip" data-peak-filter-value="Identity">Identity</button> …
 *   </p>
 *   <div class="peak-masonry" id="work">
 *     <article data-peak-tags="Identity, Wayfinding">…</article> …
 *   </div>
 *
 * data-peak-filter on the chips names the element whose items it filters (its id). The items are
 * the elements with data-peak-tags inside it: tags separated by commas, so a tag may have spaces;
 * case doesn't matter. An item shows when it has one of the chosen tags; with none chosen, all do.
 * The chips are
 *   buttons with data-peak-filter-value  one at a time (aria-pressed); the value "" is "All", and
 *                                        a chosen chip clicked again goes back to all
 *   radio chips (label.peak-chip > input type="radio")         one at a time
 *   checkbox chips (label.peak-chip > input type="checkbox")   several at once
 * An input's tag is its data-peak-filter-value, or its value; the value "" is "All" (checking it
 * clears the others). Several groups of chips may name the same list: an item then needs a chosen
 * tag of each. Hidden items get the hidden attribute (only those the script hid get it back
 * off), and an element with data-peak-filter-empty inside the list (or data-peak-filter-empty="id"
 * anywhere) shows when no item matches (items without tags aren't counted): write it with hidden.
 * An element with data-peak-filter-group inside the list (a month's heading and its events)
 * hides while none of its items shows, and comes back with them. After each change a status message
 * tells screen readers how many show, from data-peak-filter-status on the chips ("{shown} of
 * {total} shown"). data-peak-filter-url keeps the choice in the address (?id=Identity) for a link
 * to share, and opens with it. Without the script every item shows and the chips do nothing.
 */
import { announcer } from "./lib/announce.js";
import { each } from "./lib/each.js";

(() => {
  // Once per page, also when the script comes twice (on its own and in peak.js): a chip would be
  // toggled twice by one click
  const once = Symbol.for("@instacks/peak/filter");
  if (globalThis[once]) return;
  globalThis[once] = true;
  const key = (value) => value.trim().toLowerCase();
  const announce = announcer();

  const controls = (group) => [...group.querySelectorAll('button[data-peak-filter-value], input[type="checkbox"], input[type="radio"]')];
  const valueOf = (control) => control.getAttribute("data-peak-filter-value") ?? control.value ?? "";
  const isOn = (control) => (control.localName === "button" ? control.getAttribute("aria-pressed") === "true" : control.checked);
  const setOn = (control, on) => (control.localName === "button" ? control.setAttribute("aria-pressed", String(on)) : (control.checked = on));

  // The tags chosen in a group; none means all
  const chosen = (group) =>
    controls(group)
      .filter((c) => isOn(c) && valueOf(c).trim() !== "")
      .map((c) => key(valueOf(c)));

  // Several groups of chips on one list (kind and year) filter it together: an item needs one tag of each
  const partners = (id) => document.querySelectorAll(`[data-peak-filter="${CSS.escape(id)}"]`);

  const apply = (group, { speak = false, url = false } = {}) => {
    const target = document.getElementById(group.dataset.peakFilter);
    if (!target) return;
    const choices = [...partners(target.id)].map(chosen).filter((tags) => tags.length);
    // An item its author hid stays out: neither shown nor counted
    const items = [...target.querySelectorAll("[data-peak-tags]")].filter((item) => !item.hidden || item.hasAttribute("data-peak-filtered"));
    let shown = 0;
    for (const item of items) {
      const own = item.dataset.peakTags.split(",").map(key);
      const match = choices.every((tags) => tags.some((t) => own.includes(t)));
      if (match) {
        shown++;
        if (item.hasAttribute("data-peak-filtered")) {
          item.hidden = false;
          item.removeAttribute("data-peak-filtered");
        }
      } else if (!item.hidden) {
        item.hidden = true;
        item.setAttribute("data-peak-filtered", "");
      }
    }
    // A group (a heading with its list, such as a month of events) hides while none of its items shows
    for (const g of target.querySelectorAll("[data-peak-filter-group]")) {
      const tagged = [...g.querySelectorAll("[data-peak-tags]")];
      // Items without tags always show, so a group of only those does too
      const any = !tagged.length || tagged.some((item) => !item.hidden);
      if (any && g.hasAttribute("data-peak-filtered")) {
        g.hidden = false;
        g.removeAttribute("data-peak-filtered");
      } else if (!any && !g.hidden) {
        g.hidden = true;
        g.setAttribute("data-peak-filtered", "");
      }
    }
    const empties = [...target.querySelectorAll("[data-peak-filter-empty]"), ...document.querySelectorAll(`[data-peak-filter-empty="${CSS.escape(target.id)}"]`)];
    for (const empty of empties) empty.hidden = shown > 0;
    // "All" is on exactly when no tag is chosen
    for (const c of controls(group)) if (valueOf(c).trim() === "") setOn(c, !chosen(group).length);
    if (speak) {
      const words = group.dataset.peakFilterStatus || "{shown} of {total} shown";
      announce(words.replaceAll("{shown}", shown).replaceAll("{total}", items.length));
    }
    if (url && group.hasAttribute("data-peak-filter-url")) {
      const address = new URL(location.href);
      const values = [...partners(target.id)].filter((g) => g.hasAttribute("data-peak-filter-url")).flatMap(controls).filter((c) => isOn(c) && valueOf(c).trim() !== "").map(valueOf);
      if (values.length) address.searchParams.set(target.id, values.join(","));
      else address.searchParams.delete(target.id);
      history.replaceState(history.state, "", address);
    }
  };

  const choose = (group, control) => {
    const value = valueOf(control).trim();
    if (control.localName === "button") {
      const again = isOn(control) && value !== "";
      for (const c of controls(group)) setOn(c, false);
      if (!again) setOn(control, true);
    } else if (control.type === "checkbox") {
      // "All" checked clears the tags; a tag checked unchecks "All" (apply() sets it again when none)
      if (value === "" && control.checked) for (const c of controls(group)) if (c !== control) setOn(c, false);
      if (value !== "" && control.checked) for (const c of controls(group)) if (valueOf(c).trim() === "") setOn(c, false);
    }
    apply(group, { speak: true, url: true });
  };

  document.addEventListener("click", (event) => {
    const button = event.target.closest?.("button[data-peak-filter-value]");
    const group = button?.closest("[data-peak-filter]");
    if (group) choose(group, button);
  });
  document.addEventListener("change", (event) => {
    const input = event.target;
    const group = input.matches?.('input[type="checkbox"], input[type="radio"]') && input.closest("[data-peak-filter]");
    if (group) choose(group, input);
  });

  each("[data-peak-filter]", (group) => {
    // A shared link opens with its choice
    const wanted = group.hasAttribute("data-peak-filter-url") && new URL(location.href).searchParams.get(group.dataset.peakFilter);
    if (wanted) {
      const tags = new Set(wanted.split(",").map(key));
      const all = controls(group);
      const radioLike = all.some((c) => c.localName === "button" || c.type === "radio");
      let first = true;
      for (const c of all) {
        const on = valueOf(c).trim() !== "" && tags.has(key(valueOf(c))) && (!radioLike || first);
        if (on) first = false;
        setOn(c, on);
      }
    }
    apply(group);
  });
  // Items added to a filtered list ("Load more"), or a list that comes after its chips
  const lists = new Set();
  each("[data-peak-tags]", (item) => {
    if (!lists.size) {
      queueMicrotask(() => {
        for (const group of document.querySelectorAll("[data-peak-filter]")) {
          const target = document.getElementById(group.dataset.peakFilter);
          if (target && [...lists].some((el) => target.contains(el))) apply(group);
        }
        lists.clear();
      });
    }
    lists.add(item.parentElement ?? item);
  });
})();
