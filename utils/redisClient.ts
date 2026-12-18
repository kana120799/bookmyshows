import Redis, { type RedisOptions } from "ioredis";

const globalForRedis = globalThis as unknown as { redis?: Redis };

const redisUrl = (process.env.REDIS_URL || process.env.REDIS_HOST || "").trim();
const useUri =
  redisUrl.startsWith("redis://") || redisUrl.startsWith("rediss://");

export function isRedisConfigured(): boolean {
  return Boolean(
    process.env.REDIS_URL?.trim() || process.env.REDIS_HOST?.trim()
  );
}

function buildOptions(forBullMQ = false): RedisOptions {
  const isTest = process.env.NODE_ENV === "test";
  const unconfiguredOnVercel = Boolean(process.env.VERCEL) && !isRedisConfigured();

  return {
    connectTimeout: 2000,
    ...(forBullMQ
      ? {
          maxRetriesPerRequest: null,
          enableReadyCheck: false,
          ...(unconfiguredOnVercel ? { lazyConnect: true } : {}),
        }
      : {
          maxRetriesPerRequest: unconfiguredOnVercel ? 0 : 1,
          commandTimeout: 2000,
          ...(isTest || unconfiguredOnVercel ? { lazyConnect: true } : {}),
        }),
    retryStrategy(times) {
      if (isTest || unconfiguredOnVercel) return null;
      if (!forBullMQ && times > 2) return null;
      return Math.min(times * 50, 2000);
    },
  };
}

export function createRedisConnection(options?: { forBullMQ?: boolean }): Redis {
  const opts = buildOptions(options?.forBullMQ ?? false);

  const client = useUri
    ? new Redis(redisUrl, opts)
    : new Redis({
        host: process.env.REDIS_HOST || "127.0.0.1",
        port: Number(process.env.REDIS_PORT) || 6379,
        password: process.env.REDIS_PASSWORD || undefined,
        ...opts,
      });

  client.on("error", (err) => {
    console.error("Redis Client Error:", err);
  });

  return client;
}

const redis = globalForRedis.redis ?? createRedisConnection();
if (process.env.NODE_ENV !== "production") globalForRedis.redis = redis;

export default redis;
