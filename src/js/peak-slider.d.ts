export interface PeakSliderLabels {
  /** Previous button (default: "Previous slide") */
  prev?: string;
  /** Next button (default: "Next slide") */
  next?: string;
  /** Play button while paused (default: "Start slide show") */
  play?: string;
  /** Play button while playing (default: "Stop slide show") */
  pause?: string;
  /** A dot (default: n => `Go to slide ${n}`) */
  goTo?: (n: number) => string;
}

/** Data attributes work too: data-label-prev, data-label-go-to="Bild {n}", data-label-open="Öffnen: {alt}"… */
export interface PeakGalleryLabels extends PeakSliderLabels {
  /** A thumbnail (default: (n, alt) => alt ? `Open: ${alt}` : `Open image ${n}`) */
  open?: (n: number, alt: string) => string;
  /** The lightbox's close button (default: "Close") */
  close?: string;
  /** The lightbox's name when the gallery has no aria-label (default: "Images") */
  lightbox?: string;
}

/** The lightbox slider's options; the gallery's data attributes are read too */
export interface PeakGalleryOptions extends Omit<PeakSliderOptions, "labels"> {
  labels?: PeakGalleryLabels;
  /**
   * How many images are thumbnails (data-thumbnails; default: all). The rest are hidden, still in
   * the lightbox; 0 hides the list, for a lightbox opened by [data-peak-lightbox] links and buttons
   */
  thumbnails?: number;
}

/**
 * One list of images that becomes lightbox thumbnails and the lightbox ([data-peak-gallery]).
 * At run time it is PeakSlider.Gallery (the script has one export); the name is a type only.
 */
declare class PeakGallery {
  /** Returns the existing gallery if the element already has one */
  constructor(container: HTMLElement, options?: PeakGalleryOptions);
  /** The gallery on an element, if there is one */
  static get(el: Element): PeakGallery | undefined;
  /** Starts every [data-peak-gallery] in root (default: document); runs once on its own when the page is parsed */
  static init(root?: ParentNode): PeakGallery[];

  readonly el: HTMLElement;
  /** The gallery's children that hold an image */
  readonly items: HTMLElement[];
  /** The lightbox, right after the gallery */
  readonly dialog: HTMLDialogElement;
  /** The lightbox's slider */
  readonly slider: PeakSlider;
  /** Opens the lightbox at image i (counted over all images, thumbnails or not; default 0) */
  open(i?: number): void;
  /** Removes the lightbox and gives the items their images back, shown again */
  destroy(): void;
}
export type { PeakGallery };

/** Each option can also be a data attribute on the slider: data-autoplay, data-interval="4000", data-loop="false"… */
export interface PeakSliderOptions {
  /** Cycle through the slides, with a play/pause button (default: false). Starts paused under prefers-reduced-motion */
  autoplay?: boolean;
  /** Autoplay interval in ms (default: 5000) */
  interval?: number;
  /** Initial slide index (default: 0) */
  startIndex?: number;
  /** Next on the last slide goes to the first, and back (default: true); without it the buttons are disabled at the ends */
  loop?: boolean;
  /** Hold autoplay while the mouse is over the slider (default: true) */
  pauseOnHover?: boolean;
  /** Hold autoplay while focus is in the slider (default: true) */
  pauseOnFocus?: boolean;
  /** Arrow keys, Home and End (default: true); in a lightbox anywhere in the dialog */
  keyboard?: boolean;
  /** Dots (default: true) */
  indicators?: boolean;
  /** The current slide's data-caption (default: true) */
  captions?: boolean;
  /** Drag with a mouse or pen; touch always scrolls natively (default: true) */
  drag?: boolean;
  /** Drag distance in px that moves to the next slide (default: 40) */
  dragThreshold?: number;
  /** loading="lazy" on images after the first view, the neighbors of the current slide load early (default: true) */
  lazy?: boolean;
  /** Button and slide labels, for other languages */
  labels?: PeakSliderLabels;
}

export interface PeakSliderChangeDetail {
  index: number;
  previous: number;
  slide: HTMLElement;
  slider: PeakSlider;
}

declare global {
  interface HTMLElementEventMap {
    "peak-slider:change": CustomEvent<PeakSliderChangeDetail>;
    "peak-slider:play": CustomEvent<{ slider: PeakSlider }>;
    "peak-slider:pause": CustomEvent<{ slider: PeakSlider }>;
  }
}

export default class PeakSlider {
  /** The gallery: one list of images that becomes lightbox thumbnails and the lightbox */
  static Gallery: typeof PeakGallery;

  /** Returns the existing instance if the element already has one */
  constructor(container: HTMLElement, options?: PeakSliderOptions);

  /** The instance on an element, if there is one */
  static get(el: Element): PeakSlider | undefined;
  /** Starts every [data-peak-slider] in root (default: document); runs once on its own when the page is parsed */
  static init(root?: ParentNode): PeakSlider[];

  readonly el: HTMLElement;
  readonly track: HTMLElement;
  readonly slides: HTMLElement[];
  readonly total: number;
  /** Index of the current slide */
  readonly index: number;
  /** Autoplay is on (it may be held by hover, focus or a hidden tab) */
  readonly playing: boolean;
  /** Autoplay is on and nothing holds it */
  readonly running: boolean;

  next(): void;
  prev(): void;
  goTo(index: number, options?: { behavior?: ScrollBehavior }): void;
  /** Runs a command: --next, --prev, --first, --last, --go-to (source.value), --play, --pause, --toggle */
  command(name: string, source?: { value?: string } | null): void;
  play(): void;
  pause(): void;
  /** Same as play() */
  startAutoplay(): void;
  /** Same as pause() */
  stopAutoplay(): void;
  destroy(): void;
}
