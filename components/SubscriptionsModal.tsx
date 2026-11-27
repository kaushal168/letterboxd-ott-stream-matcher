"use client";

import { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { POPULAR_PLATFORMS } from "@/lib/constants";

interface SubscriptionsModalProps {
  isOpen: boolean;
  mySubscriptions: string[];
  discoveredProviders: string[];
  onToggleSubscription: (provider: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}

export default function SubscriptionsModal({
  isOpen,
  mySubscriptions,
  discoveredProviders,
  onToggleSubscription,
  onClearAll,
  onClose,
}: SubscriptionsModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  const allPlatforms = Array.from(
    new Set([...POPULAR_PLATFORMS, ...discoveredProviders, ...mySubscriptions])
  ).sort((a, b) => a.localeCompare(b));

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="subs-modal-title"
            className="w-full max-w-lg rounded-2xl border bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800 shadow-2xl p-6 text-slate-900 dark:text-gray-100"
          >
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <h2 id="subs-modal-title" className="text-lg font-bold">
                  My OTT Subscriptions
                </h2>
                <p className="text-xs text-slate-500 dark:text-gray-400 mt-1">
                  Saved locally in your browser so you can filter any list with one click.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close subscriptions editor"
                className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-100 dark:bg-gray-800 hover:bg-slate-200 dark:hover:bg-gray-700 text-sm transition-colors"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-wrap gap-2 max-h-72 overflow-y-auto py-1">
              {allPlatforms.map((platform) => {
                const active = mySubscriptions.includes(platform);
                return (
                  <button
                    key={platform}
                    type="button"
                    onClick={() => onToggleSubscription(platform)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all border ${
                      active
                        ? "bg-amber-500 text-white border-amber-500 shadow-sm"
                        : "bg-slate-50 dark:bg-gray-800/70 text-slate-700 dark:text-gray-300 border-gray-300 dark:border-gray-700 hover:border-amber-400"
                    }`}
                  >
                    {active ? "★ " : "+ "}
                    {platform}
                  </button>
                );
              })}
            </div>

            <div className="mt-6 pt-4 border-t border-gray-200 dark:border-gray-800 flex items-center justify-between">
              <button
                type="button"
                onClick={onClearAll}
                disabled={mySubscriptions.length === 0}
                className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline disabled:opacity-40"
              >
                Clear All ({mySubscriptions.length})
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white transition-colors"
              >
                Done
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
