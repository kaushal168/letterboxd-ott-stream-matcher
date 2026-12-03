import { db } from "@/lib/db";
import {
  DEFAULT_REGION,
  TMDB_IMAGE_BASE_URL,
  TMDB_BACKDROP_BASE_URL,
  CACHE_TTL_MS,
  normalizeRegion,
} from "@/lib/constants";
import { MovieDetails, MovieItem, StreamingProvider } from "@/types";
import { normalizeProvider } from "@/lib/utils";

const TMDB_API_KEY = process.env.TMDB_API_KEY;
const TMDB_BASE_URL = "https://api.themoviedb.org/3";

const TMDB_GENRES: Record<number, string> = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  14: "Fantasy",
  36: "History",
  27: "Horror",
  10402: "Music",
  9648: "Mystery",
  10749: "Romance",
  878: "Sci-Fi",
  10770: "TV Movie",
  53: "Thriller",
  10752: "War",
  37: "Western",
  // TV specific genres
  10759: "Action & Adventure",
  10762: "Kids",
  10763: "News",
  10764: "Reality",
  10765: "Sci-Fi & Fantasy",
  10766: "Soap",
  10767: "Talk",
  10768: "War & Politics",
};

interface RawProvider {
  provider_id: number;
  provider_name: string;
  logo_path: string | null;
}

interface RegionWatchProviders {
  link?: string;
  flatrate?: RawProvider[];
  rent?: RawProvider[];
  buy?: RawProvider[];
}

interface TmdbSearchResult {
  id: number;
  media_type?: "movie" | "tv" | "person";
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  popularity?: number;
  poster_path?: string | null;
  backdrop_path?: string | null;
  original_language?: string;
  genre_ids?: number[];
  overview?: string;
}

interface TmdbVideoResult {
  key: string;
  site: string;
  type: string;
  official?: boolean;
}

interface TmdbDetailApiResponse {
  id: number;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  popularity?: number;
  poster_path?: string | null;
  backdrop_path?: string | null;
  original_language?: string;
  genres?: Array<{ id: number; name: string }>;
  overview?: string;
  runtime?: number | null;
  episode_run_time?: number[];
  tagline?: string | null;
  imdb_id?: string | null;
  external_ids?: {
    imdb_id?: string | null;
  };
  videos?: {
    results?: TmdbVideoResult[];
  };
  "watch/providers"?: {
    results?: Record<string, RegionWatchProviders>;
  };
}

function formatProviders(rawList?: RawProvider[]): StreamingProvider[] {
  if (!rawList || !Array.isArray(rawList)) return [];

  const seen = new Set<string>();
  const normalized: StreamingProvider[] = [];

  for (const p of rawList) {
    const canonicalName = normalizeProvider(p.provider_name);
    if (!seen.has(canonicalName)) {
      seen.add(canonicalName);
      normalized.push({
        id: p.provider_id,
        name: canonicalName,
        logoUrl: p.logo_path ? `${TMDB_IMAGE_BASE_URL}${p.logo_path}` : "",
      });
    }
  }

  return normalized;
}

async function fetchWithRetry(url: string, retries = 3): Promise<Response> {
  for (let i = 0; i < retries; i++) {
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
      });

      if (response.status === 429) {
        await new Promise((res) => setTimeout(res, 1000));
        continue;
      }

      return response;
    } catch (error: unknown) {
      if (i === retries - 1) throw error;
      await new Promise((res) => setTimeout(res, 2000 * (i + 1)));
    }
  }
  throw new Error(`Fetch failed after retries: ${url}`);
}

