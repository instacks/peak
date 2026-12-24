// peak-toast.js: toasts that close by themselves, shown by a button, the address or a script
export interface PeakToastOptions {
  /** The toast's text (or a node) */
  message?: string | Node;
  /** One of Peak's colors: "success", "danger", "warning", "info", "secondary", "accent" */
  variant?: string;
  /** Milliseconds until it closes, at least 2000 (default: 5000; 0 keeps it open) */
  duration?: number;
  /** The close button's label (default: "Close") */
  close?: string;
}

export interface PeakToastApi {
  /** Makes a toast from the options and shows it (it is removed once closed), or shows a toast in the page (an element or its id) */
  show(target: PeakToastOptions | HTMLElement | string): HTMLElement | null;
  /** Closes a toast (an element or its id) */
  hide(target: HTMLElement | string): HTMLElement | null;
}

declare const PeakToast: PeakToastApi;
export default PeakToast;

declare global {
  interface Window {
    PeakToast: PeakToastApi;
  }
}
