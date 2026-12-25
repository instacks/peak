/*!
 * peak-slider.js: the optional script for Peak's slider and lightbox (docs: site/pages/slider.html).
 * Part of @instacks/peak since 1.9; before that, the separate package @instacks/peak-slider.
 *
 *   <div class="peak-slider" data-peak-slider data-peak-autoplay aria-label="Landscapes">
 *     <div class="peak-slider-track">
 *       <img src="…" alt="…" data-peak-caption="…">
 *     </div>
 *   </div>
 *
 * Peak's CSS makes the track a scroll-snap row that works without this script. The script scrolls
 * that same track, so swiping, the keyboard, CSS dots and the buttons always agree. It adds
 * previous/next buttons, dots, captions from data-peak-caption, autoplay with a pause button, mouse
 * and pen dragging, Invoker Commands (command="--peak-next" commandfor="…"), a change event, lazy
 * loading, and opening a lightbox at the clicked thumbnail (data-peak-slide).
 *
 * A gallery is one list of images that the script turns into lightbox thumbnails and the lightbox
 * itself; without the script the list stays as it is (a grid of images, with Peak's grid classes):
 *
 *   <div class="peak-grid-auto" data-peak-gallery aria-label="Trips">
 *     <img src="…" alt="…">
 *     <figure><img src="…" alt="…"><figcaption>…</figcaption></figure>
 *   </div>
 *
 * data-peak-thumbnails="1" keeps only the first image as a thumbnail (the rest are hidden, still in the
 * lightbox); "0" hides the list. A link or button anywhere opens the lightbox too, at an image with
 * data-peak-slide (a link's href is what happens without the script):
 *
 *   <a href="#trips" data-peak-lightbox="trips" data-peak-slide="2">Photos</a>
 *
 * Labels can be data attributes too, for other languages: data-peak-label-prev, data-peak-label-next,
 * data-peak-label-play, data-peak-label-pause, data-peak-label-go-to="Bild {n}", and on a gallery
 * data-peak-label-open="Öffnen: {alt}" and data-peak-label-close.
 */
import { each } from "./lib/each.js";


const DEFAULTS = {
    autoplay: false,
    interval: 5000,
    startIndex: 0,
    loop: true,
    pauseOnHover: true,
    pauseOnFocus: true,
    keyboard: true,
    indicators: true,
    captions: true,
    drag: true,
    dragThreshold: 40,
    lazy: true
};

const LABELS = {
    prev: "Previous slide",
    next: "Next slide",
    play: "Start slide show",
    pause: "Stop slide show",
    goTo: (n) => `Go to slide ${n}`
};

const GALLERY_LABELS = {
    open: (n, alt) => (alt ? `Open: ${alt}` : `Open image ${n}`),
    close: "Close",
    lightbox: "Images"
};

const instances = new WeakMap();
const galleries = new WeakMap();
let galleryCount = 0;

const canInvoke = typeof HTMLButtonElement !== "undefined" && "command" in HTMLButtonElement.prototype;
const reducedMotion = () =>
    typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Options from data-peak-* attributes: data-peak-autoplay, data-peak-interval="4000", data-peak-loop="false"… */
function dataOptions(el) {
    const options = {};
    for (const [key, fallback] of Object.entries(DEFAULTS)) {
        const value = el.dataset[`peak${key[0].toUpperCase()}${key.slice(1)}`];
        if (value === undefined) continue;
        if (typeof fallback === "boolean") options[key] = value !== "false";
        else if (typeof fallback === "number" && value.trim() !== "" && !Number.isNaN(Number(value))) options[key] = Number(value);
    }
    return options;
}

/** "Bild {n}" → "Bild 3": fills in {name} from values, leaves unknown names as they are */
function fill(text, values) {
    return text.replace(/\{(\w+)\}/g, (match, name) => (name in values ? String(values[name]) : match));
}

/**
 * Labels from data-peak-label-* attributes (data-peak-label-prev, data-peak-label-go-to="Bild {n}"…). Text
 * labels are taken as they are; goTo ({n}) and open ({n}, {alt}: the image's alt text, or its
 * number when it has none) are templates.
 */
function dataLabels(el) {
    const labels = {};
    const d = el.dataset;
    for (const key of ["prev", "next", "play", "pause", "close", "lightbox"]) {
        const value = d[`peakLabel${key[0].toUpperCase()}${key.slice(1)}`];
        if (value !== undefined) labels[key] = value;
    }
    if (d.peakLabelGoTo !== undefined) {
        const text = d.peakLabelGoTo;
        labels.goTo = (n) => fill(text, { n });
    }
    if (d.peakLabelOpen !== undefined) {
        const text = d.peakLabelOpen;
        labels.open = (n, alt) => fill(text, { n, alt: alt || n });
    }
    return labels;
}

