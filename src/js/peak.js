/*!
 * peak.js: all of Peak's scripts in one file (docs: site/pages/getting-started.html#scripts):
 * peak-scheme.js, peak-commands.js, peak-csv.js, peak-copy.js, peak-scrollspy.js,
 * peak-current.js, peak-filter.js, peak-countdown.js, peak-form.js, peak-toast.js and
 * peak-slider.js, in that order.
 *
 * Load it in <head> as a classic script (no module, no defer): the saved light/dark scheme and
 * remembered banners are then set before the first paint, and the rest waits for the document.
 * Like peak-slider.js it sets window.PeakSlider (and is an ES module with the same default export
 * as peak.mjs); like peak-toast.js it sets window.PeakToast. A script that also comes on its own
 * runs once.
 */
import "./peak-scheme.js";
import "./peak-commands.js";
import "./peak-csv.js";
import "./peak-copy.js";
import "./peak-scrollspy.js";
import "./peak-current.js";
import "./peak-filter.js";
import "./peak-countdown.js";
import "./peak-form.js";
import "./peak-toast.js";

export { default } from "./peak-slider.js";