function mapTmdbResultToBaseMovie(
  item: TmdbSearchResult,
  fallbackYear?: number
): Omit<MovieItem, "providers"> {
  const isTv = item.media_type === "tv";
  const releaseYearStr = isTv ? item.first_air_date : item.release_date;
  const parsedYear = releaseYearStr ? parseInt(releaseYearStr.split("-")[0], 10) : NaN;
  const releaseYear = Number.isFinite(parsedYear) ? parsedYear : fallbackYear;

  const mappedGenres = (item.genre_ids || [])
    .map((id) => TMDB_GENRES[id])
    .filter((g): g is string => Boolean(g));

  return {
    tmdbId: isTv ? -item.id : item.id,
    title: (isTv ? item.name : item.title) || "Untitled",
    year: releaseYear,
    rating: item.vote_average ?? 0,
    popularity: item.popularity ?? 0,
    posterUrl: item.poster_path ? `${TMDB_IMAGE_BASE_URL}${item.poster_path}` : null,
    language: item.original_language || undefined,
    genres: mappedGenres,
    overview: item.overview || undefined,
  };
}

function pickBestMatch(
  results: TmdbSearchResult[],
  title: string,
  targetYear?: number,
  type?: "movie" | "tv"
): TmdbSearchResult | null {
  const valid = results.filter((r) =>
    type ? r.media_type === type : r.media_type === "movie" || r.media_type === "tv"
  );
  if (valid.length === 0) return null;

  const searchTitle = title.toLowerCase();

  if (!targetYear) {
    const exactTitle = valid.find(
      (r) => (r.title || r.name || "").toLowerCase() === searchTitle
    );
    return exactTitle || valid[0];
  }

  const exactTitleMatch = valid.find((r) => {
    const t = (r.title || r.name || "").toLowerCase();
    if (t !== searchTitle) return false;

    const yStr = r.media_type === "tv" || r.first_air_date ? r.first_air_date : r.release_date;
    const y = yStr ? parseInt(yStr.split("-")[0], 10) : null;
    return y !== null && Math.abs(y - targetYear) <= 1;
  });
  if (exactTitleMatch) return exactTitleMatch;

  const exactYear = valid.find((r) => {
    const yStr = r.media_type === "tv" || r.first_air_date ? r.first_air_date : r.release_date;
    return yStr && parseInt(yStr.split("-")[0], 10) === targetYear;
  });
  if (exactYear) return exactYear;

  const closeYear = valid.find((r) => {
    const yStr = r.media_type === "tv" || r.first_air_date ? r.first_air_date : r.release_date;
    return yStr && Math.abs(parseInt(yStr.split("-")[0], 10) - targetYear) <= 1;
  });
  if (closeYear) return closeYear;

  return valid[0];
}

async function queryTmdbSearchCandidates(
  title: string,
  targetYear?: number
): Promise<TmdbSearchResult[]> {
  let combinedResults: TmdbSearchResult[] = [];

  if (targetYear) {
    const [movieRes, tvRes] = await Promise.all([
      fetchWithRetry(
        `${TMDB_BASE_URL}/search/movie?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(title)}&year=${targetYear}`
      ),
      fetchWithRetry(
        `${TMDB_BASE_URL}/search/tv?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(title)}&first_air_date_year=${targetYear}`
      ),
    ]);

    const [movieData, tvData] = await Promise.all([movieRes.json(), tvRes.json()]);

    if (Array.isArray(movieData.results)) {
      combinedResults.push(
        ...movieData.results.map((r: TmdbSearchResult) => ({ ...r, media_type: "movie" as const }))
      );
    }

    if (Array.isArray(tvData.results)) {
      combinedResults.push(
        ...tvData.results.map((r: TmdbSearchResult) => ({ ...r, media_type: "tv" as const }))
      );
    }

    combinedResults.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
  }

  if (combinedResults.length === 0) {
    const multiRes = await fetchWithRetry(
      `${TMDB_BASE_URL}/search/multi?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(title)}`
    );
    const data = await multiRes.json();
    if (Array.isArray(data.results)) {
      combinedResults = (data.results as TmdbSearchResult[]).filter(
        (r) => r.media_type === "movie" || r.media_type === "tv"
      );
    }
  }

  return combinedResults;
}

