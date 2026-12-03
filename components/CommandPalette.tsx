"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

export interface CommandItem {
  id: string;
  label: string;
  group: "Actions" | "Curated Lists" | "Switch Region";
  keywords?: string;
  shortcut?: string;
  onSelect: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  items: CommandItem[];
  onClose: () => void;
}

export default function CommandPalette({ isOpen, items, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const navSourceRef = useRef<"keyboard" | "mouse">("keyboard");

  const normalizedQuery = query.trim().toLowerCase();
  const filteredItems = normalizedQuery
    ? items.filter((item) => {
        const haystack = `${item.label} ${item.group} ${item.keywords || ""}`.toLowerCase();
        return haystack.includes(normalizedQuery);
      })
    : items;

  const safeActiveIndex =
    filteredItems.length === 0 ? 0 : Math.min(activeIndex, filteredItems.length - 1);
  const activeItem = filteredItems[safeActiveIndex];
  const activeItemId = activeItem?.id ?? null;

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 10);
    return () => clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !activeItemId || navSourceRef.current !== "keyboard") return;

    if (safeActiveIndex === 0 && listContainerRef.current) {
      listContainerRef.current.scrollTop = 0;
      return;
    }

    const activeEl = itemRefs.current[activeItemId];
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [isOpen, activeItemId, safeActiveIndex]);

  const handleClose = () => {
    setQuery("");
    setActiveIndex(0);
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleEscapeCapture = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setQuery("");
        setActiveIndex(0);
        onClose();
      }
    };
    window.addEventListener("keydown", handleEscapeCapture, true);
    return () => window.removeEventListener("keydown", handleEscapeCapture, true);
  }, [isOpen, onClose]);

  const handleSelectItem = (item: CommandItem) => {
    handleClose();
    item.onSelect();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      handleClose();
      return;
    }

    if (filteredItems.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      e.stopPropagation();
      navSourceRef.current = "keyboard";
      setActiveIndex((safeActiveIndex + 1) % filteredItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      navSourceRef.current = "keyboard";
      setActiveIndex((safeActiveIndex - 1 + filteredItems.length) % filteredItems.length);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.stopPropagation();
    } else if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      if (activeItem) {
        handleSelectItem(activeItem);
      }
    }
  };

  const groups: Array<CommandItem["group"]> = ["Actions", "Curated Lists", "Switch Region"];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleClose}
          className="fixed inset-0 z-[110] bg-slate-950/70 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            className="w-full max-w-lg rounded-2xl border bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800 shadow-2xl overflow-hidden text-slate-900 dark:text-gray-100"
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-gray-200 dark:border-gray-800">
              <span className="text-slate-400 dark:text-gray-500 text-sm">⌘</span>
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                placeholder="Type a command, region, or curated list..."
                className="flex-1 bg-transparent text-sm focus:outline-none text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500"
              />
              <button
                type="button"
                onClick={handleClose}
                className="text-[11px] px-1.5 py-0.5 rounded border border-gray-300 dark:border-gray-700 text-slate-500 dark:text-gray-400"
              >
                ESC
              </button>
            </div>

            <div ref={listContainerRef} className="max-h-80 overflow-y-auto p-2">
              {filteredItems.length === 0 ? (
                <p className="text-center text-xs text-slate-500 dark:text-gray-400 py-8">
                  No matching commands.
                </p>
              ) : (
                groups.map((group) => {
                  const groupItems = filteredItems.filter((item) => item.group === group);
                  if (groupItems.length === 0) return null;

                  return (
                    <div key={group} className="mb-2 last:mb-0">
                      <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-gray-500">
                        {group}
                      </div>
                      {groupItems.map((item) => {
                        const globalIndex = filteredItems.findIndex((x) => x.id === item.id);
                        const isActive = globalIndex === safeActiveIndex;
                        return (
                          <button
                            key={item.id}
                            ref={(el) => {
                              itemRefs.current[item.id] = el;
                            }}
                            type="button"
                            onMouseEnter={() => {
                              navSourceRef.current = "mouse";
                              setActiveIndex(globalIndex);
                            }}
                            onClick={() => handleSelectItem(item)}
                            className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left text-xs sm:text-sm transition-colors ${
                              isActive
                                ? "bg-blue-600 text-white"
                                : "text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-gray-800/70"
                            }`}
                          >
                            <span className="truncate font-medium">{item.label}</span>
                            {item.shortcut && (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${
                                  isActive
                                    ? "border-blue-400 text-blue-100"
                                    : "border-gray-300 dark:border-gray-700 text-slate-400 dark:text-gray-500"
                                }`}
                              >
                                {item.shortcut}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