class PeakSlider {
    /**
     * @param {HTMLElement} el - the .peak-slider element
     * @param {Object} [options] - see DEFAULTS; data-peak-* attributes on el are read too, options win
     */
    constructor(el, options = {}) {
        if (!(el instanceof HTMLElement)) throw new TypeError("PeakSlider: expected an element");
        const existing = instances.get(el);
        if (existing) return existing;

        this.el = el;
        this.track = el.querySelector(":scope > .peak-slider-track");
        if (!this.track) throw new Error("PeakSlider: missing .peak-slider-track");

        this.settings = Object.assign({}, DEFAULTS, dataOptions(el), options);
        this.labels = Object.assign({}, LABELS, dataLabels(el), options.labels);
        this.slides = Array.from(this.track.children);
        this.total = this.slides.length;
        this.index = -1;
        this.playing = false;
        this.holds = new Set();   // reasons autoplay is held: hover, focus, hidden, drag, closed (no layout)
        this.timer = null;
        this.added = [];          // elements this instance created
        this.addedAttrs = [];     // [element, attribute] pairs this instance set
        this.listeners = [];      // [target, type, handler, options]

        instances.set(el, this);
        this.setup();
    }

    /** The instance on an element, if there is one */
    static get(el) {
        return instances.get(el);
    }

    /** Starts every [data-peak-slider] inside root (default: the document) that isn't started yet */
    static init(root = document) {
        const found = [];
        if (root instanceof Element && root.matches("[data-peak-slider]")) found.push(root);
        found.push(...root.querySelectorAll("[data-peak-slider]"));
        // One without a track (an empty one of a CMS) is left alone: throwing would stop the others
        return found.filter((el) => el.querySelector(":scope > .peak-slider-track")).map((el) => new PeakSlider(el));
    }

    setup() {
        const { el, track, settings } = this;

        /*
         * Carousel pattern (WAI-ARIA APG), without role="group" on the slides: Pico (and so Blades
         * and Peak) styles every [role="group"] as an input group, which lays a card's content out
         * in a row and restyles buttons and fields inside it. Off-screen slides are inert and
         * hidden instead, and the track is a polite live region while autoplay doesn't run.
         * Attributes the author set are kept.
         */
        this.attr(el, "role", "region");
        this.attr(el, "aria-roledescription", "carousel");
        this.attr(track, "tabindex", "0");

        this.dots = [];
        this.controls();

        // No layout (in a closed dialog, details or tab; its stylesheet still loading): it waits, and
        // keeps its slide for when it shows
        if (typeof ResizeObserver === "function") {
            this.sizer = new ResizeObserver(() => this.onResize());
            this.sizer.observe(track);
        }
        if (this.sizer && !this.laidOut()) this.hold("closed");

        // Track position → index
        this.on(track, "scroll", () => this.onScroll(), { passive: true });
        this.on(track, "scrollend", () => this.settle());

        // Off-screen slides: out of the tab order and hidden from assistive technology
        if (typeof IntersectionObserver === "function") {
            this.observer = new IntersectionObserver((entries) => {
                for (const entry of entries) this.setHidden(entry.target, entry.intersectionRatio < 0.5);
            }, { root: track, threshold: [0.5] });
            this.slides.forEach((slide) => this.observer.observe(slide));
        }
        // Slides a script adds or takes out
        this.children = new MutationObserver(() => this.refresh());
        this.children.observe(track, { childList: true });

        if (settings.keyboard) this.on(this.keyTarget(), "keydown", (e) => this.onKey(e));
        if (settings.drag) this.setupDrag();
        if (settings.lazy) this.setupLazy();

        // Invoker Commands: <button commandfor="slider-id" command="--peak-next">
        this.on(el, "command", (e) => this.command(e.command, e.source));

        // Autoplay
        if (settings.autoplay) {
            if (settings.pauseOnHover) {
                this.on(el, "pointerenter", (e) => e.pointerType === "mouse" && this.hold("hover"));
                this.on(el, "pointerleave", (e) => e.pointerType === "mouse" && this.release("hover"));
            }
            if (settings.pauseOnFocus) {
                // Focus on the play button itself doesn't hold: pressing it must start the show
                this.on(el, "focusin", (e) => (e.target === this.playBtn ? this.release("focus") : this.hold("focus")));
                this.on(el, "focusout", (e) => !el.contains(e.relatedTarget) && this.release("focus"));
            }
            this.on(document, "visibilitychange", () =>
                document.hidden ? this.hold("hidden") : this.release("hidden"));
        }

        this.goTo(settings.startIndex, { behavior: "instant" });
        if (settings.autoplay && !reducedMotion()) this.play();
        else this.updatePlayButton();
    }

