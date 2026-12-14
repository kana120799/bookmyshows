import redis from "@/utils/redisClient";

export function movieListCacheKey(params: {
  search?: string;
  language?: string;
  genre?: string;
  page: number;
  limit: number;
}): string {
  const search = (params.search || "all").trim().toLowerCase();
  const language = (params.language || "all").trim().toLowerCase();
  const genre = (params.genre || "all").trim().toLowerCase();
  return `movies:list:${search}:${language}:${genre}:p${params.page}:l${params.limit}`;
}

export function movieByIdCacheKey(movieId: string): string {
  return `movies:item:${movieId}`;
}

export function showSeatsCacheKey(showId: string): string {
  return `seats:show:${showId}`;
}

export async function getCached<T>(key: string): Promise<T | null> {
  try {
    const raw = await redis.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (error) {
    console.error(`Cache read failed for ${key}:`, error);
    return null;
  }
}

export async function setCached(
  key: string,
  value: unknown,
  ttlSeconds: number
): Promise<void> {
  try {
    await redis.set(key, JSON.stringify(value), "EX", ttlSeconds);
  } catch (error) {
    console.error(`Cache write failed for ${key}:`, error);
  }
}

export async function invalidateCache(...keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  try {
    await redis.del(...keys);
  } catch (error) {
    console.error("Cache invalidation failed:", error);
  }
}

export async function invalidatePattern(pattern: string): Promise<void> {
  try {
    let cursor = "0";
    do {
      const [nextCursor, keys] = await redis.scan(
        cursor,
        "MATCH",
        pattern,
        "COUNT",
        100
      );
      cursor = nextCursor;
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    } while (cursor !== "0");
  } catch (error) {
    console.error(`Pattern invalidation failed for ${pattern}:`, error);
  }
}
