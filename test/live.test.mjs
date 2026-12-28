// Peak's scripts as a page uses them, all of them loaded (peak.js), in the global and scoped builds:
// inside a modal dialog (everything outside it is inert), with content added after the page has
// loaded, two of a kind, targets that aren't there, the keyboard and where the focus goes.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch, serve } from "./helpers.mjs";

let browser;
let site;
before(async () => {
  browser = await launch();
  site = await serve();
});
after(async () => {
  await browser?.close();
  site?.server.close();
});

async function open(build, { file = "live.html", query = "", old = false, ...options } = {}) {
  const page = await browser.newPage(options);
  // As a browser before Invoker Commands and closedby
  if (old) {
    await page.addInitScript(() => {
      delete HTMLButtonElement.prototype.command;
      delete HTMLButtonElement.prototype.commandForElement;
      delete HTMLDialogElement.prototype.closedBy;
      document.addEventListener("command", (e) => e.preventDefault(), true);
    });
  }
  page.setDefaultTimeout(4000);
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e)));
  const params = new URLSearchParams(query);
  if (build === "scoped") params.set("build", "scoped");
  await page.goto(site.url(`/test/fixtures/${file}${params.size ? `?${params}` : ""}`));
  return page;
}
const showModal = (page, id) => page.evaluate((id) => document.getElementById(id).showModal(), id);
// Waits until a live region says the text, and gives the dialog it is in ("body" outside of one)
const saidIn = async (page, text) => {
  const region = await page.waitForFunction((t) => [...document.querySelectorAll('[role="status"], [role="alert"]')].find((r) => r.textContent.includes(t)), text, { timeout: 3000 });
  return region.evaluate((r) => r.closest("dialog")?.id ?? "body");
};