    /** Buttons, the caption and a dot for each slide; none of them for a single slide */
    controls() {
        const { settings, labels } = this;
        const several = this.total > 1;
        if (several && !this.prevBtn) {
            this.prevBtn = this.part("peak-slider-prev", () => this.button("peak-slider-prev", labels.prev));
            this.nextBtn = this.part("peak-slider-next", () => this.button("peak-slider-next", labels.next));
            this.on(this.prevBtn, "click", () => this.prev());
            this.on(this.nextBtn, "click", () => this.next());
        }

        if (several && settings.autoplay && !this.playBtn) {
            this.playBtn = this.part("peak-slider-play", () => this.button("peak-slider-play", labels.play));
            this.on(this.playBtn, "click", () => (this.playing ? this.pause() : this.play()));
        }

        if (settings.captions && !this.captionEl && this.slides.some((s) => s.dataset.peakCaption !== undefined)) {
            this.captionEl = this.part("peak-slider-caption", () => {
                const caption = document.createElement("div");
                caption.className = "peak-slider-caption";
                caption.setAttribute("aria-hidden", "true"); // the slide's own text says it already
                return caption;
            });
        }

        if (settings.indicators && (several || this.dotsEl)) {
            this.dotsEl ??= this.part("peak-slider-dots", () => {
                const dots = document.createElement("div");
                dots.className = "peak-slider-dots";
                return dots;
            });
            for (let i = this.dots.length; i < this.total; i++) {
                const dot = this.button(null, labels.goTo(i + 1));
                this.on(dot, "click", () => this.goTo(i));
                this.dotsEl.appendChild(dot);
                this.added.push(dot);
                this.dots.push(dot);
            }
            for (const dot of this.dots.splice(this.total)) dot.remove();
        }
        for (const part of [this.prevBtn, this.nextBtn, this.playBtn, this.dotsEl]) if (part) part.hidden = !several;
    }

    /** The track's children changed: the slide shown stays the current one, without a change event */
    refresh() {
        const before = this.slides;
        const shown = before[this.index];
        this.slides = Array.from(this.track.children);
        this.total = this.slides.length;
        for (const slide of before) {
            if (this.slides.includes(slide)) continue;
            this.observer?.unobserve(slide);
            this.setHidden(slide, false);
        }
        for (const slide of this.slides) if (!before.includes(slide)) this.observer?.observe(slide);
        this.controls();
        if (this.settings.lazy) this.setupLazy();
        const i = this.slides.indexOf(shown);
        const to = i < 0 ? Math.min(Math.max(this.index, 0), this.total - 1) : i;
        this.index = -1;
        this.goTo(to, { behavior: "instant" });
        this.updateButtons();
        if (this.total < 2) this.pause();
        else if (before.length < 2 && this.settings.autoplay && !reducedMotion()) this.play();
        else this.updatePlayButton();
    }

    // ---------------------------------------------------------------------------------------------
    // Helpers

    /** Sets an attribute unless the author did, and remembers it for destroy() */
    attr(node, name, value) {
        if (node.hasAttribute(name)) return;
        node.setAttribute(name, value);
        this.addedAttrs.push([node, name]);
    }

    /** The existing part with this class, or a new one from make() */
    part(className, make) {
        const existing = this.el.querySelector(`:scope > .${className}`);
        if (existing) return existing;
        const created = make();
        this.el.appendChild(created);
        this.added.push(created);
        return created;
    }

    button(className, label) {
        const button = document.createElement("button");
        button.type = "button";
        if (className) button.className = className;
        button.setAttribute("aria-label", label);
        return button;
    }

    on(target, type, handler, options) {
        target.addEventListener(type, handler, options);
        this.listeners.push([target, type, handler, options]);
    }

    rtl() {
        return getComputedStyle(this.track).direction === "rtl";
    }

    /** A slide's distance from the track's start edge, in px along the inline axis */
    offset(slide) {
        const s = slide.getBoundingClientRect();
        const t = this.track.getBoundingClientRect();
        return this.rtl() ? t.right - s.right : s.left - t.left;
    }

