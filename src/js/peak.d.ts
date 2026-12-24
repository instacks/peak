// peak.js: the slider's API (its only export), with the other scripts' side effects; it also sets
// window.PeakToast (peak-toast.js)
export * from "./peak-slider.js";
export { default } from "./peak-slider.js";
import "./peak-toast.js";
