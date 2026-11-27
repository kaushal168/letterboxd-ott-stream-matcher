export const DEFAULT_REGION = "IN";
export const TMDB_IMAGE_BASE_URL = "https://image.tmdb.org/t/p/w500";
export const TMDB_BACKDROP_BASE_URL = "https://image.tmdb.org/t/p/w1280";
export const CACHE_TTL_MS = 15 * 24 * 60 * 60 * 1000; // 15 days
export const SCRAPE_CACHE_TTL_SECONDS = 20 * 60; // 20 minutes

export const REGIONS = [
  { code: "IN", label: "India", emoji: "🇮🇳" },
  { code: "US", label: "USA", emoji: "🇺🇸" },
  { code: "GB", label: "UK", emoji: "🇬🇧" },
  { code: "CA", label: "Canada", emoji: "🇨🇦" },
  { code: "AU", label: "Australia", emoji: "🇦🇺" },
  { code: "FR", label: "France", emoji: "🇫🇷" },
] as const;

export const VALID_REGION_CODES = new Set<string>(REGIONS.map((r) => r.code));

export function normalizeRegion(region?: string | null): string {
  const upper = (region || "").trim().toUpperCase();
  return VALID_REGION_CODES.has(upper) ? upper : DEFAULT_REGION;
}

export const POPULAR_PLATFORMS = [
  "Netflix",
  "Amazon Prime Video",
  "JioHotstar",
  "Apple TV",
  "Max (HBO)",
  "MUBI",
  "Hulu",
  "Paramount+",
  "Peacock",
  "Sony LIV",
  "Crunchyroll",
  "Shudder",
  "Lionsgate Play",
  "AMC+",
] as const;

export const SAMPLE_LISTS = [
  {
    label: "Letterboxd Top 500",
    url: "https://letterboxd.com/official/list/letterboxds-top-500-films/",
  },
  {
    label: "2020s Highest Rated",
    url: "https://letterboxd.com/official/list/top-250-films-of-the-2020s/",
  },
  {
    label: "IMDb Top 250",
    url: "https://letterboxd.com/dave/list/imdb-top-250/",
  },
] as const;