    /**
     * Whether positions mean anything: the track has a width and scrolls. Without its stylesheet the
     * slides are plain blocks and any of them can be the nearest (WebKit runs a deferred script
     * before a stylesheet that is still loading).
     */
    laidOut() {
        return this.track.clientWidth > 0 && getComputedStyle(this.track).overflowX !== "visible";
    }

    /** The slide nearest the start edge (at the end of the row: the first one fully in view) */
    nearest() {
        let best = 0;
        let distance = Infinity;
        this.slides.forEach((slide, i) => {
            const d = Math.abs(this.offset(slide));
            if (d < distance - 1) {
                best = i;
                distance = d;
            }
        });
        const max = this.track.scrollWidth - this.track.clientWidth;
        if (max > 0 && Math.abs(this.track.scrollLeft) >= max - 1) {
            // Scrolled to the end: the last slides can't reach the start edge
            best = this.slides.findIndex((slide) => this.offset(slide) >= -1);
        }
        return Math.max(0, best);
    }

    setHidden(slide, hidden) {
        // The focus would be lost with a slide that leaves, and the arrow keys with it
        if (hidden && slide.contains(document.activeElement)) this.track.focus({ preventScroll: true });
        slide.inert = hidden;
        slide.toggleAttribute("aria-hidden", hidden);
    }

    // ---------------------------------------------------------------------------------------------
    // Moving

    /**
     * Scrolls to slide i (wrapping around with loop, clamped without).
     * @param {number} i
     * @param {{behavior?: ScrollBehavior}} [options] - "smooth" (default; instant under reduced motion) or "instant"
     */
    goTo(i, { behavior } = {}) {
        if (!this.total) return;
        i = Math.trunc(Number(i)) || 0;
        i = this.settings.loop
            ? ((i % this.total) + this.total) % this.total
            : Math.min(Math.max(i, 0), this.total - 1);
        const slide = this.slides[i];
        const left = this.track.scrollLeft + (this.rtl() ? -this.offset(slide) : this.offset(slide));
        this.target = i;
        clearTimeout(this.targetTimer);
        // A smooth scroll passes other slides on the way: don't report those
        this.targetTimer = setTimeout(() => this.settle(), 1000);
        this.track.scrollTo({ left, behavior: behavior ?? (reducedMotion() ? "instant" : "smooth") });
        this.update(i);
        if (behavior === "instant") this.settle();
        this.restartTimer();
    }

    next() {
        this.goTo(this.index + 1);
    }

    prev() {
        this.goTo(this.index - 1);
    }

    onScroll() {
        if (this.scrollFrame) return;
        this.scrollFrame = requestAnimationFrame(() => {
            this.scrollFrame = null;
            if (!this.laidOut()) return;
            const i = this.nearest();
            if (this.target !== undefined) {
                if (i !== this.target) return;
                this.target = undefined;
            }
            this.update(i);
        });
    }

    /** The track got a layout, lost it, or changed its size */
    onResize() {
        if (!this.laidOut()) return this.hold("closed");
        this.perView = this.countPerView();
        if (this.holds.has("closed")) {
            // The scroll position is gone with the layout
            this.goTo(this.index, { behavior: "instant" });
            this.release("closed");
        }
        this.updateButtons();
    }

    /** The scroll stopped: the position is the truth again */
    settle() {
        clearTimeout(this.targetTimer);
        this.target = undefined;
        if (this.laidOut()) this.update(this.nearest());
        this.updateButtons();
    }

    /** Index changed: dots, caption, buttons, lazy images, and the change event */
    update(i) {
        if (i === this.index) return;
        const previous = this.index;
        this.index = i;
        this.dots.forEach((dot, n) => dot.setAttribute("aria-current", n === i ? "true" : "false"));
        if (this.captionEl) this.captionEl.textContent = this.slides[i]?.dataset.peakCaption ?? "";
        this.updateButtons();
        this.loadNear(i);
        if (previous !== -1) {
            this.el.dispatchEvent(new CustomEvent("peak-slider:change", {
                bubbles: true,
                detail: { index: i, previous, slide: this.slides[i], slider: this }
            }));
        }
    }

