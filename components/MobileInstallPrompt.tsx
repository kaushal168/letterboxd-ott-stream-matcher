"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

type BrowserHint = "safari" | "chrome-ios" | "other-ios" | "android" | "in-app" | "other";

export interface MobileInstallSnapshot {
  eligible: boolean;
  platform: "ios" | "android" | "other";
  browserHint: BrowserHint;
  canPromptNative: boolean;
}

const SERVER_SNAPSHOT: MobileInstallSnapshot = {
  eligible: false,
  platform: "other",
  browserHint: "other",
  canPromptNative: false,
};

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedInSession = false;
let cachedSnapshot: MobileInstallSnapshot = SERVER_SNAPSHOT;
const listeners = new Set<() => void>();
let globalListenersAttached = false;

function computeInstallSnapshot(): MobileInstallSnapshot {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;

  const isStandalone =
    installedInSession ||
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);

  if (isStandalone) {
    return SERVER_SNAPSHOT;
  }

  const ua = window.navigator.userAgent || "";
  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);

  // Strictly mobile-only: never show on desktop browsers (even when resized narrow).
  if (!isIOS && !isAndroid) {
    return SERVER_SNAPSHOT;
  }

  const isInApp = /Instagram|FBAN|FBAV|Line\/|Snapchat|Twitter|LinkedInApp/i.test(ua);
  let browserHint: BrowserHint = isAndroid ? "android" : "safari";
  if (isInApp) {
    browserHint = "in-app";
  } else if (isIOS) {
    if (/CriOS/i.test(ua)) {
      browserHint = "chrome-ios";
    } else if (/FxiOS|EdgiOS|OPiOS/i.test(ua)) {
      browserHint = "other-ios";
    } else {
      browserHint = "safari";
    }
  }

  return {
    eligible: true,
    platform: isIOS ? "ios" : "android",
    browserHint,
    canPromptNative: Boolean(deferredPrompt),
  };
}

function refreshSnapshot() {
  const next = computeInstallSnapshot();
  if (
    next.eligible !== cachedSnapshot.eligible ||
    next.platform !== cachedSnapshot.platform ||
    next.browserHint !== cachedSnapshot.browserHint ||
    next.canPromptNative !== cachedSnapshot.canPromptNative
  ) {
    cachedSnapshot = next;
    listeners.forEach((cb) => cb());
  }
}

function attachGlobalListeners() {
  if (globalListenersAttached || typeof window === "undefined") return;
  globalListenersAttached = true;

  window.addEventListener("beforeinstallprompt", (e: Event) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    refreshSnapshot();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installedInSession = true;
    refreshSnapshot();
  });

  const mediaQuery = window.matchMedia("(display-mode: standalone)");
  mediaQuery.addEventListener?.("change", refreshSnapshot);
}

function subscribeInstallStore(callback: () => void) {
  attachGlobalListeners();
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function getInstallSnapshot(): MobileInstallSnapshot {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  const next = computeInstallSnapshot();
  if (
    next.eligible !== cachedSnapshot.eligible ||
    next.platform !== cachedSnapshot.platform ||
    next.browserHint !== cachedSnapshot.browserHint ||
    next.canPromptNative !== cachedSnapshot.canPromptNative
  ) {
    cachedSnapshot = next;
  }
  return cachedSnapshot;
}

export function useMobileInstall() {
  const state = useSyncExternalStore(
    subscribeInstallStore,
    getInstallSnapshot,
    () => SERVER_SNAPSHOT
  );
  const [isGuideOpen, setIsGuideOpen] = useState(false);

  useEffect(() => {
    if (!state.eligible || typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Non-fatal: iOS and manual install guides still work without a service worker.
    });
  }, [state.eligible]);

  const triggerInstall = async () => {
    if (deferredPrompt) {
      const promptEvent = deferredPrompt;
      deferredPrompt = null;
      refreshSnapshot();
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice.outcome === "accepted") {
          installedInSession = true;
          refreshSnapshot();
        }
        return;
      } catch {
        // Fall back to step-by-step instructions if native prompt fails.
      }
    }
    setIsGuideOpen(true);
  };

  return {
    isInstallVisible: state.eligible,
    browserHint: state.browserHint,
    platform: state.platform,
    isGuideOpen,
    openGuide: () => setIsGuideOpen(true),
    closeGuide: () => setIsGuideOpen(false),
    triggerInstall,
  };
}

interface InstallGuideModalProps {
  isOpen: boolean;
  browserHint: BrowserHint;
  onClose: () => void;
}

export function InstallGuideModal({ isOpen, browserHint, onClose }: InstallGuideModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey, true);
    return () => window.removeEventListener("keydown", handleKey, true);
  }, [isOpen, onClose]);

  const steps: string[] =
    browserHint === "in-app"
      ? [
          "In-app browsers block adding apps directly to your Home Screen.",
          "Tap the browser menu (••• or ⋮) and select \"Open in Safari\" or \"Open in Chrome\".",
          "Then tap \"Add to Home Screen\" again from there.",
        ]
      : browserHint === "safari"
      ? [
          "Tap the Share button (square with an up arrow ↑) in Safari's bottom bar.",
          "Scroll down the share sheet and tap \"Add to Home Screen\" (+).",
          "Keep the name \"CineFind\" and tap \"Add\" in the top right.",
        ]
      : browserHint === "chrome-ios" || browserHint === "other-ios"
      ? [
          "Tap the Share icon (square with an up arrow ↑) in the address bar.",
          "Scroll down and tap \"Add to Home Screen\" (+) — or choose \"Open in Safari\" if your iOS version doesn't list it.",
          "Keep the name \"CineFind\" and tap \"Add\".",
        ]
      : [
          "Tap your browser's menu button (⋮ or ☰) in the top or bottom corner.",
          "Select \"Add to Home screen\" or \"Install app\".",
          "Confirm \"CineFind\" to pin it alongside your apps.",
        ];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[105] bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-guide-title"
            className="w-full max-w-md rounded-2xl border bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800 shadow-2xl p-5 text-slate-900 dark:text-gray-100"
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo.png"
                  alt="CineFind App Icon"
                  className="w-12 h-12 rounded-xl object-cover shadow-md border border-slate-200 dark:border-gray-700 shrink-0"
                />
                <div>
                  <h2 id="install-guide-title" className="text-base font-bold leading-snug">
                    Add CineFind to Home Screen
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-gray-400 mt-0.5">
                    Launches full-screen with the CineFind icon
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close install instructions"
                className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-100 dark:bg-gray-800 hover:bg-slate-200 dark:hover:bg-gray-700 text-sm transition-colors shrink-0"
              >
                ✕
              </button>
            </div>

            <ol className="space-y-2.5 text-sm text-slate-700 dark:text-gray-200">
              {steps.map((step, idx) => (
                <li
                  key={step}
                  className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-gray-800/70 border border-slate-200/80 dark:border-gray-700/70"
                >
                  <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span className="text-xs sm:text-sm leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors"
              >
                Got it
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
