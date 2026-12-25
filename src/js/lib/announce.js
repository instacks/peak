// Shared by Peak's scripts (rollup puts it into each): where things go while a modal dialog is
// open, and status messages for screen readers. Not a script of its own.

/**
 * The modal dialog on top, or null. Everything outside it is inert: a message there isn't read, a
 * toast can't be clicked. Of several, the one with the focus, or else the one that is hit at the
 * window's corner (its backdrop covers the window, and an inert dialog's is never hit).
 */
export const topDialog = () => {
  const open = [...document.querySelectorAll("dialog:modal")];
  if (open.length < 2) return open[0] ?? null;
  const focused = document.activeElement?.closest("dialog:modal");
  return focused ?? document.elementFromPoint(1, 1)?.closest("dialog:modal") ?? open.at(-1);
};

/** Where an element of the script's own goes to be usable now: the modal dialog on top, or the page */
export const host = () => topDialog() ?? document.body;

// Its own style, not .peak-visually-hidden: in the scoped build Peak's classes may not reach <body> (B95)
const HIDDEN =
  "position:absolute;inline-size:1px;block-size:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap";

/** A function that has screen readers say a text, in a live region of its own: announce(text) */
export const announcer = (role = "status") => {
  let region;
  const place = () => {
    const parent = host();
    if (region?.isConnected && region.parentElement === parent) return region;
    region?.remove();
    region = document.createElement("span");
    region.setAttribute("role", role);
    region.setAttribute("style", HIDDEN);
    parent.append(region);
    return region;
  };
  const announce = (text) => {
    const el = place();
    // Emptied first, so the same message twice is announced twice
    el.textContent = "";
    setTimeout(() => {
      // A dialog opened or closed in the meantime (by the same click): again, where it is read now
      if (host() !== el.parentElement) announce(text);
      else el.textContent = text;
    }, 50);
  };
  return announce;
};