    updateButtons() {
        if (!this.prevBtn || this.settings.loop) return;
        const max = this.track.scrollWidth - this.track.clientWidth;
        const at = Math.abs(this.track.scrollLeft);
        const focused = document.activeElement;
        this.prevBtn.disabled = this.target === undefined ? at <= 1 : this.target === 0;
        this.nextBtn.disabled = this.target === undefined ? at >= max - 1 : this.target === this.total - 1;
        // A disabled button loses the focus: on to the other one
        if (focused?.disabled && (focused === this.prevBtn || focused === this.nextBtn)) {
            const other = focused === this.prevBtn ? this.nextBtn : this.prevBtn;
            (other.disabled ? this.track : other).focus({ preventScroll: true });
        }
    }

    // ---------------------------------------------------------------------------------------------
    // Input

    /** In a lightbox the keys work anywhere in the dialog (focus starts on the close button) */
    keyTarget() {
        const dialog = this.el.closest("dialog.peak-lightbox");
        return dialog ?? this.el;
    }

    onKey(e) {
        if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.target.closest("input, textarea, select, [contenteditable]")) return;
        const rtl = this.rtl();
        if (e.key === (rtl ? "ArrowLeft" : "ArrowRight")) this.next();
        else if (e.key === (rtl ? "ArrowRight" : "ArrowLeft")) this.prev();
        else if (e.key === "Home") this.goTo(0);
        else if (e.key === "End") this.goTo(this.total - 1);
        else return;
        e.preventDefault();
    }

    /** Mouse and pen drag the track; touch scrolls it natively */
    setupDrag() {
        const { track } = this;
        let start = null;
        let moved = false;

        this.on(track, "dragstart", (e) => e.preventDefault()); // images would be dragged out
        this.on(track, "pointerdown", (e) => {
            if (e.pointerType === "touch" || e.button !== 0) return;
            // A field, a range (also the before/after slider's) or a player's controls are dragged themselves
            if (e.target.closest("input, textarea, select, video, audio, [contenteditable]")) return;
            start = { x: e.clientX, left: track.scrollLeft, id: e.pointerId };
            moved = false;
        });
        this.on(track, "pointermove", (e) => {
            if (!start || e.pointerId !== start.id) return;
            const dx = e.clientX - start.x;
            if (!moved && Math.abs(dx) < 5) return;
            if (!moved) {
                moved = true;
                track.setPointerCapture(e.pointerId);
                // Snapping and smooth scrolling would fight the pointer
                track.style.scrollSnapType = "none";
                track.style.scrollBehavior = "auto";
                this.hold("drag");
            }
            track.scrollLeft = start.left - dx;
        });
        const end = (e) => {
            if (!start || e.pointerId !== start.id) return;
            const dx = e.clientX - start.x;
            start = null;
            if (!moved) return;
            track.style.scrollSnapType = "";
            track.style.scrollBehavior = "";
            this.release("drag");
            // The click comes right after, or never (let go outside): a later one is real
            setTimeout(() => (moved = false));
            const forward = this.rtl() ? dx > 0 : dx < 0;
            const from = this.index;
            if (Math.abs(dx) < this.settings.dragThreshold) this.goTo(from);
            else this.goTo(this.nearest() === from ? from + (forward ? 1 : -1) : this.nearest());
        };
        this.on(track, "pointerup", end);
        this.on(track, "pointercancel", end);
        // A drag isn't a click on a link or button in the slide
        this.on(track, "click", (e) => {
            if (!moved) return;
            moved = false;
            e.preventDefault();
            e.stopPropagation();
        }, true);
    }

    countPerView() {
        return Math.max(1, Math.round(this.track.clientWidth / (this.slides[0]?.getBoundingClientRect().width || 1)));
    }

    /** Images after the first view load lazily; the ones next to the current slide load early */
    setupLazy() {
        const perView = this.countPerView();
        this.slides.forEach((slide, i) => {
            if (i < perView) return;
            for (const img of slide.matches("img") ? [slide] : slide.querySelectorAll("img")) {
                if (!img.hasAttribute("loading")) this.attr(img, "loading", "lazy");
            }
        });
        this.perView = perView;
    }

    loadNear(i) {
        if (!this.settings.lazy || !this.perView) return;
        for (const n of [i - 1, i + this.perView]) {
            // Past an end is the other end only with loop
            const slide = this.slides[this.settings.loop ? (n + this.total) % this.total : n];
            if (!slide) continue;
            for (const img of slide.matches("img") ? [slide] : slide.querySelectorAll("img")) {
                if (img.loading === "lazy") img.loading = "eager";
            }
        }
    }

    /**
     * Runs an Invoker Command: --peak-next, --peak-prev, --peak-first, --peak-last, --peak-go-to (the button's value is the
     * index), --peak-play, --peak-pause, --peak-toggle (autoplay)
     */
    command(name, source) {
        switch (name) {
            case "--peak-next": return this.next();
            case "--peak-prev": return this.prev();
            case "--peak-first": return this.goTo(0);
            case "--peak-last": return this.goTo(this.total - 1);
            case "--peak-go-to": return this.goTo(Number(source?.value ?? 0));
            case "--peak-play": return this.play();
            case "--peak-pause": return this.pause();
            case "--peak-toggle": return this.playing ? this.pause() : this.play();
        }
    }

    // ---------------------------------------------------------------------------------------------
    // Autoplay

    /** Starts autoplay (also with the autoplay option off); overrides hover and focus until they happen again */
    play() {
        if (this.total < 2) return;
        const was = this.playing;
        this.playing = true;
        this.holds.delete("hover");
        this.holds.delete("focus");
        this.restartTimer();
        this.updatePlayButton();
        if (!was) this.el.dispatchEvent(new CustomEvent("peak-slider:play", { bubbles: true, detail: { slider: this } }));
    }

    /** Stops autoplay until play() or the play button */
    pause() {
        const was = this.playing;
        this.playing = false;
        this.restartTimer();
        this.updatePlayButton();
        if (was) this.el.dispatchEvent(new CustomEvent("peak-slider:pause", { bubbles: true, detail: { slider: this } }));
    }

    hold(reason) {
        this.holds.add(reason);
        this.restartTimer();
    }

    release(reason) {
        this.holds.delete(reason);
        this.restartTimer();
    }

    /** True while autoplay is on and nothing holds it */
    get running() {
        return this.playing && this.holds.size === 0;
    }

    restartTimer() {
        clearInterval(this.timer);
        this.timer = null;
        if (this.running) this.timer = setInterval(() => this.next(), this.settings.interval);
        // While it rotates, announcing every slide would be noise (APG)
        this.track.setAttribute("aria-live", this.running ? "off" : "polite");
    }

    updatePlayButton() {
        if (!this.playBtn) return;
        this.playBtn.toggleAttribute("data-peak-playing", this.playing);
        this.playBtn.setAttribute("aria-label", this.playing ? this.labels.pause : this.labels.play);
    }

    // ---------------------------------------------------------------------------------------------

    /** Stops autoplay, removes listeners and created elements, and restores the markup */
    destroy() {
        clearInterval(this.timer);
        clearTimeout(this.targetTimer);
        cancelAnimationFrame(this.scrollFrame);
        this.observer?.disconnect();
        this.sizer?.disconnect();
        this.children?.disconnect();
        for (const [target, type, handler, options] of this.listeners) {
            target.removeEventListener(type, handler, options);
        }
        for (const node of this.added) node.remove();
        for (const [node, name] of this.addedAttrs) node.removeAttribute(name);
        for (const slide of this.slides) this.setHidden(slide, false);
        this.track.removeAttribute("aria-live");
        if (this.playBtn?.isConnected) this.playBtn.removeAttribute("data-peak-playing");
        if (this.captionEl?.isConnected) this.captionEl.textContent = "";
        this.listeners = [];
        this.added = [];
        this.addedAttrs = [];
        this.dots = [];
        instances.delete(this.el);
    }
}

