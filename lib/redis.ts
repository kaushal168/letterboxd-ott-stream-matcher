import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

export interface CachedScrapePayload {
  movies: Array<{ title: string; year?: number; letterboxdSlug?: string }>;
  hasNextPage: boolean;
}

let cachedRedis: Redis | null | undefined;
let cachedRatelimit: Ratelimit | null | undefined;

export function getRedisClient(): Redis | null {
  if (cachedRedis !== undefined) {
    return cachedRedis;
  }

  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (!url || !token) {
    cachedRedis = null;
    return null;
  }

  try {
    cachedRedis = new Redis({ url, token });
  } catch (error) {
    console.warn("Failed to initialize Upstash Redis client:", error);
    cachedRedis = null;
  }

  return cachedRedis;
}

export function getRateLimiter(): Ratelimit | null {
  if (cachedRatelimit !== undefined) {
    return cachedRatelimit;
  }

  const redis = getRedisClient();
  if (!redis) {
    cachedRatelimit = null;
    return null;
  }

  // Allows 5 requests per 10 seconds, with a maximum burst capacity of 10
  cachedRatelimit = new Ratelimit({
    redis,
    limiter: Ratelimit.tokenBucket(5, "10 s", 10),
    analytics: true,
  });

  return cachedRatelimit;
}

export async function getCachedScrapePage(
  cacheKey: string
): Promise<CachedScrapePayload | null> {
  const redis = getRedisClient();
  if (!redis) return null;

  try {
    const value = await redis.get<CachedScrapePayload>(cacheKey);
    if (value && Array.isArray(value.movies)) {
      return value;
    }
    return null;
  } catch (error) {
    console.warn("Redis scrape cache read failed:", error);
    return null;
  }
}

export async function setCachedScrapePage(
  cacheKey: string,
  payload: CachedScrapePayload,
  ttlSeconds: number
): Promise<void> {
  const redis = getRedisClient();
  if (!redis) return;

  try {
    await redis.set(cacheKey, payload, { ex: ttlSeconds });
  } catch (error) {
    console.warn("Redis scrape cache write failed:", error);
  }
}
