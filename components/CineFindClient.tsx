"use client";

import { useState, useEffect, useRef, useCallback, useSyncExternalStore } from "react";
import { motion, AnimatePresence, MotionConfig } from "framer-motion";
import type { MovieItem } from "@/types";
import SpotlightCard from "@/components/SpotlightCard";
import MovieModal from "@/components/MovieModal";
import SubscriptionsModal from "@/components/SubscriptionsModal";
import CommandPalette, { type CommandItem } from "@/components/CommandPalette";
import {
  InstallGuideModal,
  useMobileInstall,
} from "@/components/MobileInstallPrompt";
import { normalizeProvider, getLanguageName } from "@/lib/utils";
import {
  REGIONS,
  SAMPLE_LISTS,
  detectRegionFromTimeZone,
  normalizeRegion,
} from "@/lib/constants";
import { runThemeTransition } from "@/lib/theme-transition";

export type AvailabilityFilter = "all" | "streamable" | "unavailable";

export interface InitialQueryState {
  region: string;
  hasExplicitRegion: boolean;
  hasServerGeo: boolean;
  providers: string[];
  availabilityFilter: AvailabilityFilter;
  useMySubscriptions: boolean;
  sortBy: string;
  selectedGenre: string;
  selectedLanguage: string;
  listUrl: string;
  searchQuery: string;
  partyUrl1: string;
  partyUrl2: string;
}

type ActiveSource =
  | { kind: "list"; url: string }
  | { kind: "search"; query: string }
  | { kind: "party"; url1: string; url2: string };

const STORAGE_EVENT = "cinefind-local-storage";

function subscribeLocalStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(STORAGE_EVENT, callback);
  };
}

function readLocalStorageItem(key: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeLocalStorageItem(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
    window.dispatchEvent(new Event(STORAGE_EVENT));
  } catch {
    // Ignore storage write errors
  }
}

function normalizeClientLetterboxdUrl(rawInput: string): string {
  const input = rawInput.trim();
  if (!input) return "";

  let targetUrl = input;

  if (!input.includes("/") && !input.includes("letterboxd.com")) {
    const handle = input.replace(/^@/, "");
    targetUrl = `https://letterboxd.com/${handle}/watchlist/`;
  } else if (
    input.includes("letterboxd.com") &&
    !input.includes("/list/") &&
    !input.includes("/watchlist") &&
    !input.includes("/films") &&
    !input.includes("/film/")
  ) {
    targetUrl = input.endsWith("/") ? `${input}watchlist/` : `${input}/watchlist/`;
  }

  if (!targetUrl.includes("letterboxd.com") && targetUrl.includes("/")) {
    targetUrl = targetUrl.startsWith("http")
      ? targetUrl
      : `https://letterboxd.com/${targetUrl.replace(/^\//, "")}`;
  }

  return targetUrl;
}

function compactLetterboxdParam(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";

  const normalized = normalizeClientLetterboxdUrl(trimmed);
  const stripped = normalized
    .replace(/^https?:\/\/(www\.)?letterboxd\.com\//i, "")
    .replace(/\/+$/, "");

  const watchlistMatch = stripped.match(/^([^/]+)\/watchlist$/i);
  if (watchlistMatch && watchlistMatch[1]) {
    return watchlistMatch[1];
  }

  return stripped || trimmed;
}

function encodeQueryValue(value: string, keepSlashes = false): string {
  const encoded = encodeURIComponent(value);
  return keepSlashes ? encoded.replace(/%2F/gi, "/") : encoded;
}

function abortableSleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }

    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };

    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === "AbortError") ||
    (err instanceof Error && err.name === "AbortError")
  );
}

function pickRandomItem<T>(items: T[]): T | null {
  if (items.length === 0) return null;
  const randomIndex = Math.floor(Math.random() * items.length);
  return items[randomIndex] ?? null;
}