// -------------------------------------------------------------------------------------------------
// Gallery

/**
 * The image of a gallery item: the item itself, or an img in it (also inside a picture). Not one in
 * a link: the thumbnail is a button, and a button can't sit inside a link.
 */
function imageOf(item) {
    if (item.matches("img")) return item;
    if (item.matches("picture")) return item.querySelector(":scope > img");
    return item.querySelector(":scope > img, :scope > picture > img");
}

/** The element that stands for the image: its picture if it has one, else the img */
const mediaOf = (img) => (img.parentElement?.matches("picture") ? img.parentElement : img);

class PeakGallery {
    /**
     * @param {HTMLElement} el - the [data-peak-gallery] element; its children with an image are the items
     * @param {Object} [options] - the lightbox slider's options (see PeakSlider); data-peak-* attributes on el are read too
     */
    constructor(el, options = {}) {
        if (!(el instanceof HTMLElement)) throw new TypeError("PeakGallery: expected an element");
        const existing = galleries.get(el);
        if (existing) return existing;
        this.el = el;
        this.options = options;
        this.labels = Object.assign({}, LABELS, GALLERY_LABELS, dataLabels(el), options.labels);
        galleries.set(el, this);
        this.setup();
    }

    /** The gallery on an element, if there is one */
    static get(el) {
        return galleries.get(el);
    }