async function searchTmdb(title: string, targetYear?: number) {
  const candidates = await queryTmdbSearchCandidates(title, targetYear);
  const bestMatch = pickBestMatch(candidates, title, targetYear);
  return bestMatch ? mapTmdbResultToBaseMovie(bestMatch, targetYear) : null;
}

function buildRegionProviders(regionData?: RegionWatchProviders) {
  return {
    flatrate: formatProviders(regionData?.flatrate),
    link: regionData?.link,
  };
}

async function fetchTmdbProviders(tmdbId: number, region: string = DEFAULT_REGION) {
  const mediaType = tmdbId < 0 ? "tv" : "movie";
  const actualId = Math.abs(tmdbId);

  const url = `${TMDB_BASE_URL}/${mediaType}/${actualId}/watch/providers?api_key=${TMDB_API_KEY}`;

  const res = await fetchWithRetry(url);
  if (!res.ok) {
    return { flatrate: [], link: undefined };
  }

  const data = (await res.json()) as { results?: Record<string, RegionWatchProviders> };
  return buildRegionProviders(data.results?.[region]);
}

async function upsertMovieAndProviders(
  tmdbMovie: Omit<MovieItem, "providers">,
  providers: { flatrate: StreamingProvider[]; link?: string },
  region: string,
  now: number
) {
  await db.batch([
    {
      sql: `
        INSERT INTO movies (tmdb_id, title, year, poster_url, rating, popularity, language, genres)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(tmdb_id) DO UPDATE SET
          title = excluded.title,
          year = excluded.year,
          poster_url = excluded.poster_url,
          rating = excluded.rating,
          popularity = excluded.popularity,
          language = excluded.language,
          genres = excluded.genres
      `,
      args: [
        tmdbMovie.tmdbId,
        tmdbMovie.title,
        tmdbMovie.year ?? null,
        tmdbMovie.posterUrl ?? null,
        tmdbMovie.rating ?? 0,
        tmdbMovie.popularity ?? 0,
        tmdbMovie.language || null,
        tmdbMovie.genres?.length ? JSON.stringify(tmdbMovie.genres) : null,
      ],
    },
    {
      sql: `
        INSERT INTO streaming_providers (tmdb_id, region, providers_json, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(tmdb_id, region) DO UPDATE SET
          providers_json = excluded.providers_json,
          updated_at = excluded.updated_at
      `,
      args: [tmdbMovie.tmdbId, region, JSON.stringify(providers), now],
    },
  ]);
}

function chunkArray<T>(array: T[], size: number): T[][] {
  const chunked: T[][] = [];
  for (let i = 0; i < array.length; i += size) {
    chunked.push(array.slice(i, i + size));
  }
  return chunked;
}

