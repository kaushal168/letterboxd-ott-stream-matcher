import { flushSync } from "react-dom";

interface DocumentWithViewTransition {
  startViewTransition?: (callback: () => void) => {
    finished: Promise<void>;
  };
}

/**
 * Runs a theme change inside an RTL View Transition wipe when supported and allowed by reduced-motion settings.
 */
export function runThemeTransition(applyThemeChange: () => void): void {
  if (typeof document === "undefined" || typeof window === "undefined") {
    applyThemeChange();
    return;
  }

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const doc = document as Document & DocumentWithViewTransition;

  if (prefersReducedMotion || typeof doc.startViewTransition !== "function") {
    applyThemeChange();
    return;
  }

  const root = document.documentElement;
  root.classList.add("theme-transitioning");

  try {
    const transition = doc.startViewTransition(() => {
      flushSync(() => {
        applyThemeChange();
      });
    });

    transition.finished
      .catch(() => {
        // Ignore aborted transition errors
      })
      .finally(() => {
        root.classList.remove("theme-transitioning");
      });
  } catch {
    root.classList.remove("theme-transitioning");
    applyThemeChange();
  }
}