    /** Starts every [data-peak-gallery] inside root (default: the document) that isn't started yet */
    static init(root = document) {
        const found = [];
        if (root instanceof Element && root.matches("[data-peak-gallery]")) found.push(root);
        found.push(...root.querySelectorAll("[data-peak-gallery]"));
        return found.map((el) => new PeakGallery(el));
    }

    setup() {
        const { el, labels } = this;
        const shown = Number.parseInt(this.options.thumbnails ?? el.dataset.peakThumbnails, 10);
        this.shown = Number.isNaN(shown) ? Infinity : Math.max(0, shown);
        let id = `${el.id || `peak-gallery-${++galleryCount}`}-lightbox`;
        while (document.getElementById(id)) id = `peak-gallery-${++galleryCount}-lightbox`;
        const name = el.getAttribute("aria-label") || labels.lightbox;

        /*
         * Peak's lightbox: a modal dialog that closes on Esc and a click on the backdrop, with a
         * close button and a full-screen slider (Peak 1.8, dialog.peak-lightbox). It goes right
         * after the gallery, so in Peak's scoped build it is inside the same .peak root.
         */
        const dialog = document.createElement("dialog");
        dialog.id = id;
        dialog.className = "peak-lightbox";
        dialog.setAttribute("closedby", "any");
        dialog.setAttribute("aria-label", name);
        const close = document.createElement("button");
        close.type = "button";
        close.setAttribute("rel", "prev");
        close.setAttribute("aria-label", labels.close);
        close.setAttribute("command", "close");
        close.setAttribute("commandfor", id);
        // Without Invoker Commands, and without peak-commands.js
        if (!canInvoke) close.addEventListener("click", () => dialog.close());
        const slider = document.createElement("div");
        slider.className = "peak-slider";
        slider.setAttribute("aria-label", name);
        const track = document.createElement("div");
        track.className = "peak-slider-track";
        slider.append(track);
        dialog.append(close, slider);

        // Each item: a slide in the lightbox (a copy of its image), and its image becomes a thumbnail
        this.thumbs = [];
        this.hid = [];            // elements this gallery hid
        this.triggers = [];       // [element, attribute] pairs set on links and buttons
        this.items = Array.from(el.children).filter((item) => imageOf(item));
        this.items.forEach((item, i) => {
            const img = imageOf(item);
            const media = mediaOf(img);
            const alt = img.getAttribute("alt");

            const slide = media.cloneNode(true);
            slide.removeAttribute("class");
            for (const node of [slide, ...slide.querySelectorAll("[id]")]) node.removeAttribute("id");
            /*
             * The thumbnail's sizes describe a column of the grid ("33vw"): kept on the copy, the
             * browser picked the same small file from srcset for the full-screen slide (B80).
             */
            for (const el of [slide, ...slide.querySelectorAll("source, img")]) {
                if (el.matches("source, img") && el.hasAttribute("srcset")) el.setAttribute("sizes", "100vw");
            }
            const caption = item.querySelector(":scope > figcaption")?.textContent.trim();
            if (caption) slide.dataset.peakCaption = caption;
            track.append(slide);

            // Past the thumbnails: only a slide (hidden, not removed: without the script it shows)
            if (i >= this.shown) {
                this.hide(item);
                return;
            }

            // The button is named, so the image in it is decorative
            const thumb = document.createElement("button");
            thumb.type = "button";
            thumb.className = "peak-lightbox-thumb";
            thumb.setAttribute("command", "show-modal");
            thumb.setAttribute("commandfor", id);
            thumb.dataset.peakSlide = String(i);
            thumb.setAttribute("aria-label", labels.open(i + 1, alt ?? ""));
            media.replaceWith(thumb);
            thumb.append(media);
            img.setAttribute("alt", "");
            this.thumbs.push({ thumb, media, img, alt });
        });

        // No thumbnails at all: the lightbox opens from links and buttons only
        if (this.shown === 0) this.hide(el);

        el.after(dialog);
        this.dialog = dialog;

        // Links and buttons that open it: <a data-peak-lightbox="gallery-id">, also by the dialog's id
        if (el.id) {
            for (const trigger of document.querySelectorAll("[data-peak-lightbox]")) {
                const ref = trigger.dataset.peakLightbox;
                if (ref !== el.id && ref !== id) continue;
                for (const [name, value] of [["aria-haspopup", "dialog"], ["aria-controls", id]]) {
                    if (trigger.hasAttribute(name)) continue;
                    trigger.setAttribute(name, value);
                    this.triggers.push([trigger, name]);
                }
            }
        }

        this.slider = new PeakSlider(slider, Object.assign({}, dataOptions(el), this.options, { labels: this.labels }));
    }

