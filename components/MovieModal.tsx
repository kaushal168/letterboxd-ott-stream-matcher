"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { MovieDetails, MovieItem, StreamingProvider } from "@/types";
import { getLanguageName, normalizeProvider } from "@/lib/utils";

interface MovieModalProps {
  movie: MovieItem | null;
  activeRegion: string;
  activeRegionLabel: string;
  currentIndex?: number;
  totalCount?: number;
  disableKeyboard?: boolean;
  isRoulettePick?: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  onReroll?: () => void;
  onClose: () => void;
}

function formatRuntime(minutes?: number | null): string | null {
  if (!minutes || minutes <= 0) return null;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

export default function MovieModal({
  movie,
  activeRegion,
  activeRegionLabel,
  currentIndex = -1,
  totalCount = 0,
  disableKeyboard = false,
  isRoulettePick = false,
  onPrev,
  onNext,
  onReroll,
  onClose,
}: MovieModalProps) {
  const [loadedState, setLoadedState] = useState<{
    key: string;
    data: MovieDetails | null;
    done: boolean;
  } | null>(null);
  const synopsisRef = useRef<HTMLParagraphElement | null>(null);
  const handlersRef = useRef({ onClose, onPrev, onNext });

  useEffect(() => {
    handlersRef.current = { onClose, onPrev, onNext };
  }, [onClose, onPrev, onNext]);

  const currentKey = movie ? `${movie.tmdbId}:${activeRegion}` : null;
  const canNavigate = totalCount > 1 && Boolean(onPrev && onNext);
  const displayPosition = currentIndex >= 0 ? String(currentIndex + 1) : "—";

  useEffect(() => {
    if (synopsisRef.current) {
      synopsisRef.current.scrollTop = 0;
    }
  }, [currentKey]);

  useEffect(() => {
    if (!movie || !currentKey) return;

    const controller = new AbortController();

    fetch(`/api/movie?tmdbId=${movie.tmdbId}&region=${encodeURIComponent(activeRegion)}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!controller.signal.aborted) {
          setLoadedState({
            key: currentKey,
            data: data?.movie ?? null,
            done: true,
          });
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        console.error("Failed to fetch movie details:", err);
        if (!controller.signal.aborted) {
          setLoadedState({
            key: currentKey,
            data: null,
            done: true,
          });
        }
      });

    return () => controller.abort();
  }, [movie, activeRegion, currentKey]);

  useEffect(() => {
    if (!movie || disableKeyboard) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handlersRef.current.onClose();
        return;
      }

      // Preserve browser shortcuts (e.g. Alt+ArrowLeft back) and form editing controls
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "ArrowLeft" && canNavigate) {
        e.preventDefault();
        handlersRef.current.onPrev?.();
      } else if (e.key === "ArrowRight" && canNavigate) {
        e.preventDefault();
        handlersRef.current.onNext?.();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [movie, disableKeyboard, canNavigate]);

  const details = loadedState && loadedState.key === currentKey ? loadedState.data : null;
  const isLoadingDetails = Boolean(
    currentKey && (!loadedState || loadedState.key !== currentKey || !loadedState.done)
  );
  const merged = details && movie ? { ...movie, ...details } : movie;

  const flatrateProviders: StreamingProvider[] = (merged?.providers?.flatrate || []).filter(
    (v, i, a) => a.findIndex((t) => normalizeProvider(t.name) === normalizeProvider(v.name)) === i
  );

  const letterboxdUrl = merged?.letterboxdSlug
    ? `https://letterboxd.com/film/${merged.letterboxdSlug}/`
    : merged
    ? `https://letterboxd.com/search/${encodeURIComponent(
        merged.year ? `${merged.title} ${merged.year}` : merged.title
      )}/`
    : "#";

  const imdbUrl = details?.imdbId
    ? `https://www.imdb.com/title/${details.imdbId}/`
    : merged
    ? `https://www.imdb.com/find/?q=${encodeURIComponent(
        merged.year ? `${merged.title} ${merged.year}` : merged.title
      )}`
    : "#";

  const trailerUrl = details?.trailerKey
    ? `https://www.youtube.com/watch?v=${details.trailerKey}`
    : merged
    ? `https://www.youtube.com/results?search_query=${encodeURIComponent(
        `${merged.title} ${merged.year || ""} official trailer`.trim()
      )}`
    : "#";

  const runtimeLabel = formatRuntime(details?.runtime);

  return (
    <AnimatePresence>
      {movie && merged && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="movie-modal-title"
            className="relative w-full max-w-2xl rounded-2xl overflow-hidden border bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-800 shadow-2xl text-slate-900 dark:text-gray-100 my-auto"
          >
            {details?.backdropUrl ? (
              <div className="relative h-44 sm:h-52 w-full overflow-hidden bg-gray-900">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={details.backdropUrl}
                  alt=""
                  className="w-full h-full object-cover opacity-70"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-white dark:from-gray-900 via-gray-900/40 to-transparent" />
              </div>
            ) : (
              <div className="h-10 bg-gradient-to-r from-blue-600/15 via-purple-600/15 to-transparent" />
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close movie details"
              className="absolute top-3 right-3 z-20 w-8 h-8 rounded-full flex items-center justify-center bg-slate-900/70 hover:bg-slate-900 text-white text-sm transition-colors"
            >
              ✕
            </button>

            <div
              className={`p-5 sm:p-6 relative z-10 ${
                details?.backdropUrl ? "-mt-12" : "pt-3"
              }`}
            >
              <div className="flex flex-col sm:flex-row gap-5">
                <div className="w-28 sm:w-36 aspect-[2/3] rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800 shadow-lg shrink-0 mx-auto sm:mx-0">
                  {merged.posterUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={merged.posterUrl}
                      alt={merged.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                      No Poster
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  {isRoulettePick && (
                    <div className="inline-flex items-center gap-2 mb-2 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-700/60">
                      <span>🎲 Tonight&apos;s Roulette Pick</span>
                      {onReroll && (
                        <button
                          type="button"
                          onClick={onReroll}
                          className="underline hover:no-underline font-bold ml-1"
                        >
                          Roll Again
                        </button>
                      )}
                    </div>
                  )}

                  <h2 id="movie-modal-title" className="text-xl sm:text-2xl font-bold leading-snug">
                    {merged.title}
                    {merged.year && (
                      <span className="text-slate-500 dark:text-gray-400 font-normal ml-2 text-lg">
                        ({merged.year})
                      </span>
                    )}
                  </h2>

                  {details?.tagline && (
                    <p className="text-xs italic text-slate-500 dark:text-gray-400 mt-1">
                      &ldquo;{details.tagline}&rdquo;
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 mt-2.5 text-xs text-slate-600 dark:text-gray-300">
                    {merged.rating ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-yellow-400 bg-amber-50 dark:bg-yellow-500/10 px-2 py-0.5 rounded-md border border-amber-200 dark:border-yellow-500/20">
                        ★ {merged.rating.toFixed(1)}
                      </span>
                    ) : null}
                    {runtimeLabel && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-gray-800 border border-slate-200 dark:border-gray-700">
                        {runtimeLabel}
                      </span>
                    )}
                    {merged.language && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-gray-800 border border-slate-200 dark:border-gray-700">
                        {getLanguageName(merged.language)}
                      </span>
                    )}
                    {merged.tmdbId < 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                        Series
                      </span>
                    )}
                  </div>

                  {merged.genres && merged.genres.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      {merged.genres.map((genre) => (
                        <span
                          key={genre}
                          className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-300 border border-slate-200 dark:border-gray-700"
                        >
                          {genre}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-4">
                    {isLoadingDetails && !merged.overview ? (
                      <div className="space-y-2 animate-pulse">
                        <div className="h-3 bg-slate-200 dark:bg-gray-800 rounded w-full" />
                        <div className="h-3 bg-slate-200 dark:bg-gray-800 rounded w-5/6" />
                      </div>
                    ) : merged.overview ? (
                      <p
                        ref={synopsisRef}
                        className="text-sm text-slate-600 dark:text-gray-300 leading-relaxed max-h-36 overflow-y-auto pr-1"
                      >
                        {merged.overview}
                      </p>
                    ) : (
                      <p className="text-sm italic text-slate-400 dark:text-gray-500">
                        No synopsis available.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-gray-200 dark:border-gray-800">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400 mb-2.5">
                  Streaming in {activeRegionLabel}
                </h3>

                {flatrateProviders.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {flatrateProviders.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700"
                      >
                        {p.logoUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={p.logoUrl}
                            alt={normalizeProvider(p.name)}
                            className="w-6 h-6 rounded object-cover bg-white"
                          />
                        )}
                        <span className="text-xs font-medium">{normalizeProvider(p.name)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm italic text-slate-500 dark:text-gray-400">
                    Not currently included with any subscription streaming service in{" "}
                    {activeRegionLabel}.
                  </p>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-gray-200 dark:border-gray-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href={letterboxdUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors shadow-sm"
                  >
                    View on Letterboxd ↗
                  </a>
                  <a
                    href={imdbUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 transition-colors shadow-sm"
                  >
                    IMDb ↗
                  </a>
                  <a
                    href={trailerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-gray-800 hover:bg-slate-200 dark:hover:bg-gray-700 text-slate-800 dark:text-gray-200 border border-gray-300 dark:border-gray-700 transition-colors"
                  >
                    ▶ Watch Trailer
                  </a>
                </div>

                {canNavigate && (
                  <div className="flex items-center gap-1.5 ml-auto">
                    <button
                      type="button"
                      onClick={onPrev}
                      aria-label="Previous movie (Left arrow)"
                      title="Previous movie (←)"
                      className="w-8 h-8 rounded-lg flex items-center justify-center border border-gray-300 dark:border-gray-700 bg-slate-100 dark:bg-gray-800 hover:bg-slate-200 dark:hover:bg-gray-700 text-slate-700 dark:text-gray-200 transition-colors cursor-pointer"
                    >
                      <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                        <path
                          fillRule="evenodd"
                          d="M12.79 5.23a.75.75 0 01-.02 1.06L8.832 10l3.938 3.71a.75.75 0 11-1.04 1.08l-4.5-4.25a.75.75 0 010-1.08l4.5-4.25a.75.75 0 011.06.02z"
                          clipRule="evenodd"
                        />
                      </svg>
                    </button>
                    <span
                      className="text-xs font-medium tabular-nums text-slate-500 dark:text-gray-400 px-1.5 select-none"
                      aria-live="polite"
                    >
                      {displayPosition} / {totalCount}
                    </span>
                    <button
                      type="button"
                      onClick={onNext}
                      aria-label="Next movie (Right arrow)"
                      title="Next movie (→)"
                      className="w-8 h-8 rounded-lg flex items-center justify-center border border-gray-300 dark:border-gray-700 bg-slate-100 dark:bg-gray-800 hover:bg-slate-200 dark:hover:bg-gray-700 text-slate-700 dark:text-gray-200 transition-colors cursor-pointer"
                    >
                      <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                        <path
                          fillRule="evenodd"
                          d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z"
                          clipRule="evenodd"
                        />
                      </svg>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
