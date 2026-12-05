import { REGIONS, VALID_REGION_CODES } from "@/lib/constants";

export interface ShareMetadataParams {
  url?: string;
  q?: string;
  p1?: string;
  p2?: string;
  region?: string;
  streamable?: string;
  unavailable?: string;
  genre?: string;
  lang?: string;
}

export interface ResolvedShareMetadata {
  mode: "home" | "list" | "party" | "search";
  badge: string;
  heading: string;
  subtitle: string;
  title: string;
  description: string;
  regionLabel: string | null;
  regionCode: string | null;
  filterLabel: string | null;
  canonicalPath: string;
  ogImagePath: string;
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function humanizeSlug(slug: string): string {
  return slug
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim();
}

export function formatLetterboxdTarget(raw: string): {
  kindLabel: string;
  displayLabel: string;
} {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/(www\.)?letterboxd\.com\//i, "")
    .replace(/^\/+|\/+$/g, "")
    .replace(/^@/, "");

  if (!cleaned) {
    return { kindLabel: "LETTERBOXD LIST", displayLabel: "Letterboxd Watchlist" };
  }

  const listMatch = cleaned.match(/^([^/]+)\/list\/([^/]+)$/i);
  if (listMatch) {
    const owner = listMatch[1];
    const listTitle = truncateText(humanizeSlug(listMatch[2]), 42);
    return {
      kindLabel: "LETTERBOXD LIST",
      displayLabel: `${listTitle} by @${owner}`,
    };
  }

  const filmMatch = cleaned.match(/^film\/([^/]+)$/i);
  if (filmMatch) {
    return {
      kindLabel: "LETTERBOXD FILM",
      displayLabel: truncateText(humanizeSlug(filmMatch[1]), 48),
    };
  }

  const diaryMatch = cleaned.match(/^([^/]+)\/films(\/diary)?$/i);
  if (diaryMatch) {
    return {
      kindLabel: "LETTERBOXD DIARY",
      displayLabel: `@${diaryMatch[1]}'s Films`,
    };
  }

  const watchlistMatch = cleaned.match(/^([^/]+)\/watchlist$/i);
  if (watchlistMatch) {
    return {
      kindLabel: "LETTERBOXD WATCHLIST",
      displayLabel: `@${watchlistMatch[1]}'s Watchlist`,
    };
  }

  if (!cleaned.includes("/")) {
    return {
      kindLabel: "LETTERBOXD WATCHLIST",
      displayLabel: `@${truncateText(cleaned, 32)}'s Watchlist`,
    };
  }

  return {
    kindLabel: "LETTERBOXD LIST",
    displayLabel: truncateText(cleaned, 48),
  };
}

function formatPartyHandle(raw: string): string {
  const formatted = formatLetterboxdTarget(raw).displayLabel;
  return truncateText(formatted.replace(/'s Watchlist$/i, ""), 22);
}

export function resolveShareMetadata(params: ShareMetadataParams): ResolvedShareMetadata {
  const rawUrl = (params.url || "").trim();
  const rawQuery = (params.q || "").trim();
  const rawP1 = (params.p1 || "").trim();
  const rawP2 = (params.p2 || "").trim();

  const upperRegion = (params.region || "").trim().toUpperCase();
  const regionInfo = VALID_REGION_CODES.has(upperRegion)
    ? REGIONS.find((r) => r.code === upperRegion) ?? null
    : null;
  const regionCode = regionInfo?.code ?? null;
  const regionLabel = regionInfo?.label ?? null;

  const filterLabel =
    params.unavailable === "1"
      ? "Not Streaming"
      : params.streamable === "1"
      ? "Streamable Only"
      : params.genre && params.genre !== "all"
      ? truncateText(params.genre, 24)
      : null;

  const ogQuery = new URLSearchParams();
  const canonicalQuery = new URLSearchParams();

  if (regionCode) canonicalQuery.set("region", regionCode);
  if (params.streamable === "1") canonicalQuery.set("streamable", "1");
  if (params.unavailable === "1") canonicalQuery.set("unavailable", "1");
  if (params.genre && params.genre !== "all") canonicalQuery.set("genre", params.genre);
  if (params.lang && params.lang !== "all") canonicalQuery.set("lang", params.lang);

  if (rawP1 && rawP2) {
    const label = `${formatPartyHandle(rawP1)} × ${formatPartyHandle(rawP2)}`;
    const whereSuffix = regionLabel ? ` in ${regionLabel}` : "";
    const title = `${label} — Watch Party${whereSuffix} | CineFind`;
    const description = `Compare ${formatPartyHandle(rawP1)} and ${formatPartyHandle(
      rawP2
    )}'s Letterboxd watchlists and see shared movies streaming${whereSuffix} on Netflix, Prime Video, JioHotstar & more.`;

    canonicalQuery.set("p1", rawP1);
    canonicalQuery.set("p2", rawP2);

    ogQuery.set("mode", "party");
    ogQuery.set("label", label);
    if (regionCode) ogQuery.set("region", regionCode);
    if (filterLabel) ogQuery.set("filter", filterLabel);

    return {
      mode: "party",
      badge: "WATCH PARTY OVERLAP",
      heading: label,
      subtitle: `Shared Letterboxd movies ready to stream${whereSuffix}.`,
      title,
      description,
      regionLabel,
      regionCode,
      filterLabel,
      canonicalPath: `/?${canonicalQuery.toString()}`,
      ogImagePath: `/og?${ogQuery.toString()}`,
    };
  }

  if (rawUrl) {
    const { kindLabel, displayLabel } = formatLetterboxdTarget(rawUrl);
    const whereSuffix = regionLabel ? ` in ${regionLabel}` : "";
    const filterPrefix = filterLabel ? ` (${filterLabel})` : "";
    const title = `${displayLabel}${filterPrefix} — Streaming${whereSuffix} | CineFind`;
    const description = `See where ${displayLabel} is streaming${whereSuffix} across Netflix, Amazon Prime Video, JioHotstar, Max, MUBI & more.`;

    canonicalQuery.set("url", rawUrl);

    ogQuery.set("mode", "list");
    ogQuery.set("badge", kindLabel);
    ogQuery.set("label", displayLabel);
    if (regionCode) ogQuery.set("region", regionCode);
    if (filterLabel) ogQuery.set("filter", filterLabel);

    return {
      mode: "list",
      badge: kindLabel,
      heading: displayLabel,
      subtitle: `Live OTT streaming availability${whereSuffix} via TMDB & JustWatch.`,
      title,
      description,
      regionLabel,
      regionCode,
      filterLabel,
      canonicalPath: `/?${canonicalQuery.toString()}`,
      ogImagePath: `/og?${ogQuery.toString()}`,
    };
  }

  if (rawQuery) {
    const cleanQuery = truncateText(rawQuery, 48);
    const whereSuffix = regionLabel ? ` in ${regionLabel}` : "";
    const title = `"${cleanQuery}" — Where to Watch${whereSuffix} | CineFind`;
    const description = `Check where "${cleanQuery}" is streaming${whereSuffix} across major OTT platforms on CineFind.`;

    canonicalQuery.set("q", cleanQuery);

    ogQuery.set("mode", "search");
    ogQuery.set("label", cleanQuery);
    if (regionCode) ogQuery.set("region", regionCode);
    if (filterLabel) ogQuery.set("filter", filterLabel);

    return {
      mode: "search",
      badge: "STREAMING SEARCH",
      heading: `"${cleanQuery}"`,
      subtitle: `Check OTT platforms streaming this title${whereSuffix}.`,
      title,
      description,
      regionLabel,
      regionCode,
      filterLabel,
      canonicalPath: `/?${canonicalQuery.toString()}`,
      ogImagePath: `/og?${ogQuery.toString()}`,
    };
  }

  return {
    mode: "home",
    badge: "LETTERBOXD OTT MATCHER",
    heading: "Where to Watch Your Watchlist",
    subtitle:
      "Instant OTT streaming availability across 6 countries for Letterboxd lists, watchlists, Watch Party overlaps & film searches.",
    title: "CineFind | Where to Watch",
    description:
      "Instantly check global OTT streaming availability across India, USA, UK, Canada, Australia, and France for your Letterboxd lists, watchlists, and movie searches.",
    regionLabel: null,
    regionCode: null,
    filterLabel: null,
    canonicalPath: "/",
    ogImagePath: "/og",
  };
}