    hide(node) {
        if (node.hidden) return;
        node.hidden = true;
        this.hid.push(node);
    }

    /** Opens the lightbox at image i (counted over every image, thumbnail or not) */
    open(i = 0) {
        openLightbox(this.dialog, i);
    }

    /** Removes the lightbox and gives the items their images back */
    destroy() {
        this.slider.destroy();
        if (this.dialog.open) this.dialog.close();
        this.dialog.remove();
        for (const node of this.hid) node.hidden = false;
        for (const [node, name] of this.triggers) node.removeAttribute(name);
        this.hid = [];
        this.triggers = [];
        for (const { thumb, media, img, alt } of this.thumbs) {
            thumb.replaceWith(media);
            if (alt === null) img.removeAttribute("alt");
            else img.setAttribute("alt", alt);
        }
        this.thumbs = [];
        galleries.delete(this.el);
    }
}

/**
 * Opens a lightbox dialog (unless it is open) and shows slide i. Once the dialog is open its slider
 * has a layout, so the slide is set before the next paint.
 */
function openLightbox(dialog, i) {
    if (dialog instanceof HTMLDialogElement && !dialog.open) dialog.showModal();
    const slider = dialog.querySelector(".peak-slider");
    if (!slider) return;
    const instance = instances.get(slider) ?? new PeakSlider(slider);
    instance.goTo(Number(i) || 0, { behavior: "instant" });
}

/** The lightbox dialog a [data-peak-lightbox] trigger names: a gallery's, or a dialog itself */
function lightboxOf(trigger) {
    const target = document.getElementById(trigger.dataset.peakLightbox);
    if (!target) return null;
    if (target instanceof HTMLDialogElement) return target;
    return galleries.get(target)?.dialog ?? null;
}

PeakSlider.Gallery = PeakGallery;

// -------------------------------------------------------------------------------------------------
// Page-wide behavior, set up once

// Once per page, also when the script comes twice (on its own and in peak.js): every slider would
// get a second set of buttons and dots. The class of a second copy still works when called.
const once = Symbol.for("@instacks/peak/slider");
if (typeof document !== "undefined" && !globalThis[once]) {
    globalThis[once] = true;
    /*
     * Lightbox thumbnails: <button command="show-modal" commandfor="photos" data-peak-slide="2">.
     * The dialog opens after the click (the command runs then); on the next frame its slider can
     * be scrolled. Works without an instance too, by scrolling the track directly.
     */
    document.addEventListener("click", (e) => {
        const thumb = e.target.closest?.("[commandfor][data-peak-slide]");
        if (!thumb) return;
        const dialog = document.getElementById(thumb.getAttribute("commandfor"));
        if (!dialog) return;
        requestAnimationFrame(() => {
            // No Invoker Commands and no peak-commands.js: open it here
            if (dialog instanceof HTMLDialogElement && !dialog.open && thumb.getAttribute("command") !== "show-modal") return;
            openLightbox(dialog, thumb.dataset.peakSlide);
        });
    });

    /*
     * Links and buttons anywhere: <a href="#trips" data-peak-lightbox="trips" data-peak-slide="2">.
     * A link opened in a new tab or window (a modifier key) stays a link.
     */
    document.addEventListener("click", (e) => {
        const trigger = e.target.closest?.("[data-peak-lightbox]");
        if (!trigger || e.defaultPrevented) return;
        if (trigger.matches("a[href]") && (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) return;
        const dialog = lightboxOf(trigger);
        if (!dialog) return;
        e.preventDefault();
        openLightbox(dialog, trigger.dataset.peakSlide);
    });

    // Custom commands in browsers without Invoker Commands
    if (!canInvoke) {
        document.addEventListener("click", (e) => {
            const button = e.target.closest?.("button[commandfor][command^='--']");
            if (!button) return;
            const target = document.getElementById(button.getAttribute("commandfor"));
            const instance = target && instances.get(target);
            instance?.command(button.getAttribute("command"), button);
        });
    }

    // Start every [data-peak-gallery] and [data-peak-slider] once the document is parsed, and as they are added
    each("[data-peak-gallery]", (el) => PeakGallery.init(el));
    each("[data-peak-slider]", (el) => PeakSlider.init(el));
}

export default PeakSlider;