export async function getOrFetchMovie(
  title: string,
  year?: number,
  regionInput: string = DEFAULT_REGION
): Promise<MovieItem | null> {
  const region = normalizeRegion(regionInput);
  const now = Date.now();

  let querySql = `
    SELECT 
      m.tmdb_id, m.title, m.year, m.poster_url, m.rating, m.popularity, m.language, m.genres,
      sp.providers_json, sp.updated_at
    FROM movies m
    LEFT JOIN streaming_providers sp 
      ON m.tmdb_id = sp.tmdb_id AND sp.region = ?
    WHERE LOWER(m.title) = LOWER(?)
  `;
  const queryArgs: (string | number)[] = [region, title];

  if (year) {
    querySql += ` AND (m.year = ? OR m.year = ? OR m.year = ?)`;
    queryArgs.push(year, year - 1, year + 1);
  }
  querySql += ` ORDER BY m.popularity DESC, m.year DESC LIMIT 1`;

  const cached = await db.execute({ sql: querySql, args: queryArgs });

  if (cached.rows.length > 0) {
    const row = cached.rows[0];
    const tmdbId = Number(row.tmdb_id);
    const movieTitle = String(row.title);
    const movieYear = row.year ? Number(row.year) : undefined;
    const posterUrl = row.poster_url ? String(row.poster_url) : null;
    const updatedAt = row.updated_at ? Number(row.updated_at) : 0;
    const rating = row.rating ? Number(row.rating) : 0;
    const popularity = row.popularity ? Number(row.popularity) : 0;
    const language = row.language ? String(row.language) : undefined;

    let genres: string[] = [];
    if (row.genres) {
      try {
        genres = JSON.parse(String(row.genres));
      } catch {
        genres = [];
      }
    }

    const isFresh = now - updatedAt < CACHE_TTL_MS;

    if (row.providers_json && isFresh) {
      const parsedProviders = JSON.parse(String(row.providers_json)) as {
        flatrate?: StreamingProvider[];
        link?: string;
      };
      return {
        tmdbId,
        title: movieTitle,
        year: movieYear,
        posterUrl,
        rating,
        popularity,
        language,
        genres,
        providers: {
          flatrate: parsedProviders.flatrate || [],
          link: parsedProviders.link,
        },
      };
    }

    const freshProviders = await fetchTmdbProviders(tmdbId, region);

    await db.execute({
      sql: `
        INSERT INTO streaming_providers (tmdb_id, region, providers_json, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(tmdb_id, region) DO UPDATE SET
          providers_json = excluded.providers_json,
          updated_at = excluded.updated_at
      `,
      args: [tmdbId, region, JSON.stringify(freshProviders), now],
    });

    return {
      tmdbId,
      title: movieTitle,
      year: movieYear,
      posterUrl,
      rating,
      popularity,
      language,
      genres,
      providers: freshProviders,
    };
  }

  const tmdbMovie = await searchTmdb(title, year);
  if (!tmdbMovie) return null;

  const providers = await fetchTmdbProviders(tmdbMovie.tmdbId, region);
  await upsertMovieAndProviders(tmdbMovie, providers, region, now);

  return {
    ...tmdbMovie,
    providers,
  };
}

export async function searchTmdbMultiple(
  title: string,
  year?: number,
  regionInput: string = DEFAULT_REGION,
  limit = 6
): Promise<MovieItem[]> {
  const region = normalizeRegion(regionInput);
  const now = Date.now();
  const candidates = await queryTmdbSearchCandidates(title, year);
  if (candidates.length === 0) return [];

  const searchLower = title.toLowerCase();
  const seenIds = new Set<number>();
  const deduped = candidates.filter((item) => {
    const signedId = item.media_type === "tv" ? -item.id : item.id;
    if (seenIds.has(signedId)) return false;
    seenIds.add(signedId);
    return true;
  });

  // Rank exact title matches and higher popularity higher
  deduped.sort((a, b) => {
    const aExact = (a.title || a.name || "").toLowerCase() === searchLower ? 1 : 0;
    const bExact = (b.title || b.name || "").toLowerCase() === searchLower ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;
    return (b.popularity || 0) - (a.popularity || 0);
  });

  const top = deduped.slice(0, limit).map((item) => mapTmdbResultToBaseMovie(item, year));

  const hydrated = await Promise.all(
    top.map(async (baseMovie): Promise<MovieItem> => {
      try {
        const cachedProviderRow = await db.execute({
          sql: `SELECT providers_json, updated_at FROM streaming_providers WHERE tmdb_id = ? AND region = ? LIMIT 1`,
          args: [baseMovie.tmdbId, region],
        });

        if (cachedProviderRow.rows.length > 0) {
          const row = cachedProviderRow.rows[0];
          const updatedAt = row.updated_at ? Number(row.updated_at) : 0;
          if (row.providers_json && now - updatedAt < CACHE_TTL_MS) {
            const parsed = JSON.parse(String(row.providers_json)) as {
              flatrate?: StreamingProvider[];
              link?: string;
            };
            return {
              ...baseMovie,
              providers: {
                flatrate: parsed.flatrate || [],
                link: parsed.link,
              },
            };
          }
        }

        const providers = await fetchTmdbProviders(baseMovie.tmdbId, region);
        await upsertMovieAndProviders(baseMovie, providers, region, now);
        return {
          ...baseMovie,
          providers,
        };
      } catch (error) {
        console.error(`Failed to hydrate search candidate ${baseMovie.title}:`, error);
        return {
          ...baseMovie,
          providers: { flatrate: [] },
        };
      }
    })
  );

  return hydrated;
}

