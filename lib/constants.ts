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

export function isSupportedRegion(region?: string | null): boolean {
  const upper = (region || "").trim().toUpperCase();
  return VALID_REGION_CODES.has(upper);
}

const GEO_COUNTRY_HEADERS = [
  "x-vercel-ip-country",
  "cf-ipcountry",
  "cloudfront-viewer-country",
  "x-country-code",
] as const;

export function detectRegionFromHeaders(headerStore: {
  get(name: string): string | null;
}): { region: string | null; hasCountryHeader: boolean } {
  for (const headerName of GEO_COUNTRY_HEADERS) {
    const raw = headerStore.get(headerName)?.trim().toUpperCase();
    // Cloudflare uses "XX" (unknown) and "T1" (Tor) sentinel codes instead of ISO country codes.
    if (!raw || raw === "XX" || raw === "T1" || raw === "UNKNOWN") {
      continue;
    }
    if (/^[A-Z]{2}$/.test(raw)) {
      return {
        region: VALID_REGION_CODES.has(raw) ? raw : null,
        hasCountryHeader: true,
      };
    }
  }
  return { region: null, hasCountryHeader: false };
}

const TIMEZONE_REGION_MAP: Record<string, string> = {
  // India
  "Asia/Kolkata": "IN",
  "Asia/Calcutta": "IN",
  // UK
  "Europe/London": "GB",
  "Europe/Belfast": "GB",
  // France
  "Europe/Paris": "FR",
  // USA
  "America/New_York": "US",
  "America/Detroit": "US",
  "America/Chicago": "US",
  "America/Denver": "US",
  "America/Boise": "US",
  "America/Phoenix": "US",
  "America/Los_Angeles": "US",
  "America/Anchorage": "US",
  "America/Juneau": "US",
  "America/Sitka": "US",
  "America/Metlakatla": "US",
  "America/Yakutat": "US",
  "America/Nome": "US",
  "America/Adak": "US",
  "America/Menominee": "US",
  "Pacific/Honolulu": "US",
  // Canada
  "America/Toronto": "CA",
  "America/Montreal": "CA",
  "America/Vancouver": "CA",
  "America/Edmonton": "CA",
  "America/Winnipeg": "CA",
  "America/Halifax": "CA",
  "America/St_Johns": "CA",
  "America/Regina": "CA",
  "America/Moncton": "CA",
  "America/Glace_Bay": "CA",
  "America/Goose_Bay": "CA",
  "America/Whitehorse": "CA",
  "America/Yellowknife": "CA",
  "America/Iqaluit": "CA",
  "America/Thunder_Bay": "CA",
  "America/Atikokan": "CA",
  "America/Rankin_Inlet": "CA",
  "America/Resolute": "CA",
  "America/Cambridge_Bay": "CA",
  "America/Inuvik": "CA",
  "America/Dawson": "CA",
  "America/Dawson_Creek": "CA",
  "America/Fort_Nelson": "CA",
  "America/Creston": "CA",
  "America/Blanc-Sablon": "CA",
  "America/Swift_Current": "CA",
};

export function detectRegionFromTimeZone(explicitTz?: string): string | null {
  let tz = explicitTz;
  if (!tz) {
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return null;
    }
  }
  if (!tz) return null;

  if (TIMEZONE_REGION_MAP[tz]) return TIMEZONE_REGION_MAP[tz];
  if (tz.startsWith("Australia/")) return "AU";
  if (
    tz.startsWith("America/Indiana/") ||
    tz.startsWith("America/Kentucky/") ||
    tz.startsWith("America/North_Dakota/") ||
    tz.startsWith("US/")
  ) {
    return "US";
  }
  if (tz.startsWith("Canada/")) return "CA";

  return null;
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