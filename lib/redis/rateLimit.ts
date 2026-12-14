import redis from "@/utils/redisClient";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetInSeconds: number;
}

const incrementWithWindowScript = `
  local current = redis.call('INCR', KEYS[1])
  if current == 1 then
    redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
  end
  local ttl = redis.call('TTL', KEYS[1])
  return { current, ttl }
`;

export async function checkRateLimit({
  key,
  limit,
  windowSeconds,
}: {
  key: string;
  limit: number;
  windowSeconds: number;
}): Promise<RateLimitResult> {
  try {
    const res = (await redis.eval(
      incrementWithWindowScript,
      1,
      key,
      windowSeconds
    )) as [number, number];

    const count = Number(res[0] ?? 0);
    const ttl = Math.max(Number(res[1] ?? windowSeconds), 0);

    return {
      allowed: count <= limit,
      remaining: Math.max(limit - count, 0),
      resetInSeconds: ttl,
    };
  } catch (error) {
    // Fail open if Redis is temporarily unreachable rather than blocking valid traffic.
    console.error(`Rate limit check failed for ${key}:`, error);
    return { allowed: true, remaining: limit, resetInSeconds: windowSeconds };
  }
}

export async function checkBookingRateLimit(userId: string) {
  return checkRateLimit({
    key: `ratelimit:booking:${userId}`,
    limit: 10,
    windowSeconds: 60,
  });
}

export async function checkChatRateLimit(userId: string) {
  return checkRateLimit({
    key: `ratelimit:chat:${userId}`,
    limit: 20,
    windowSeconds: 60,
  });
}