export async function getMovieDetails(
  tmdbId: number,
  regionInput: string = DEFAULT_REGION
): Promise<MovieDetails | null> {
  const region = normalizeRegion(regionInput);
  const mediaType = tmdbId < 0 ? "tv" : "movie";
  const actualId = Math.abs(tmdbId);

  const url = `${TMDB_BASE_URL}/${mediaType}/${actualId}?api_key=${TMDB_API_KEY}&append_to_response=videos,watch/providers,external_ids`;
  const res = await fetchWithRetry(url);
  if (!res.ok) return null;

  const data = (await res.json()) as TmdbDetailApiResponse;
  const isTv = mediaType === "tv";
  const releaseDate = (isTv ? data.first_air_date : data.release_date) || null;
  const parsedYear = releaseDate ? parseInt(releaseDate.split("-")[0], 10) : NaN;
  const year = Number.isFinite(parsedYear) ? parsedYear : undefined;

  const providers = buildRegionProviders(data["watch/providers"]?.results?.[region]);

  const videos = data.videos?.results || [];
  const youtubeTrailer =
    videos.find((v) => v.site === "YouTube" && v.type === "Trailer" && v.official) ||
    videos.find((v) => v.site === "YouTube" && v.type === "Trailer") ||
    videos.find((v) => v.site === "YouTube" && v.type === "Teaser") ||
    videos.find((v) => v.site === "YouTube");

  const genres = (data.genres || []).map((g) => TMDB_GENRES[g.id] || g.name);

  const baseMovie: Omit<MovieItem, "providers"> = {
    tmdbId,
    title: (isTv ? data.name : data.title) || "Untitled",
    year,
    posterUrl: data.poster_path ? `${TMDB_IMAGE_BASE_URL}${data.poster_path}` : null,
    rating: data.vote_average ?? 0,
    popularity: data.popularity ?? 0,
    language: data.original_language || undefined,
    genres,
    overview: data.overview || undefined,
  };

  // Refresh cache in background/best-effort
  try {
    await upsertMovieAndProviders(baseMovie, providers, region, Date.now());
  } catch (err) {
    console.warn("Failed to update cache during detail fetch:", err);
  }

  return {
    ...baseMovie,
    providers,
    runtime: isTv ? (data.episode_run_time?.[0] ?? null) : (data.runtime ?? null),
    tagline: data.tagline || null,
    releaseDate,
    trailerKey: youtubeTrailer?.key ?? null,
    imdbId: data.imdb_id ?? data.external_ids?.imdb_id ?? null,
    backdropUrl: data.backdrop_path ? `${TMDB_BACKDROP_BASE_URL}${data.backdrop_path}` : null,
  };
}

export async function getOrFetchMovieBatch(
  movies: Array<{ title: string; year?: number; letterboxdSlug?: string }>,
  regionInput: string = DEFAULT_REGION
): Promise<MovieItem[]> {
  const region = normalizeRegion(regionInput);
  const results: MovieItem[] = [];

  // CHUNK AT 10: Ensures safe TCP handshaking and protects against TMDB API bursts.
  const chunks = chunkArray(movies, 10);

  for (const chunk of chunks) {
    const chunkPromises = chunk.map(async (movie) => {
      try {
        const enriched = await getOrFetchMovie(movie.title, movie.year, region);
        if (!enriched) return null;
        return movie.letterboxdSlug
          ? { ...enriched, letterboxdSlug: movie.letterboxdSlug }
          : enriched;
      } catch (error) {
        console.error(`Skipping ${movie.title} due to network error:`, error);
        return null;
      }
    });

    const chunkResults = await Promise.all(chunkPromises);

    for (const item of chunkResults) {
      if (item) results.push(item);
    }
  }

  return results;
}