export default function CineFindClient({ initialState }: { initialState: InitialQueryState }) {
  const hasPartyInit = Boolean(initialState.partyUrl1 && initialState.partyUrl2);

  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [infoBanner, setInfoBanner] = useState("");

  const [inputMode, setInputMode] = useState<"single" | "party">(
    hasPartyInit ? "party" : "single"
  );
  const [searchQuery, setSearchQuery] = useState(initialState.searchQuery);
  const [listInput, setListInput] = useState(initialState.listUrl);
  const [partyInput1, setPartyInput1] = useState(initialState.partyUrl1);
  const [partyInput2, setPartyInput2] = useState(initialState.partyUrl2);
  const [loadingProgress, setLoadingProgress] = useState("");

  const [selectedProviders, setSelectedProviders] = useState<string[]>(initialState.providers);
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilter>(
    initialState.availabilityFilter
  );
  const [useMySubscriptions, setUseMySubscriptions] = useState(initialState.useMySubscriptions);
  const [isSubsModalOpen, setIsSubsModalOpen] = useState(false);

  const [sortBy, setSortBy] = useState(initialState.sortBy);
  const [selectedGenre, setSelectedGenre] = useState(initialState.selectedGenre);
  const [selectedLanguage, setSelectedLanguage] = useState(initialState.selectedLanguage);

  const [selectedRegion, setSelectedRegion] = useState(initialState.region);
  const [activeRegion, setActiveRegion] = useState(initialState.region);

  const [isFilterExpanded, setIsFilterExpanded] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [isRemoteLoading, setIsRemoteLoading] = useState(false);
  const [sourceVersion, setSourceVersion] = useState(0);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isRegionMenuOpen, setIsRegionMenuOpen] = useState(false);

  const [activeModalMovie, setActiveModalMovie] = useState<MovieItem | null>(null);
  const [isRoulettePick, setIsRoulettePick] = useState(false);

  const [viewCount, setViewCount] = useState<number | null>(null);

  const {
    isInstallVisible,
    browserHint,
    isGuideOpen: isInstallGuideOpen,
    closeGuide: closeInstallGuide,
    triggerInstall,
  } = useMobileInstall();

  const themeValue = useSyncExternalStore(
    subscribeLocalStorage,
    () => readLocalStorageItem("cinefind_theme", "dark"),
    () => "dark"
  );
  const isDarkMode = themeValue !== "light";

  const subsRaw = useSyncExternalStore(
    subscribeLocalStorage,
    () => readLocalStorageItem("cinefind_my_subs", "[]"),
    () => "[]"
  );

  let mySubscriptions: string[] = [];
  try {
    const parsed = JSON.parse(subsRaw);
    if (Array.isArray(parsed)) {
      mySubscriptions = parsed.filter((item): item is string => typeof item === "string");
    }
  } catch {
    mySubscriptions = [];
  }

  const hasIncremented = useRef(false);
  const syncChannel = useRef<BroadcastChannel | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const lastSourceRef = useRef<ActiveSource | null>(null);
  const hasRunInitialAutoLoad = useRef(false);
  const hasUserSelectedRegionRef = useRef(false);
  const listInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const regionMenuRef = useRef<HTMLDivElement | null>(null);

  const toggleDarkMode = () => {
    runThemeTransition(() => {
      writeLocalStorageItem("cinefind_theme", isDarkMode ? "light" : "dark");
    });
  };

  const toggleMySubscription = (provider: string) => {
    const next = mySubscriptions.includes(provider)
      ? mySubscriptions.filter((p) => p !== provider)
      : [...mySubscriptions, provider];
    writeLocalStorageItem("cinefind_my_subs", JSON.stringify(next));
  };

  const clearMySubscriptions = () => {
    setUseMySubscriptions(false);
    writeLocalStorageItem("cinefind_my_subs", JSON.stringify([]));
  };

  useEffect(() => {
    if (hasIncremented.current) return;
    hasIncremented.current = true;

    fetch("/api/views", { method: "POST" })
      .then((res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((data) => {
        if (data && typeof data.views === "number") {
          setViewCount(data.views);
        }
      })
      .catch((err) => console.error("Error updating view count:", err));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!isRegionMenuOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (regionMenuRef.current && !regionMenuRef.current.contains(e.target as Node)) {
        setIsRegionMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsRegionMenuOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isRegionMenuOpen]);

  useEffect(() => {
    if (typeof window === "undefined" || !("BroadcastChannel" in window)) return;

    syncChannel.current = new BroadcastChannel("cinefind_sync");

    syncChannel.current.onmessage = (event) => {
      if (event.data?.type === "START_LOADING") {
        setIsRemoteLoading(true);
        setIsLoading(true);
        setLoadingProgress("Fetching in another tab...");
      } else if (event.data?.type === "STOP_LOADING") {
        setIsRemoteLoading(false);
        setIsLoading(false);
        setLoadingProgress("");
      }
    };

    return () => {
      syncChannel.current?.close();
    };
  }, []);

  const broadcastStatus = (type: "START_LOADING" | "STOP_LOADING") => {
    try {
      syncChannel.current?.postMessage({ type });
    } catch (e) {
      console.error("BroadcastChannel post error:", e);
    }
  };

  const resetFilters = () => {
    setSortBy("default");
    setSelectedProviders([]);
    setAvailabilityFilter("all");
    setUseMySubscriptions(false);
    setSelectedGenre("all");
    setSelectedLanguage("all");
  };

  const scrapeAllPages = useCallback(
    async (
      urlToScrape: string,
      fetchRegion: string,
      signal: AbortSignal,
      progressPrefix: string,
      onPageChunk?: (accumulated: MovieItem[]) => void
    ): Promise<{ movies: MovieItem[]; aborted: boolean }> => {
      let currentPage = 1;
      let morePages = true;
      let accumulatedMovies: MovieItem[] = [];
      let currentCookie = "";

      while (morePages) {
        if (signal.aborted) {
          return { movies: accumulatedMovies, aborted: true };
        }

        setLoadingProgress(`${progressPrefix} Page ${currentPage}...`);

        try {
          const res = await fetch("/api/scrape", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              url: urlToScrape,
              page: currentPage,
              sessionCookie: currentCookie,
              region: fetchRegion,
            }),
            signal,
          });

          if (!res.ok) {
            if (res.status === 429) throw new Error("Rate limit reached. Please wait a moment.");
            const data = await res.json();
            throw new Error(data.error || "Failed to fetch from server");
          }

          const data = await res.json();

          if (data.cookie) {
            currentCookie = data.cookie;
          }

          if (data.movies.length === 0 && currentPage === 1) {
            throw new Error(
              "No films found on this list. Make sure the profile/list is public."
            );
          }

          accumulatedMovies = [...accumulatedMovies, ...data.movies];
          onPageChunk?.(accumulatedMovies);

          morePages = Boolean(data.hasNextPage);
          currentPage++;

          if (morePages) {
            const delayMs = data.fromCache ? 120 : 3500;
            await abortableSleep(delayMs, signal);
          }
        } catch (err: unknown) {
          if (isAbortError(err)) {
            return { movies: accumulatedMovies, aborted: true };
          }
          throw err;
        }
      }

      return { movies: accumulatedMovies, aborted: false };
    },
    []
  );

  const runSearch = useCallback(
    async (queryToSearch: string, fetchRegion: string, preserveFilters = false) => {
      const trimmed = queryToSearch.trim();
      if (!trimmed) return;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      lastSourceRef.current = { kind: "search", query: trimmed };
      setSourceVersion((v) => v + 1);
      setIsRemoteLoading(false);
      setIsLoading(true);
      setError("");
      setInfoBanner("");
      setMovies([]);
      setLoadingProgress(`Searching TMDB for "${trimmed}"...`);

      if (!preserveFilters) {
        resetFilters();
      }

      broadcastStatus("START_LOADING");

      try {
        const res = await fetch(
          `/api/search?query=${encodeURIComponent(trimmed)}&region=${encodeURIComponent(fetchRegion)}`,
          { signal: controller.signal }
        );
        if (abortControllerRef.current !== controller) return;

        if (!res.ok) {
          if (res.status === 429) throw new Error("Rate limit reached. Try again in a minute.");
          const data = await res.json();
          throw new Error(data.error || "Search failed");
        }
        const data = await res.json();
        if (abortControllerRef.current !== controller) return;

        if (!data.movies || data.movies.length === 0) {
          setError("No matching movies or series found.");
        } else {
          setActiveRegion(fetchRegion);
          setMovies(data.movies);
          if (data.movies.length > 1) {
            setInfoBanner(
              `Showing top ${data.movies.length} matches for "${trimmed}". Click any card for details.`
            );
          }
        }
      } catch (err: unknown) {
        if (abortControllerRef.current !== controller) return;
        if (!isAbortError(err)) {
          setError(err instanceof Error ? err.message : "Search failed");
        }
      } finally {
        if (abortControllerRef.current === controller) {
          setIsLoading(false);
          setLoadingProgress("");
          broadcastStatus("STOP_LOADING");
        }
      }
    },
    []
  );

  const runListFetch = useCallback(
    async (rawUrlToScrape: string, fetchRegion: string, preserveFilters = false) => {
      const urlToScrape = normalizeClientLetterboxdUrl(rawUrlToScrape);
      if (!urlToScrape) return;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      lastSourceRef.current = { kind: "list", url: urlToScrape };
      setSourceVersion((v) => v + 1);
      setIsRemoteLoading(false);
      setIsLoading(true);
      setError("");
      setInfoBanner("");
      setMovies([]);

      if (!preserveFilters) {
        resetFilters();
      }

      setLoadingProgress("Starting import...");
      broadcastStatus("START_LOADING");

      let fetchedAny = false;

      try {
        const result = await scrapeAllPages(
          urlToScrape,
          fetchRegion,
          controller.signal,
          "Importing",
          (accumulated) => {
            if (abortControllerRef.current !== controller) return;
            if (!fetchedAny) {
              fetchedAny = true;
              setActiveRegion(fetchRegion);
            }
            setMovies([...accumulated]);
          }
        );

        if (abortControllerRef.current !== controller) return;

        if (result.aborted) {
          setInfoBanner(
            result.movies.length > 0
              ? `Import stopped early — showing ${result.movies.length} loaded films.`
              : "Import stopped."
          );
        }
      } catch (err: unknown) {
        if (abortControllerRef.current !== controller) return;
        if (isAbortError(err)) {
          setInfoBanner((prev) => prev || "Import stopped.");
        } else {
          setError(err instanceof Error ? err.message : "Failed to fetch from server");
        }
      } finally {
        if (abortControllerRef.current === controller) {
          setIsLoading(false);
          setLoadingProgress("");
          broadcastStatus("STOP_LOADING");
        }
      }
    },
    [scrapeAllPages]
  );

  const runWatchParty = useCallback(
    async (rawUrl1: string, rawUrl2: string, fetchRegion: string, preserveFilters = false) => {
      const url1 = normalizeClientLetterboxdUrl(rawUrl1);
      const url2 = normalizeClientLetterboxdUrl(rawUrl2);
      if (!url1 || !url2) return;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      lastSourceRef.current = { kind: "party", url1, url2 };
      setSourceVersion((v) => v + 1);
      setIsRemoteLoading(false);
      setPartyInput1(url1);
      setPartyInput2(url2);
      setIsLoading(true);
      setError("");
      setInfoBanner("");
      setMovies([]);

      if (!preserveFilters) {
        resetFilters();
      }

      setLoadingProgress("Watch Party: Starting List 1...");
      broadcastStatus("START_LOADING");

      try {
        const res1 = await scrapeAllPages(
          url1,
          fetchRegion,
          controller.signal,
          "Watch Party (List 1)"
        );

        if (abortControllerRef.current !== controller) return;

        if (res1.aborted) {
          setInfoBanner("Watch Party comparison stopped.");
          return;
        }

        const res2 = await scrapeAllPages(
          url2,
          fetchRegion,
          controller.signal,
          "Watch Party (List 2)"
        );

        if (abortControllerRef.current !== controller) return;

        if (res2.aborted && res2.movies.length === 0) {
          setInfoBanner("Watch Party comparison stopped.");
          return;
        }

        const list2Ids = new Set(res2.movies.map((m) => m.tmdbId));
        const list2Keys = new Set(
          res2.movies.map((m) => `${m.title.toLowerCase()}::${m.year ?? ""}`)
        );

        const seenOverlapIds = new Set<number>();
        const overlap = res1.movies.filter((m) => {
          const matches =
            list2Ids.has(m.tmdbId) ||
            list2Keys.has(`${m.title.toLowerCase()}::${m.year ?? ""}`);
          if (!matches || seenOverlapIds.has(m.tmdbId)) return false;
          seenOverlapIds.add(m.tmdbId);
          return true;
        });

        setActiveRegion(fetchRegion);
        setMovies(overlap);

        if (overlap.length === 0) {
          setInfoBanner(
            `Checked ${res1.movies.length} films from List 1 and ${res2.movies.length} films from List 2 — no shared films found${
              res2.aborted ? " (stopped early)" : ""
            }.`
          );
        } else {
          setInfoBanner(
            `Watch Party Overlap: ${overlap.length} shared film${overlap.length === 1 ? "" : "s"} found (from ${res1.movies.length} & ${res2.movies.length} films)${
              res2.aborted ? " — stopped early" : ""
            }.`
          );
        }
      } catch (err: unknown) {
        if (abortControllerRef.current !== controller) return;
        if (isAbortError(err)) {
          setInfoBanner("Watch Party comparison stopped.");
        } else {
          setError(err instanceof Error ? err.message : "Watch Party import failed");
        }
      } finally {
        if (abortControllerRef.current === controller) {
          setIsLoading(false);
          setLoadingProgress("");
          broadcastStatus("STOP_LOADING");
        }
      }
    },
    [scrapeAllPages]
  );

  // Resolve fallback timezone region (when CDN geo headers are absent) and trigger initial fetch if opened with shareable query params
  useEffect(() => {
    if (hasRunInitialAutoLoad.current) return;
    hasRunInitialAutoLoad.current = true;

    const timer = setTimeout(() => {
      const detectedTzRegion =
        !initialState.hasExplicitRegion &&
        !initialState.hasServerGeo &&
        !hasUserSelectedRegionRef.current
          ? detectRegionFromTimeZone()
          : null;

      const resolvedRegion = detectedTzRegion ?? initialState.region;

      if (detectedTzRegion && !hasUserSelectedRegionRef.current) {
        setSelectedRegion(detectedTzRegion);
        setActiveRegion(detectedTzRegion);
      }

      if (initialState.partyUrl1 && initialState.partyUrl2) {
        void runWatchParty(
          initialState.partyUrl1,
          initialState.partyUrl2,
          resolvedRegion,
          true
        );
      } else if (initialState.listUrl) {
        void runListFetch(initialState.listUrl, resolvedRegion, true);
      } else if (initialState.searchQuery) {
        void runSearch(initialState.searchQuery, resolvedRegion, true);
      }
    }, 0);

    return () => clearTimeout(timer);
  }, [initialState, runListFetch, runSearch, runWatchParty]);

  // Sync active source, region, and filters into URL query string
  useEffect(() => {
    if (typeof window === "undefined") return;
    const source = lastSourceRef.current;
    if (!source) return;

    const queryParts: string[] = [];
    if (source.kind === "list") {
      queryParts.push(`url=${encodeQueryValue(compactLetterboxdParam(source.url), true)}`);
    } else if (source.kind === "search") {
      queryParts.push(`q=${encodeQueryValue(source.query)}`);
    } else if (source.kind === "party") {
      queryParts.push(`p1=${encodeQueryValue(compactLetterboxdParam(source.url1), true)}`);
      queryParts.push(`p2=${encodeQueryValue(compactLetterboxdParam(source.url2), true)}`);
    }

    queryParts.push(`region=${encodeQueryValue(activeRegion)}`);

    if (selectedProviders.length > 0) {
      queryParts.push(`providers=${encodeQueryValue(selectedProviders.join(","))}`);
    }
    if (availabilityFilter === "streamable") queryParts.push("streamable=1");
    if (availabilityFilter === "unavailable") queryParts.push("unavailable=1");
    if (useMySubscriptions) queryParts.push("mysubs=1");
    if (sortBy !== "default") queryParts.push(`sort=${encodeQueryValue(sortBy)}`);
    if (selectedGenre !== "all") queryParts.push(`genre=${encodeQueryValue(selectedGenre)}`);
    if (selectedLanguage !== "all") queryParts.push(`lang=${encodeQueryValue(selectedLanguage)}`);

    const nextUrl = `${window.location.pathname}?${queryParts.join("&")}`;
    window.history.replaceState(null, "", nextUrl);
  }, [
    activeRegion,
    selectedProviders,
    availabilityFilter,
    useMySubscriptions,
    sortBy,
    selectedGenre,
    selectedLanguage,
    movies.length,
    sourceVersion,
  ]);

  const handleCancelLoading = () => {
    abortControllerRef.current?.abort();
  };

  const handleResetHome = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    lastSourceRef.current = null;
    setSourceVersion((v) => v + 1);
    setIsRemoteLoading(false);
    setIsLoading(false);
    setLoadingProgress("");
    setError("");
    setInfoBanner("");
    setMovies([]);
    setListInput("");
    setSearchQuery("");
    setPartyInput1("");
    setPartyInput2("");
    setInputMode("single");
    setActiveModalMovie(null);
    setIsRoulettePick(false);
    setIsSubsModalOpen(false);
    setIsPaletteOpen(false);
    setIsFilterExpanded(false);
    resetFilters();
    broadcastStatus("STOP_LOADING");

    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", window.location.pathname);
    }
  };

  const handleRegionChange = (newRegion: string) => {
    const normalized = normalizeRegion(newRegion);
    hasUserSelectedRegionRef.current = true;
    setSelectedRegion(normalized);

    const source = lastSourceRef.current;
    if (!source) return;

    if (source.kind === "list") {
      void runListFetch(source.url, normalized, true);
    } else if (source.kind === "search") {
      void runSearch(source.query, normalized, true);
    } else if (source.kind === "party") {
      void runWatchParty(source.url1, source.url2, normalized, true);
    }
  };

  const handleSearchSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    void runSearch(searchQuery, selectedRegion);
  };

  const handleListSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    const targetUrl = normalizeClientLetterboxdUrl(listInput);
    if (!targetUrl) return;
    setListInput(targetUrl);
    void runListFetch(targetUrl, selectedRegion);
  };

  const handlePartySubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!partyInput1.trim() || !partyInput2.trim()) return;
    void runWatchParty(partyInput1, partyInput2, selectedRegion);
  };

  const handleSampleClick = (url: string) => {
    setInputMode("single");
    setListInput(url);
    void runListFetch(url, selectedRegion);
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2000);
    } catch {
      setCopiedShareLink(false);
    }
  };

  const providerCounts = movies.reduce((acc, movie) => {
    const platforms = movie.providers?.flatrate || [];
    const seen = new Set<string>();
    platforms.forEach((p) => {
      const canonical = normalizeProvider(p.name);
      if (!seen.has(canonical)) {
        seen.add(canonical);
        acc[canonical] = (acc[canonical] || 0) + 1;
      }
    });
    return acc;
  }, {} as Record<string, number>);

  const availableProviders = Object.keys(providerCounts).sort(
    (a, b) => providerCounts[b] - providerCounts[a]
  );

  const availableGenres = Array.from(new Set(movies.flatMap((m) => m.genres || []))).sort();
  const availableLanguages = Array.from(new Set(movies.map((m) => m.language).filter(Boolean))).sort(
    (a, b) => getLanguageName(String(a)).localeCompare(getLanguageName(String(b)))
  );

  const toggleProvider = (providerName: string) => {
    setSelectedProviders((prev) =>
      prev.includes(providerName)
        ? prev.filter((p) => p !== providerName)
        : [...prev, providerName]
    );
  };

  const handleToggleMySubsFilter = () => {
    if (mySubscriptions.length === 0) {
      setIsSubsModalOpen(true);
      return;
    }
    setUseMySubscriptions((prev) => !prev);
  };

  const filteredMovies = movies
    .filter((m) => {
      const movieProviders = m.providers?.flatrate?.map((p) => normalizeProvider(p.name)) || [];

      if (availabilityFilter === "streamable" && movieProviders.length === 0) {
        return false;
      }

      if (availabilityFilter === "unavailable" && movieProviders.length > 0) {
        return false;
      }

      if (useMySubscriptions && mySubscriptions.length > 0) {
        if (!mySubscriptions.some((sub) => movieProviders.includes(sub))) return false;
      }

      if (selectedProviders.length > 0) {
        if (!selectedProviders.some((sp) => movieProviders.includes(sp))) return false;
      }

      if (selectedGenre !== "all") {
        if (!m.genres || !m.genres.includes(selectedGenre)) return false;
      }

      if (selectedLanguage !== "all") {
        if (m.language !== selectedLanguage) return false;
      }

      return true;
    })
    .sort((a, b) => {
      if (sortBy === "rating") return (b.rating || 0) - (a.rating || 0);
      if (sortBy === "popularity") return (b.popularity || 0) - (a.popularity || 0);
      if (sortBy === "newest") return (b.year || 0) - (a.year || 0);
      if (sortBy === "oldest") return (a.year || 9999) - (b.year || 9999);
      if (sortBy === "az") return a.title.localeCompare(b.title);
      return 0;
    });

  const pickRandomMovie = () => {
    if (filteredMovies.length === 0) return;
    const streamablePool = filteredMovies.filter((m) => (m.providers?.flatrate?.length || 0) > 0);
    const pool = streamablePool.length > 0 ? streamablePool : filteredMovies;
    const picked = pickRandomItem(pool);
    if (!picked) return;
    setActiveModalMovie(picked);
    setIsRoulettePick(true);
  };

  const activeModalIndex = activeModalMovie
    ? (() => {
        const exactIdx = filteredMovies.indexOf(activeModalMovie);
        if (exactIdx !== -1) return exactIdx;
        return filteredMovies.findIndex((m) => m.tmdbId === activeModalMovie.tmdbId);
      })()
    : -1;

  const handleNavigateModal = (direction: "prev" | "next") => {
    if (filteredMovies.length <= 1) return;

    let nextIdx: number;
    if (activeModalIndex === -1) {
      nextIdx = direction === "next" ? 0 : filteredMovies.length - 1;
    } else if (direction === "next") {
      nextIdx = (activeModalIndex + 1) % filteredMovies.length;
    } else {
      nextIdx = (activeModalIndex - 1 + filteredMovies.length) % filteredMovies.length;
    }

    setIsRoulettePick(false);
    setActiveModalMovie(filteredMovies[nextIdx]);
  };

  const handlePrevModal = () => handleNavigateModal("prev");
  const handleNextModal = () => handleNavigateModal("next");

  const activeRegionLabel = REGIONS.find((r) => r.code === activeRegion)?.label || activeRegion;
  const hasAnyActiveFilter =
    selectedProviders.length > 0 ||
    availabilityFilter !== "all" ||
    useMySubscriptions ||
    selectedGenre !== "all" ||
    selectedLanguage !== "all";

  const commandItems: CommandItem[] = [
    {
      id: "focus-list",
      label: "Focus Letterboxd List / Username Input",
      group: "Actions",
      keywords: "url watchlist paste import",
      onSelect: () => {
        setInputMode("single");
        setTimeout(() => listInputRef.current?.focus(), 20);
      },
    },
    {
      id: "focus-search",
      label: "Focus Movie / Series Search Input",
      group: "Actions",
      keywords: "find title query",
      onSelect: () => {
        setInputMode("single");
        setTimeout(() => searchInputRef.current?.focus(), 20);
      },
    },
    {
      id: "toggle-mode",
      label:
        inputMode === "single"
          ? "Switch to Watch Party (2 Lists) Mode"
          : "Switch to Single List Mode",
      group: "Actions",
      keywords: "overlap compare party",
      onSelect: () => setInputMode((prev) => (prev === "single" ? "party" : "single")),
    },
    ...(filteredMovies.length > 0 || listInput || searchQuery
      ? [
          {
            id: "reset-home",
            label: "🏠 Reset to Home",
            group: "Actions" as const,
            keywords: "clear reset home landing",
            onSelect: handleResetHome,
          },
        ]
      : []),
    ...(filteredMovies.length > 0
      ? [
          {
            id: "roulette",
            label: "🎲 Pick for Me (Random Roulette)",
            group: "Actions" as const,
            keywords: "random movie tonight",
            onSelect: pickRandomMovie,
          },
          {
            id: "toggle-streamable",
            label:
              availabilityFilter === "streamable"
                ? "Show All Availability"
                : "Show Streamable Only",
            group: "Actions" as const,
            keywords: "filter available flatrate",
            onSelect: () =>
              setAvailabilityFilter((prev) => (prev === "streamable" ? "all" : "streamable")),
          },
          {
            id: "toggle-unavailable",
            label:
              availabilityFilter === "unavailable"
                ? "Show All Availability"
                : "Show Not Streaming Anywhere",
            group: "Actions" as const,
            keywords: "filter unavailable missing not streaming",
            onSelect: () =>
              setAvailabilityFilter((prev) => (prev === "unavailable" ? "all" : "unavailable")),
          },
          {
            id: "copy-share",
            label: "🔗 Copy Shareable Link",
            group: "Actions" as const,
            keywords: "url share clipboard",
            onSelect: () => {
              void handleCopyShareLink();
            },
          },
        ]
      : []),
    {
      id: "edit-subs",
      label: `★ Edit My Subscriptions (${mySubscriptions.length})`,
      group: "Actions",
      keywords: "platforms ott netflix prime",
      onSelect: () => setIsSubsModalOpen(true),
    },
    {
      id: "toggle-theme",
      label: isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode",
      group: "Actions",
      keywords: "theme appearance sun moon",
      onSelect: toggleDarkMode,
    },
    ...SAMPLE_LISTS.map((sample) => ({
      id: `sample-${sample.url}`,
      label: `Load ${sample.label}`,
      group: "Curated Lists" as const,
      keywords: "top sample curated list",
      onSelect: () => handleSampleClick(sample.url),
    })),
    ...REGIONS.map((region) => ({
      id: `region-${region.code}`,
      label: `${region.emoji} ${region.label} (${region.code})`,
      group: "Switch Region" as const,
      keywords: `${region.label} ${region.code} country`,
      shortcut: selectedRegion === region.code ? "Active" : undefined,
      onSelect: () => handleRegionChange(region.code),
    })),
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className={isDarkMode ? "dark" : ""}>
      <div className="font-sans flex flex-col min-h-screen relative transition-colors duration-500 bg-slate-50 dark:bg-gray-950 text-slate-900 dark:text-gray-100">
        <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
          <div
            className="absolute top-[-10%] left-[-10%] w-[50vw] h-[50vw] min-w-[500px] min-h-[500px] blur-[100px] rounded-full animate-pulse transition-colors duration-700 bg-blue-300/40 dark:bg-blue-600/20"
            style={{ animationDuration: "8s" }}
          />
          <div
            className="absolute bottom-[-10%] right-[-10%] w-[50vw] h-[50vw] min-w-[500px] min-h-[500px] blur-[100px] rounded-full animate-pulse transition-colors duration-700 bg-purple-300/40 dark:bg-purple-600/20"
            style={{ animationDuration: "12s" }}
          />
        </div>

        <header className="relative z-20 backdrop-blur-md border-b px-4 sm:px-5 py-3.5 flex flex-col gap-3 shrink-0 transition-colors duration-300 bg-white/80 dark:bg-gray-900/80 border-gray-200 dark:border-gray-800">
          <div className="max-w-[1800px] mx-auto w-full flex flex-col min-[1140px]:flex-row items-center justify-between gap-3">
            <div className="flex justify-between items-center w-full min-[1140px]:w-auto gap-3">
              <button
                type="button"
                onClick={handleResetHome}
                aria-label="CineFind Home — reset view"
                title="Reset to home"
                className="flex items-center gap-3 min-w-0 group cursor-pointer text-left"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo.png"
                  alt="CineFind Logo"
                  className="w-10 h-10 rounded-xl object-cover shadow-md border border-slate-200 dark:border-gray-800 shrink-0 transition-transform duration-200 group-hover:scale-105"
                />
                <div className="min-w-0">
                  <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                    CineFind
                  </h1>
                  <p className="text-xs mt-0.5 text-slate-500 dark:text-gray-400">
                    Instant OTT availability for Letterboxd
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-2 lg:hidden shrink-0">
                <select
                  aria-label="Select streaming region"
                  value={selectedRegion}
                  onChange={(e) => handleRegionChange(e.target.value)}
                  className="sm:hidden border px-2 py-2 rounded-md text-xs transition-colors cursor-pointer outline-none bg-white dark:bg-gray-800/80 border-gray-300 dark:border-gray-700 text-slate-900 dark:text-white shadow-sm dark:shadow-none"
                >
                  {REGIONS.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.code} {r.emoji}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={toggleDarkMode}
                  aria-label="Toggle dark mode"
                  className="p-2.5 rounded-full transition-colors bg-slate-200 dark:bg-gray-800 text-slate-800 dark:text-yellow-400"
                >
                  {isDarkMode ? "☀️" : "🌙"}
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap min-[1140px]:flex-nowrap items-center gap-2 w-full min-[1140px]:w-auto justify-center min-[1140px]:justify-end">
              <div className="inline-flex rounded-lg p-0.5 border bg-slate-100 dark:bg-gray-800/80 border-gray-200 dark:border-gray-700 w-full sm:w-auto shrink-0">
                <button
                  type="button"
                  onClick={() => setInputMode("single")}
                  className={`flex-1 sm:flex-initial px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    inputMode === "single"
                      ? "bg-white dark:bg-gray-900 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  Single List
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode("party")}
                  className={`flex-1 sm:flex-initial px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    inputMode === "party"
                      ? "bg-white dark:bg-gray-900 text-slate-900 dark:text-white shadow-sm"
                      : "text-slate-600 dark:text-gray-400 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  Watch Party
                </button>
              </div>

              {inputMode === "single" ? (
                <>
                  <form onSubmit={handleListSubmit} className="flex w-full sm:w-auto">
                    <input
                      ref={listInputRef}
                      type="text"
                      placeholder="Letterboxd URL or username"
                      value={listInput}
                      onChange={(e) => setListInput(e.target.value)}
                      className="border px-3 py-2 rounded-l-md focus:outline-none focus:border-blue-500 w-full sm:w-48 xl:w-56 2xl:w-72 text-sm transition-colors bg-white dark:bg-gray-800/80 border-gray-300 dark:border-gray-700 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 shadow-sm dark:shadow-none"
                    />
                    <button
                      type="submit"
                      disabled={isLoading || !listInput.trim()}
                      className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-r-md font-medium transition-colors disabled:opacity-50 whitespace-nowrap text-sm shadow-sm"
                    >
                      {isLoading && loadingProgress ? "Loading..." : "Fetch List"}
                    </button>
                  </form>

                  <span className="hidden sm:inline text-xs text-slate-500 dark:text-gray-400 shrink-0">
                    or
                  </span>

                  <form onSubmit={handleSearchSubmit} className="flex w-full sm:w-auto">
                    <input
                      ref={searchInputRef}
                      type="text"
                      placeholder="Search title (+ year)"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="border px-3 py-2 rounded-l-md focus:outline-none focus:border-blue-500 w-full sm:w-40 xl:w-44 2xl:w-56 text-sm transition-colors bg-white dark:bg-gray-800/80 border-gray-300 dark:border-gray-700 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 shadow-sm dark:shadow-none"
                    />
                    <button
                      type="submit"
                      disabled={isLoading || !searchQuery.trim()}
                      aria-label="Search movies"
                      className="border border-l-0 px-3 py-2 rounded-r-md transition-colors disabled:opacity-50 bg-slate-100 dark:bg-gray-700 hover:bg-slate-200 dark:hover:bg-gray-600 border-gray-300 dark:border-gray-700 text-slate-800 dark:text-white"
                    >
                      🔍
                    </button>
                  </form>
                </>
              ) : (
                <form
                  onSubmit={handlePartySubmit}
                  className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto"
                >
                  <input
                    type="text"
                    placeholder="User 1 / List URL"
                    value={partyInput1}
                    onChange={(e) => setPartyInput1(e.target.value)}
                    className="border px-3 py-2 rounded-md focus:outline-none focus:border-blue-500 w-full sm:w-44 xl:w-52 text-sm transition-colors bg-white dark:bg-gray-800/80 border-gray-300 dark:border-gray-700 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 shadow-sm dark:shadow-none"
                  />
                  <input
                    type="text"
                    placeholder="User 2 / List URL"
                    value={partyInput2}
                    onChange={(e) => setPartyInput2(e.target.value)}
                    className="border px-3 py-2 rounded-md focus:outline-none focus:border-blue-500 w-full sm:w-44 xl:w-52 text-sm transition-colors bg-white dark:bg-gray-800/80 border-gray-300 dark:border-gray-700 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-gray-500 shadow-sm dark:shadow-none"
                  />
                  <button
                    type="submit"
                    disabled={isLoading || !partyInput1.trim() || !partyInput2.trim()}
                    className="bg-purple-600 hover:bg-purple-700 text-white px-3.5 py-2 rounded-md font-medium transition-colors disabled:opacity-50 whitespace-nowrap text-sm shadow-sm"
                  >
                    Find Overlap
                  </button>
                </form>
              )}

              <div ref={regionMenuRef} className="relative hidden sm:inline-block shrink-0">
                <button
                  type="button"
                  aria-label="Select streaming region"
                  aria-haspopup="listbox"
                  aria-expanded={isRegionMenuOpen}
                  onClick={() => setIsRegionMenuOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 border px-2.5 h-[38px] rounded-md text-sm whitespace-nowrap transition-colors cursor-pointer outline-none bg-white dark:bg-gray-800/80 border-gray-300 dark:border-gray-700 hover:border-gray-400 dark:hover:border-gray-600 text-slate-900 dark:text-white shadow-sm dark:shadow-none"
                >
                  <span>
                    {REGIONS.find((r) => r.code === selectedRegion)?.label || selectedRegion}{" "}
                    {REGIONS.find((r) => r.code === selectedRegion)?.emoji}
                  </span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    className={`w-4 h-4 text-slate-500 dark:text-gray-400 transition-transform duration-150 ${
                      isRegionMenuOpen ? "rotate-180" : ""
                    }`}
                  >
                    <path
                      fillRule="evenodd"
                      d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                      clipRule="evenodd"
                    />
                  </svg>
                </button>

                {isRegionMenuOpen && (
                  <div
                    role="listbox"
                    aria-label="Streaming regions"
                    className="absolute right-0 mt-1.5 w-44 rounded-lg border py-1 z-50 shadow-xl bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700"
                  >
                    {REGIONS.map((r) => {
                      const active = r.code === selectedRegion;
                      return (
                        <button
                          key={r.code}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => {
                            setIsRegionMenuOpen(false);
                            handleRegionChange(r.code);
                          }}
                          className={`w-full flex items-center justify-between px-3 py-1.5 text-sm text-left transition-colors ${
                            active
                              ? "bg-blue-600 text-white font-medium"
                              : "text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-gray-800"
                          }`}
                        >
                          <span>{r.label}</span>
                          <span>{r.emoji}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={toggleDarkMode}
                aria-label="Toggle dark mode"
                className="hidden lg:flex p-2.5 rounded-full transition-colors bg-slate-200 dark:bg-gray-800 hover:bg-slate-300 dark:hover:bg-gray-700 text-slate-800 dark:text-yellow-400 shrink-0"
              >
                {isDarkMode ? "☀️" : "🌙"}
              </button>
            </div>
          </div>
        </header>

        <main className="relative z-10 flex-grow max-w-[1800px] mx-auto w-full px-4 sm:px-6 flex flex-col">
          {error && (
            <div className="p-4 rounded-md mt-6 shadow-md border bg-red-100 dark:bg-red-900/30 border-red-300 dark:border-red-800 text-red-800 dark:text-red-300 transition-colors text-sm">
              {error}
            </div>
          )}

          {infoBanner && !error && !loadingProgress && (
            <div className="px-4 py-2.5 rounded-md mt-4 border bg-slate-100 dark:bg-gray-900/70 border-slate-200 dark:border-gray-800 text-slate-700 dark:text-gray-300 text-xs sm:text-sm flex items-center justify-between gap-2">
              <span>{infoBanner}</span>
              <button
                type="button"
                onClick={() => setInfoBanner("")}
                className="text-xs opacity-60 hover:opacity-100"
                aria-label="Dismiss message"
              >
                ✕
              </button>
            </div>
          )}

          {loadingProgress && !error && (
            <div className="p-3.5 sm:p-4 rounded-md mt-6 flex items-center justify-between gap-4 shadow-md border bg-blue-100 dark:bg-blue-900/30 border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-300 transition-colors">
              <div className="flex items-center gap-3 min-w-0">
                <div className="animate-spin rounded-full h-4 w-4 border-2 border-blue-600 dark:border-blue-400 border-t-transparent dark:border-t-transparent shrink-0" />
                <span className="font-medium text-sm truncate">{loadingProgress}</span>
              </div>
              {!isRemoteLoading && (
                <button
                  type="button"
                  onClick={handleCancelLoading}
                  className="px-3 py-1 rounded-md text-xs font-semibold bg-red-600 hover:bg-red-700 text-white transition-colors shrink-0 shadow-sm"
                >
                  Stop
                </button>
              )}
            </div>
          )}

          {movies.length > 0 && (
            <div className="sm:sticky sm:top-0 z-50 backdrop-blur-2xl border-b py-3 mb-6 mt-2 transition-all duration-300 bg-white/90 dark:bg-gray-950/80 border-gray-200 dark:border-gray-800/80 shadow-sm shadow-slate-200/50 dark:shadow-gray-950/50">
              <div className="mb-3 px-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xs font-semibold text-blue-600 dark:text-blue-500 uppercase tracking-wider">
                      Available On ({activeRegionLabel})
                    </h3>
                    {availableProviders.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setIsFilterExpanded(!isFilterExpanded)}
                        className="text-xs font-medium px-2 py-0.5 rounded transition-colors text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-gray-800/50"
                      >
                        {isFilterExpanded
                          ? "▲ Collapse"
                          : `▼ Show Platforms (${availableProviders.length})`}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setAvailabilityFilter((prev) =>
                          prev === "streamable" ? "all" : "streamable"
                        )
                      }
                      className={`text-xs font-medium px-2.5 py-0.5 rounded-full border transition-colors ${
                        availabilityFilter === "streamable"
                          ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                          : "bg-white dark:bg-gray-800/60 text-slate-700 dark:text-gray-300 border-gray-300 dark:border-gray-700 hover:border-emerald-500"
                      }`}
                    >
                      {availabilityFilter === "streamable" ? "✓ Streamable Only" : "Streamable Only"}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setAvailabilityFilter((prev) =>
                          prev === "unavailable" ? "all" : "unavailable"
                        )
                      }
                      className={`text-xs font-medium px-2.5 py-0.5 rounded-full border transition-colors ${
                        availabilityFilter === "unavailable"
                          ? "bg-rose-600 text-white border-rose-600 shadow-sm"
                          : "bg-white dark:bg-gray-800/60 text-slate-700 dark:text-gray-300 border-gray-300 dark:border-gray-700 hover:border-rose-500"
                      }`}
                    >
                      {availabilityFilter === "unavailable" ? "✓ Not Streaming" : "Not Streaming"}
                    </button>

                    <div className="inline-flex items-center">
                      <button
                        type="button"
                        onClick={handleToggleMySubsFilter}
                        className={`text-xs font-medium px-2.5 py-0.5 rounded-l-full border transition-colors ${
                          useMySubscriptions && mySubscriptions.length > 0
                            ? "bg-amber-500 text-white border-amber-500 shadow-sm"
                            : "bg-white dark:bg-gray-800/60 text-slate-700 dark:text-gray-300 border-gray-300 dark:border-gray-700 hover:border-amber-400"
                        }`}
                      >
                        ★ My Subscriptions
                        {mySubscriptions.length > 0 ? ` (${mySubscriptions.length})` : ""}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsSubsModalOpen(true)}
                        title="Edit my OTT subscriptions"
                        className="text-xs font-medium px-2 py-0.5 rounded-r-full border border-l-0 bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-300 border-gray-300 dark:border-gray-700 hover:bg-slate-200 dark:hover:bg-gray-700 transition-colors"
                      >
                        Edit
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={pickRandomMovie}
                      disabled={filteredMovies.length === 0}
                      className="text-xs font-medium px-2.5 py-1 rounded-full transition-colors bg-purple-100 dark:bg-purple-950/60 hover:bg-purple-200 dark:hover:bg-purple-900/80 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/60 disabled:opacity-40"
                    >
                      🎲 Pick for Me
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyShareLink}
                      className="text-xs font-medium px-2.5 py-1 rounded-full transition-colors bg-slate-100 dark:bg-gray-800 hover:bg-slate-200 dark:hover:bg-gray-700 text-slate-700 dark:text-gray-300 border border-gray-300 dark:border-gray-700"
                    >
                      {copiedShareLink ? "✓ Copied!" : "🔗 Share"}
                    </button>

                    {hasAnyActiveFilter && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="text-xs px-2.5 py-1 rounded-full transition-colors bg-red-100 dark:bg-red-950/60 hover:bg-red-200 dark:hover:bg-red-900/80 text-red-600 dark:text-red-300 border border-red-200 dark:border-red-800/60"
                      >
                        Reset filters ✕
                      </button>
                    )}
                  </div>
                </div>

                {!isFilterExpanded && selectedProviders.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    <span className="text-xs mr-1 text-slate-500 dark:text-gray-400">Active:</span>
                    {selectedProviders.map((provider) => (
                      <button
                        key={provider}
                        type="button"
                        onClick={() => toggleProvider(provider)}
                        className="text-xs font-medium px-2.5 py-1 rounded-full flex items-center gap-1 transition-colors bg-blue-600 text-white border-transparent shadow-md shadow-blue-500/20 dark:shadow-blue-900/20"
                      >
                        {provider}
                        <span className="opacity-75">✕</span>
                      </button>
                    ))}
                  </div>
                )}

                <AnimatePresence>
                  {isFilterExpanded && availableProviders.length > 0 && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="flex flex-wrap gap-1.5 mt-2.5 max-h-56 overflow-y-auto pr-1 overflow-x-hidden"
                    >
                      {availableProviders.map((provider) => (
                        <button
                          key={provider}
                          type="button"
                          onClick={() => toggleProvider(provider)}
                          className={`px-2.5 py-1 rounded-full text-xs font-medium transition-all ${
                            selectedProviders.includes(provider)
                              ? "bg-blue-600 text-white border-transparent shadow-md shadow-blue-500/20 dark:shadow-blue-900/20"
                              : "bg-white dark:bg-gray-800/60 text-slate-700 dark:text-gray-300 border border-gray-300 dark:border-gray-700 hover:bg-slate-50 dark:hover:bg-gray-700 hover:border-slate-400 dark:hover:border-gray-500 shadow-sm dark:shadow-none"
                          }`}
                        >
                          {provider}{" "}
                          <span className="opacity-60 ml-0.5 text-[11px]">
                            ({providerCounts[provider]})
                          </span>
                        </button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="flex flex-col xl:flex-row xl:justify-between items-start xl:items-center border px-3 py-2 rounded-lg gap-4 transition-colors bg-slate-100/80 dark:bg-gray-900/40 border-gray-200 dark:border-gray-800/50">
                <div className="text-xs text-slate-500 dark:text-gray-400">
                  Showing <strong className="text-slate-900 dark:text-white">{filteredMovies.length}</strong> of{" "}
                  <strong className="text-slate-900 dark:text-white">{movies.length}</strong> movies
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 w-full xl:w-auto">
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    {availableGenres.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-1 sm:flex-none min-w-0">
                        <label
                          htmlFor="genre"
                          className="text-xs text-slate-500 dark:text-gray-400 shrink-0"
                        >
                          Genre:
                        </label>
                        <select
                          id="genre"
                          value={selectedGenre}
                          onChange={(e) => setSelectedGenre(e.target.value)}
                          className="font-sans border text-xs rounded-md py-1.5 px-2 outline-none cursor-pointer transition-colors focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-800/80 border-gray-300 dark:border-gray-700 text-slate-900 dark:text-white shadow-sm dark:shadow-none w-full sm:w-auto truncate"
                        >
                          <option value="all">All</option>
                          {availableGenres.map((genre) => (
                            <option key={String(genre)} value={String(genre)}>
                              {String(genre)}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {availableLanguages.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-1 sm:flex-none min-w-0">
                        <label
                          htmlFor="language"
                          className="text-xs text-slate-500 dark:text-gray-400 shrink-0"
                        >
                          <span className="sm:hidden">Lang:</span>
                          <span className="hidden sm:inline">Language:</span>
                        </label>
                        <select
                          id="language"
                          value={selectedLanguage}
                          onChange={(e) => setSelectedLanguage(e.target.value)}
                          className="font-sans border text-xs rounded-md py-1.5 px-2 outline-none cursor-pointer transition-colors focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-800/80 border-gray-300 dark:border-gray-700 text-slate-900 dark:text-white shadow-sm dark:shadow-none w-full sm:w-auto truncate"
                        >
                          <option value="all">All</option>
                          {availableLanguages.map((lang) => (
                            <option key={String(lang)} value={String(lang)}>
                              {getLanguageName(String(lang))}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 w-full sm:w-auto xl:border-l xl:pl-4 border-gray-300 dark:border-gray-700">
                    <label
                      htmlFor="sort"
                      className="text-xs text-slate-500 dark:text-gray-400 shrink-0"
                    >
                      Sort:
                    </label>
                    <select
                      id="sort"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value)}
                      className="font-sans border text-xs rounded-md py-1.5 px-2 outline-none cursor-pointer transition-colors focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-800/80 border-gray-300 dark:border-gray-700 text-slate-900 dark:text-white shadow-sm dark:shadow-none w-full sm:w-auto truncate"
                    >
                      <option value="default">List Order</option>
                      <option value="rating">Highest Rated (TMDB)</option>
                      <option value="popularity">Most Popular</option>
                      <option value="newest">Release Year (Newest)</option>
                      <option value="oldest">Release Year (Oldest)</option>
                      <option value="az">Alphabetical (A-Z)</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {movies.length === 0 && !isLoading && !error && (
            <div className="text-center mt-20 sm:mt-28 flex flex-col items-center text-slate-500 dark:text-gray-400 transition-colors px-4">
              <span className="text-4xl mb-4 opacity-60 drop-shadow-lg">🍿</span>
              <p className="text-lg font-medium mb-2 text-slate-800 dark:text-gray-200">
                Ready to watch something?
              </p>
              <p className="text-sm max-w-md">
                Drop a Letterboxd list URL, compare two watchlists in Watch Party mode, or search a
                movie above to check where it&apos;s streaming.
              </p>

              <div className="mt-6 flex flex-col items-center gap-2">
                <span className="text-xs uppercase tracking-wider font-semibold text-slate-400 dark:text-gray-500">
                  Try a curated list
                </span>
                <div className="flex flex-wrap justify-center gap-2">
                  {SAMPLE_LISTS.map((sample) => (
                    <button
                      key={sample.url}
                      type="button"
                      onClick={() => handleSampleClick(sample.url)}
                      className="px-3 py-1.5 rounded-full text-xs font-medium border bg-white dark:bg-gray-900/80 border-gray-200 dark:border-gray-700 text-slate-700 dark:text-gray-300 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors shadow-sm"
                    >
                      {sample.label} →
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setIsSubsModalOpen(true)}
                    className="px-3 py-1.5 rounded-full text-xs font-medium border bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-700 dark:text-amber-300 hover:border-amber-500 transition-colors"
                  >
                    ★ Set My Subscriptions ({mySubscriptions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPaletteOpen(true)}
                    className="px-3 py-1.5 rounded-full text-xs font-medium border bg-slate-100 dark:bg-gray-800/80 border-gray-200 dark:border-gray-700 text-slate-600 dark:text-gray-300 hover:border-blue-500 transition-colors"
                  >
                    ⌘K Quick Actions
                  </button>
                  {isInstallVisible && (
                    <button
                      type="button"
                      onClick={() => void triggerInstall()}
                      className="px-3 py-1.5 rounded-full text-xs font-medium border bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/70 text-blue-700 dark:text-blue-300 hover:border-blue-500 transition-colors"
                    >
                      📲 Add to Home Screen
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {movies.length > 0 && filteredMovies.length === 0 && (
            <div className="text-center py-16 text-slate-500 dark:text-gray-400">
              <p className="text-sm mb-3">No movies match your active filters.</p>
              <button
                type="button"
                onClick={resetFilters}
                className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors"
              >
                Reset all filters
              </button>
            </div>
          )}

          {filteredMovies.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-6 pb-12">
              <AnimatePresence>
                {filteredMovies.map((movie, idx) => (
                  <SpotlightCard
                    key={`${movie.tmdbId}-${idx}`}
                    movie={movie}
                    isDarkMode={isDarkMode}
                    activeRegionLabel={activeRegionLabel}
                    onSelect={(selected) => {
                      setIsRoulettePick(false);
                      setActiveModalMovie(selected);
                    }}
                  />
                ))}
              </AnimatePresence>
            </div>
          )}
        </main>

        <footer className="relative z-20 border-t p-6 backdrop-blur-md mt-auto shrink-0 transition-colors duration-300 bg-white/80 dark:bg-gray-950/80 border-gray-200 dark:border-gray-800">
          <div className="max-w-[1800px] mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-slate-500 dark:text-gray-500">
            <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
              <p>© 2026 CineFind.</p>
              {viewCount !== null && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-400 border border-slate-200 dark:border-gray-700/60 transition-colors">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.6)]" />
                  {viewCount.toLocaleString("en-IN")} views
                </span>
              )}
              {isInstallVisible && (
                <button
                  type="button"
                  onClick={() => void triggerInstall()}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/70 hover:border-blue-500 transition-colors"
                >
                  📲 Add to Home Screen
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsPaletteOpen(true)}
                title="Open Command Palette (Ctrl+K / ⌘K)"
                className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-400 border border-slate-200 dark:border-gray-700/60 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
              >
                ⌘K
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span>Streaming data provided by</span>
              <a href="https://www.justwatch.com" target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg"
                  alt="TMDB Logo"
                  className="h-3 inline-block ml-1 opacity-70 hover:opacity-100 transition-opacity"
                />
              </a>
            </div>
          </div>
        </footer>

        <MovieModal
          movie={activeModalMovie}
          activeRegion={activeRegion}
          activeRegionLabel={activeRegionLabel}
          currentIndex={activeModalIndex}
          totalCount={filteredMovies.length}
          disableKeyboard={isPaletteOpen || isSubsModalOpen || isInstallGuideOpen}
          isRoulettePick={isRoulettePick}
          onPrev={handlePrevModal}
          onNext={handleNextModal}
          onReroll={filteredMovies.length > 1 ? pickRandomMovie : undefined}
          onClose={() => {
            setActiveModalMovie(null);
            setIsRoulettePick(false);
          }}
        />

        <SubscriptionsModal
          isOpen={isSubsModalOpen}
          mySubscriptions={mySubscriptions}
          discoveredProviders={availableProviders}
          onToggleSubscription={toggleMySubscription}
          onClearAll={clearMySubscriptions}
          onClose={() => setIsSubsModalOpen(false)}
        />

        <CommandPalette
          isOpen={isPaletteOpen}
          items={commandItems}
          onClose={() => setIsPaletteOpen(false)}
        />

        <InstallGuideModal
          isOpen={isInstallGuideOpen}
          browserHint={browserHint}
          onClose={closeInstallGuide}
        />
      </div>
    </div>
    </MotionConfig>
  );
}