for (const build of ["global", "scoped"]) {
  test(`${build}: status messages are in the open modal dialog, the topmost of two, and in the page again after it (B111)`, async () => {
    const page = await open(build);
    await showModal(page, "outer");
    await page.click("#outer-copy");
    assert.equal(await saidIn(page, "Copied"), "outer", "peak-copy.js");
    await page.click("#outer-chip");
    assert.equal(await saidIn(page, "1 of 2 shown"), "outer", "peak-filter.js");
    await page.fill("#outer-note", "1234");
    assert.equal(await saidIn(page, "1 left here"), "outer", "peak-form.js");
    await page.click("#outer-toast");
    assert.equal(await saidIn(page, "Saved."), "outer", "peak-toast.js");

    await page.click("#open-inner");
    await page.click("#inner-copy");
    await page.waitForFunction(() => document.querySelector('#inner [role="status"]')?.textContent === "Copied");
    // Nothing of the inner one has the focus: still the topmost
    await page.evaluate(() => {
      document.activeElement.blur();
      document.querySelector("#inner-toast").dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await page.waitForFunction(() => [...document.querySelectorAll('#inner [role="status"]')].some((r) => r.textContent === "Saved."));

    await page.click("#inner-close");
    await page.click("#outer-close-toast");
    await page.waitForFunction(() => [...document.querySelectorAll('body > [role="status"]')].some((r) => r.textContent === "Saved."), null, { timeout: 3000 });
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test(`${build}: a toast shown while a modal dialog is open is in it, its close button works, and it stays when the dialog closes (B112)`, async () => {
    const page = await open(build);
    // Where it is, at once; seen within a second: in the first frame of a dialog's fade-in, Chromium
    // says that nothing in it is visible yet
    const at = (id) =>
      page.$eval(id, async (t) => {
        const now = { open: t.matches(":popover-open"), dialog: t.closest("dialog")?.id ?? null };
        for (const start = performance.now(); now.open && !t.checkVisibility() && performance.now() - start < 1000; ) await new Promise(requestAnimationFrame);
        return { ...now, seen: t.checkVisibility() };
      });
    await showModal(page, "outer");
    // Made by a script
    await page.evaluate(() => (PeakToast.show({ message: "Made", duration: 0 }).id = "made"));
    assert.deepEqual(await at("#made"), { open: true, dialog: "outer", seen: true });
    await page.click("#made button", { timeout: 2000 });
    await page.waitForFunction(() => !document.getElementById("made"));

    // One of the page: back at its place once it is closed
    await page.click("#outer-toast");
    assert.deepEqual(await at("#page"), { open: true, dialog: "outer", seen: true });
    await page.click("#page-close", { timeout: 2000 });
    await page.waitForFunction(() => document.getElementById("page").previousElementSibling?.id === "page-toast");

    // Open while the dialog closes, or a second one opens over it: it moves along, and is said once
    await page.evaluate(() => {
      window.said = 0;
      const spoken = (c) => c.target.matches?.('[role="status"]') && c.addedNodes.length && c.target.textContent === "Saved.";
      new MutationObserver((changes) => (window.said += changes.filter(spoken).length)).observe(document.body, { childList: true, subtree: true });
    });
    await page.click("#outer-toast");
    await page.waitForFunction(() => window.said === 1);
    await page.click("#open-inner");
    assert.deepEqual(await at("#page"), { open: true, dialog: "inner", seen: true });
    await page.click("#inner-close");
    assert.deepEqual(await at("#page"), { open: true, dialog: "outer", seen: true });
    await page.click("#outer-close");
    assert.deepEqual(await at("#page"), { open: true, dialog: null, seen: true });
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => window.said), 1, "moving it isn't showing it again");
    await page.click("#page-close");
    assert.equal((await at("#page")).open, false);

    // Open before the dialog opens
    await page.click("#page-toast");
    await showModal(page, "outer");
    assert.deepEqual(await at("#page"), { open: true, dialog: "outer", seen: true });
    // Its time goes on while it moves
    await page.mouse.move(5, 5);
    await page.waitForFunction(() => !document.getElementById("page").matches(":popover-open"), null, { timeout: 5000 });
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test(`${build}: a form with method="dialog" isn't held by data-peak-submit-once: it works again when the dialog is opened again (B113)`, async () => {
    const page = await open(build);
    for (const id of ["once-send", "once-send", "once-cancel", "once-cancel"]) {
      await showModal(page, "once");
      await page.click(`#${id}`);
      assert.equal(await page.$eval("#once", (d) => d.open), false, `${id} closes the dialog`);
      assert.deepEqual(await page.$eval(`#${id}`, (b) => [b.getAttribute("aria-disabled"), b.getAttribute("aria-busy")]), [null, null]);
    }
    await page.close();
  });

  test(`${build}: every toast waiting for the same address parameter opens, and all are said (B114)`, async () => {
    const page = await open(build, { query: "sent&x=1" });
    await page.waitForFunction(() => document.querySelector("#sent-1").matches(":popover-open"));
    assert.equal(await page.$eval("#sent-2", (t) => t.matches(":popover-open")), true);
    assert.equal(await page.evaluate(() => new URL(location.href).searchParams.has("sent")), false, "taken out of the address");
    assert.equal(await page.evaluate(() => new URL(location.href).searchParams.get("x")), "1");
    assert.equal(await saidIn(page, "First. Second."), "body");
    await page.close();
  });

  test(`${build}: what is added after the page has loaded works as if it had been there (B115)`, async () => {
    const page = await open(build, { file: "live-later.html" });
    await page.evaluate(() => localStorage.setItem("peak-scheme", "dark"));
    await page.reload();
    await page.evaluate(() => {
      window.add = () => main.append(more.content.cloneNode(true));
      add();
    });
    await page.waitForFunction(() => document.querySelector("#hello").matches(":popover-open"));
    const state = () =>
      page.evaluate(() => ({
        copy: document.querySelectorAll("#part .peak-copy").length,
        csv: document.querySelectorAll("#csv > table").length,
        label: document.querySelector("#labels td").dataset.peakLabel,
        countdown: document.querySelector("#count span").textContent,
        scheme: document.querySelector("#scheme").value,
        collapse: document.querySelector("#collapse").getAttribute("aria-expanded"),
        filtered: document.querySelector("#b1").hidden,
        form: document.querySelector("#form").noValidate,
        counter: document.querySelectorAll("#form .peak-count").length,
        slider: document.querySelectorAll("#slider .peak-slider-next").length,
        gallery: document.querySelectorAll("#gallery .peak-lightbox-thumb").length,
        spy: document.querySelector('#toc a[href="#s1"]').getAttribute("aria-current"),
      }));
    await page.waitForFunction(() => document.querySelector('#toc a[href="#s1"]').getAttribute("aria-current"));
    const expected = { copy: 2, csv: 1, label: "Name", countdown: "0", scheme: "dark", collapse: "false", filtered: true, form: true, counter: 1, slider: 1, gallery: 1, spy: "true" };
    assert.deepEqual(await state(), expected);

    // The switch that came later works; the sections of an added nav are found when they come later still
    await page.selectOption("#scheme", "light");
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "light");
    await page.evaluate(() => {
      const h = document.createElement("h2");
      h.id = "s2";
      h.textContent = "Two";
      document.querySelector("#s1").before(h);
      document.querySelector("#s1").remove();
    });
    await page.waitForFunction(() => document.querySelector('#toc a[href="#s2"]').getAttribute("aria-current") === "true");
    // An item added to a filtered list
    await page.evaluate(() => items.insertAdjacentHTML("beforeend", '<li data-peak-tags="b" id="b2">B</li>'));
    await page.waitForFunction(() => document.querySelector("#b2").hidden);

    // Moved within the page: nothing twice. Taken out and written anew: works again
    await page.evaluate(() => main.prepend(document.querySelector("#part")));
    await page.waitForTimeout(100);
    assert.deepEqual({ ...(await state()), spy: "true" }, { ...expected, scheme: "light" });
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test(`${build}: two groups of chips on one list filter it together, and share the address (B116)`, async () => {
    const page = await open(build, { file: "live-pairs.html" });
    const shown = () => page.evaluate(() => [...document.querySelectorAll("#list [data-peak-tags]")].filter((el) => !el.hidden).map((el) => el.id));
    await page.click("#kind-a");
    assert.deepEqual(await shown(), ["a26", "a25"]);
    await page.click("#year-26");
    assert.deepEqual(await shown(), ["a26"], "both choices count");
    assert.equal(await saidIn(page, "1 of 3 shown"), "body");
    assert.deepEqual(await page.$$eval("[aria-pressed=true]", (b) => b.map((x) => x.id)), ["kind-a", "year-26"], "each group keeps its own All");
    const address = new URL(page.url());
    assert.equal(address.searchParams.get("list"), "a,2026");
    await page.click("#kind-all");
    assert.deepEqual(await shown(), ["a26", "b26"]);
    await page.goto(address.href);
    assert.deepEqual(await shown(), ["a26"], "a shared link opens with both");
    assert.deepEqual(await page.$$eval("[aria-pressed=true]", (b) => b.map((x) => x.id)), ["kind-a", "year-26"]);
    await page.close();
  });

  test(`${build}: a group without tagged items stays, with a choice or without (B117)`, async () => {
    const page = await open(build, { file: "live-pairs.html" });
    const groups = () => page.$$eval("[data-peak-filter-group]", (g) => g.filter((x) => !x.hidden).map((x) => x.id));
    assert.deepEqual(await groups(), ["g1", "g2", "g3"]);
    await page.click("#kind-b");
    assert.deepEqual(await groups(), ["g1", "g3"]);
    await page.close();
  });

  test(`${build}: a reset form loses its messages and summary, and its counters start again (B118)`, async () => {
    const page = await open(build, { file: "live-form.html" });
    await page.fill("#reset-text", "Hello");
    await page.click("#reset-send");
    assert.equal(await page.$eval("#reset-summary", (s) => s.hidden), false);
    await page.click("#reset-reset");
    await page.waitForFunction(() => document.querySelector("#reset .peak-count").textContent === "0 / 20");
    assert.deepEqual(
      await page.evaluate(() => [document.querySelector("#reset-summary").hidden, document.querySelector("#reset-name").hasAttribute("aria-invalid"), document.querySelectorAll("#reset [data-peak-error]").length]),
      [true, false, 0],
    );
    await page.close();
  });

  test(`${build}: a field named "id" doesn't keep a form from its summary elsewhere on the page (B119)`, async () => {
    const page = await open(build, { file: "live-form.html" });
    await page.click("#named-send");
    assert.deepEqual(await page.$eval("#away", (s) => [s.hidden, s.querySelector("strong").textContent, s === document.activeElement]), [false, "One field", true]);
    await page.close();
  });

  test(`${build}: an invalid field in closed <details> is opened up for the focus (B120)`, async () => {
    const page = await open(build, { file: "live-form.html" });
    await page.click("#folded-send");
    await page.waitForFunction(() => document.activeElement.id === "folded-phone");
    assert.equal(await page.$eval("#fold", (d) => d.open), true);
    await page.close();
  });

  test(`${build}: data-peak-submit-once holds an image button too (B121)`, async () => {
    const page = await open(build, { file: "live-form.html" });
    await page.click("#image-send");
    assert.deepEqual(
      await page.$$eval("#image input, #image button", (all) => all.map((b) => [b.getAttribute("aria-disabled"), b.getAttribute("aria-busy")])),
      [["true", "true"], ["true", null]],
    );
    await page.close();
  });

  test(`${build}: a form a later script on the document sends itself isn't held (B122)`, async () => {
    const page = await open(build, { file: "live-form.html" });
    await page.click("#late-send");
    assert.equal(await page.$eval("#late-send", (b) => b.getAttribute("aria-disabled")), null);
    await page.close();
  });

  test(`${build}: closing a toast from the keyboard gives the focus back to where it was (B123)`, async () => {
    const page = await open(build);
    await page.focus("#page-toast");
    await page.keyboard.press("Enter");
    await page.focus("#page-close");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => !document.querySelector("#page").matches(":popover-open"));
    assert.equal(await page.evaluate(() => document.activeElement.id), "page-toast");
    // One a script made, removed once it is closed
    await page.evaluate(() => (PeakToast.show({ message: "Made" }).id = "made"));
    await page.focus("#made button");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => !document.querySelector("#made"));
    assert.equal(await page.evaluate(() => document.activeElement.id), "page-toast");
    await page.close();
  });

  test(`${build}: a button that is aria-disabled shows no toast (B124)`, async () => {
    const page = await open(build);
    await page.$eval("#page-toast", (b) => b.setAttribute("aria-disabled", "true"));
    await page.$eval("#page-toast", (b) => b.click());
    assert.equal(await page.$eval("#page", (t) => t.matches(":popover-open")), false);
    await page.close();
  });

  if (build === "scoped") {
    test("scoped: a toast a script makes looks like one where only a part of the page has the class peak (B125)", async () => {
      const page = await open(build);
      await page.evaluate(() => {
        document.documentElement.classList.remove("peak");
        document.getElementById("main").classList.add("peak");
        PeakToast.show({ message: "Made", variant: "success" }).id = "made";
      });
      const look = await page.$eval("#made", (t) => {
        const { insetBlockEnd, borderInlineStartWidth, maxInlineSize } = getComputedStyle(t);
        return [insetBlockEnd, borderInlineStartWidth, maxInlineSize];
      });
      assert.deepEqual(look, ["16px", "4px", "384px"], "in the corner, with its edge");
      await page.close();
    });
  }

  test(`${build}: a [data-peak-slider] without a track doesn't keep the others from starting (B126)`, async () => {
    const page = await open(build, { file: "live-slider.html" });
    assert.equal(await page.evaluate(() => !!PeakSlider.get(document.querySelector("#ends"))), true);
    assert.equal(await page.evaluate(() => PeakSlider.init().length), 3, "the three with a track");
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test(`${build}: a slider in a closed dialog waits: it opens at its start slide, and plays only while shown (B127)`, async () => {
    const page = await open(build, { file: "live-slider.html" });
    await page.evaluate(() => {
      window.changes = 0;
      addEventListener("peak-slider:change", () => window.changes++);
    });
    const slider = () =>
      page.evaluate(() => {
        const s = PeakSlider.get(document.querySelector("#boxed"));
        return { index: s.index, playing: s.playing, running: s.running };
      });
    await page.waitForTimeout(350);
    assert.equal(await page.evaluate(() => window.changes), 0, "nothing moves out of sight");
    assert.deepEqual(await slider(), { index: 2, playing: true, running: false });
    const first = await page.evaluate(() => {
      box.showModal();
      const s = PeakSlider.get(document.querySelector("#boxed"));
      return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve([s.index, Math.round(s.track.scrollLeft / s.track.clientWidth)]))));
    });
    assert.deepEqual(first, [2, 2]);
    assert.deepEqual(await page.$$eval("#boxed-ends :is(.peak-slider-prev, .peak-slider-next)", (b) => b.map((x) => x.disabled)), [true, false], "without loop: at the start, more to come");
    await page.waitForFunction(() => window.changes >= 2);
    await page.evaluate(() => box.close());
    await page.waitForFunction(() => !PeakSlider.get(document.querySelector("#boxed")).running);
    await page.close();
  });

  test(`${build}: the focus stays in the slider when its slide leaves or its button is disabled (B128)`, async () => {
    const page = await open(build, { file: "live-slider.html", reducedMotion: "reduce" });
    const active = () => page.evaluate(() => document.activeElement.id || document.activeElement.className);
    await page.focus("#link-1");
    await page.keyboard.press("ArrowRight");
    await page.waitForFunction(() => document.querySelector("#link-1").parentElement.inert);
    assert.equal(await active(), "peak-slider-track");
    await page.keyboard.press("ArrowLeft");
    await page.waitForFunction(() => PeakSlider.get(document.querySelector("#ends")).index === 0);

    await page.focus("#ends .peak-slider-next");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.querySelector("#ends .peak-slider-next").disabled);
    assert.equal(await active(), "peak-slider-prev", "at the end: to the other button");
    await page.close();
  });

  test(`${build}: a control in a slide keeps its own dragging, and a link works from the keyboard after a drag (B129)`, async () => {
    const page = await open(build, { file: "live-slider.html", reducedMotion: "reduce" });
    const index = () => page.evaluate(() => PeakSlider.get(document.querySelector("#ends")).index);
    await page.evaluate(() => PeakSlider.get(document.querySelector("#ends")).goTo(2));
    const range = await page.locator("#range").boundingBox();
    const y = range.y + range.height / 2;
    await page.mouse.move(range.x + range.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(range.x + range.width - 10, y, { steps: 5 });
    assert.equal(await page.$eval("#ends .peak-slider-track", (t) => t.style.scrollSnapType), "", "the track isn't dragged");
    await page.mouse.up();
    assert.equal(await index(), 2);
    assert.ok(Number(await page.$eval("#range", (r) => r.value)) > 80);

    // A drag that ends without a click (let go outside the window)
    await page.evaluate(() => PeakSlider.get(document.querySelector("#ends")).goTo(0));
    await page.evaluate(() => {
      const track = document.querySelector("#ends .peak-slider-track");
      track.setPointerCapture = () => {};
      const fire = (type, clientX) => track.dispatchEvent(new PointerEvent(type, { clientX, pointerId: 7, pointerType: "mouse", button: 0, bubbles: true }));
      fire("pointerdown", 300);
      fire("pointermove", 290);
      fire("pointerup", 290);
    });
    await page.waitForTimeout(50);
    await page.focus("#link-1");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => location.hash === "#one", null, { timeout: 2000 });
    await page.close();
  });

  test(`${build}: a gallery's lightbox has no id twice, and its close button works without Invoker Commands (B130)`, async () => {
    const page = await browser.newPage();
    await page.addInitScript(() => delete HTMLButtonElement.prototype.command);
    await page.goto(site.url(`/test/fixtures/live-slider.html${build === "scoped" ? "?build=scoped" : ""}`));
    assert.equal(await page.evaluate(() => document.querySelectorAll('[id="photo"]').length), 1);
    await page.evaluate(() => PeakSlider.Gallery.get(document.querySelector("#photos")).open(0));
    // As in a browser that doesn't know the attributes
    await page.$eval("#photos-lightbox > button", (b) => b.removeAttribute("commandfor"));
    await page.click("#photos-lightbox > button");
    assert.equal(await page.$eval("#photos-lightbox", (d) => d.open), false);
    await page.close();
  });

  test(`${build}: slides added or taken out later are counted: dots, buttons, the current slide (B131)`, async () => {
    const page = await open(build, { file: "live-slider.html", reducedMotion: "reduce" });
    const state = () =>
      page.evaluate(() => {
        const el = document.querySelector("#ends");
        const s = PeakSlider.get(el);
        return { total: s.total, index: s.index, dots: el.querySelectorAll(".peak-slider-dots > button").length, dot: s.dots.findIndex((d) => d.getAttribute("aria-current") === "true"), left: Math.round(s.track.scrollLeft / s.track.clientWidth) };
      });
    await page.evaluate(() => {
      window.events = 0;
      const s = PeakSlider.get(document.querySelector("#ends"));
      s.goTo(1);
      s.el.addEventListener("peak-slider:change", () => window.events++);
      s.track.insertAdjacentHTML("afterbegin", "<div>Zero</div>");
      s.track.insertAdjacentHTML("beforeend", "<div>Last</div>");
    });
    await page.waitForFunction(() => PeakSlider.get(document.querySelector("#ends")).total === 5);
    await page.waitForTimeout(50);
    assert.deepEqual(await state(), { total: 5, index: 2, dots: 5, dot: 2, left: 2 }, "the same slide is the current one");
    assert.equal(await page.evaluate(() => window.events), 0);
    await page.evaluate(() => PeakSlider.get(document.querySelector("#ends")).goTo(4));
    assert.equal((await state()).left, 4);

    // Down to one: nothing to move
    await page.$eval("#ends .peak-slider-track", (t) => t.replaceChildren(t.firstElementChild));
    await page.waitForFunction(() => PeakSlider.get(document.querySelector("#ends")).total === 1);
    assert.deepEqual(await page.$$eval("#ends > :is(button, .peak-slider-dots)", (b) => b.map((x) => x.checkVisibility())), [false, false, false]);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test(`${build}: command/commandfor and closedby where the browser lacks them: as the browser would (B132)`, async () => {
    const page = await open(build, { file: "live-old.html", old: true });
    const isOpen = () => page.$eval("#dialog", (d) => d.open);
    await page.evaluate(() => addEventListener("click", (e) => (window.prevented = e.defaultPrevented)));
    await page.click("#untyped");
    assert.deepEqual([await isOpen(), await page.evaluate(() => window.prevented)], [true, true], "a button without a type doesn't send its form");

    // Selecting text and letting go outside isn't a click outside
    const text = await page.locator("#text").boundingBox();
    await page.mouse.move(text.x + 20, text.y + 5);
    await page.mouse.down();
    await page.mouse.move(5, 5, { steps: 3 });
    await page.mouse.up();
    assert.equal(await isOpen(), true, "a drag that ends outside");
    // request-close asks first
    await page.evaluate(() => dialog.addEventListener("cancel", (e) => (window.keep ? e.preventDefault() : 0)));
    await page.evaluate(() => ((window.keep = true), delete HTMLDialogElement.prototype.requestClose));
    await page.click("#ask");
    assert.equal(await isOpen(), true, "cancelled");
    await page.evaluate(() => (window.keep = false));
    await page.click("#ask");
    assert.equal(await isOpen(), false);

    await page.click("#prevented");
    assert.equal(await isOpen(), false, "a click the page cancelled");
    await page.click("#wrong");
    await page.click("#wrong-popover");
    await page.click("#show");
    await page.click("#show");
    assert.equal(await page.$eval("#pop", (p) => p.matches(":popover-open")), true);
    assert.deepEqual(page.errors, []);
    await page.close();
  });

  test(`${build}: "always load" loads the other embeds of that host too; scripts of an embed run in order (B133)`, async () => {
    const page = await open(build, { file: "load.html" });
    await page.evaluate(() => localStorage.clear());
    await page.check("#remember");
    await page.click("#load");
    assert.deepEqual(await page.$$eval("[data-peak-load]", (all) => all.map((el) => [el.id, el.dataset.peakLoad])), [["video", "loaded"], ["second", "loaded"], ["code", ""]]);
    assert.equal(await page.evaluate(() => document.activeElement.id), "video-frame");
    assert.deepEqual(
      await page.evaluate(() => {
        const el = document.createElement("div");
        el.className = "peak-embed";
        el.id = "ordered";
        el.dataset.peakLoad = "";
        el.innerHTML = '<template><script src="/a.js"></script><script src="/b.js" async></script></template><button type="button" id="ordered-load" command="--peak-load" commandfor="ordered">Load</button>';
        main.append(el);
        document.querySelector("#ordered-load").click();
        return [...el.querySelectorAll("script")].map((s) => s.async);
      }),
      [false, true],
    );
    await page.evaluate(() => localStorage.clear());
    await page.close();
  });

  test(`${build}: CSV with an empty first line, a line break in the header, and a page restored with its table (B134)`, async () => {
    const page = await open(build, { file: "live-later.html" });
    const cells = await page.evaluate(async () => {
      const add = (id, csv) => main.insertAdjacentHTML("beforeend", `<div id="${id}" data-peak-csv><pre>${csv}</pre></div>`);
      add("blank", "\n\nPlan;Price\nBasic;9,00");
      add("broken", '"Plan, the\nname";Price\nBasic;9,00');
      // As a cached copy of the page has it: the table already there, the link gone
      main.insertAdjacentHTML("beforeend", '<div id="again" data-peak-csv="/test/fixtures/prices.csv"><table><tr><td>There</td></tr></table></div>');
      await new Promise((resolve) => setTimeout(resolve, 200));
      return ["blank", "broken"].map((id) => [...document.querySelectorAll(`#${id} :is(th, td)`)].map((c) => c.textContent));
    });
    assert.deepEqual(cells, [["Plan", "Price", "Basic", "9,00"], ["Plan, the\nname", "Price", "Basic", "9,00"]]);
    assert.equal(await page.$$eval("#again table", (t) => t.length), 1);
    await page.close();
  });

  test(`${build}: a nav of sections skips one that isn't shown, and works in a dialog (B135)`, async () => {
    const page = await open(build, { file: "live-spy.html" });
    const marked = (nav) => page.$$eval(`#${nav} a[aria-current="true"]`, (a) => a.map((x) => x.hash));
    await page.waitForFunction(() => document.querySelector("#tabs a[aria-current]"));
    assert.deepEqual(await marked("tabs"), ["#a"]);
    assert.deepEqual(await marked("terms-nav"), [], "nothing is read in a closed dialog");
    await page.evaluate(() => scrollTo(0, 1000));
    await page.waitForFunction(() => document.querySelector('#tabs a[href="#a"]').getAttribute("aria-current") === null);
    assert.deepEqual(await marked("tabs"), ["#b"]);

    await showModal(page, "terms");
    await page.waitForFunction(() => document.querySelector("#terms-nav a[aria-current]"));
    assert.deepEqual(await marked("terms-nav"), ["#t1"]);
    await page.evaluate(() => document.querySelector("#terms-box").scrollTo(0, 700));
    await page.waitForFunction(() => document.querySelector('#terms-nav a[href="#t2"]').getAttribute("aria-current") === "true");
    await page.close();
  });

  test(`${build}: a row of section links that scrolls sideways keeps the marked one in view, right to left too (B136)`, async () => {
    for (const dir of ["ltr", "rtl"]) {
      const page = await open(build, { file: "live-spy.html", viewport: { width: 320, height: 700 } });
      await page.evaluate((dir) => (document.documentElement.dir = dir), dir);
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForFunction(() => document.querySelector('#tabs a[href="#e"]').getAttribute("aria-current") === "true");
      const [link, row] = await page.evaluate(() => ['#tabs a[href="#e"]', "#tabs"].map((s) => document.querySelector(s).getBoundingClientRect().toJSON()));
      assert.ok(link.left >= row.left - 1 && link.right <= row.right + 1, `${dir}: ${link.left}–${link.right} in ${row.left}–${row.right}`);
      await page.close();
    }
  });

  test(`${build}: back on a page the browser kept, the scheme is the one chosen since (B137)`, async () => {
    const page = await open(build, { file: "live-later.html" });
    await page.evaluate(() => {
      main.append(more.content.cloneNode(true));
      // Chosen on another page in the meantime; then the browser shows this one again as it was
      localStorage.setItem("peak-scheme", "dark");
      dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    });
    assert.deepEqual(await page.evaluate(() => [document.documentElement.dataset.theme, document.querySelector("#scheme").value]), ["dark", "dark"]);
    await page.close();
  });

  test(`${build}: copying without the Clipboard API works in a modal dialog too, and a copy button sends no form (B138)`, async () => {
    const page = await open(build);
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", { value: undefined });
      document.addEventListener("copy", () => (window.copied = document.activeElement.localName === "textarea" && document.activeElement.value));
      document.querySelector("#outer article").insertAdjacentHTML("beforeend", '<form action="/nowhere"><button id="in-form" command="--peak-copy" value="In a form">Copy</button></form>');
      addEventListener("submit", (e) => (e.preventDefault(), (window.sent = true)));
    });
    await showModal(page, "outer");
    await page.click("#outer-copy");
    await page.waitForFunction(() => document.querySelector("#outer-copy").hasAttribute("data-peak-copied"));
    assert.deepEqual(await page.evaluate(() => [document.querySelector("#outer-copy").dataset.peakCopied, window.copied]), ["", "From the dialog"]);
    await page.click("#in-form");
    await page.waitForFunction(() => document.querySelector("#in-form").hasAttribute("data-peak-copied"));
    assert.equal(await page.evaluate(() => window.sent), undefined);
    await page.close();
  });
}
