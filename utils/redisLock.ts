import redis from "./redisClient";

const lockSeatsScript = `
  for i, key in ipairs(KEYS) do
    if redis.call('EXISTS', key) == 1 then
      return 0
    end
  end

  for i, key in ipairs(KEYS) do
    redis.call('SET', key, ARGV[1], 'EX', ARGV[2], 'NX')
  end
  return 1
`;

// Only release keys still owned by the same user so an expired hold can't evict a newer lock.
const unlockOwnedSeatsScript = `
  for i, key in ipairs(KEYS) do
    if redis.call('GET', key) == ARGV[1] then
      redis.call('DEL', key)
    end
  end
  return 1
`;

export function seatLockKey(showId: string, seatId: string): string {
  return `lock:${showId}:seat:${seatId}`;
}

export async function lockSeats(
  seatIds: string[],
  showId: string,
  userId: string,
  ttl: number
): Promise<boolean> {
  if (seatIds.length === 0) return false;
  const keys = seatIds.map((seatId) => seatLockKey(showId, seatId));

  try {
    const result = await redis.eval(
      lockSeatsScript,
      keys.length,
      ...keys,
      userId,
      ttl
    );
    return result === 1;
  } catch (error) {
    console.error("Error locking seats:", error);
    return false;
  }
}

export async function verifySeatLocks(
  seatIds: string[],
  showId: string,
  userId: string
): Promise<boolean> {
  if (seatIds.length === 0) return false;
  const keys = seatIds.map((seatId) => seatLockKey(showId, seatId));

  try {
    const owners = await redis.mget(...keys);
    return owners.every((owner) => owner === userId);
  } catch (error) {
    console.error("Error verifying seat locks:", error);
    return false;
  }
}

export async function unlockSeats(
  seatIds: string[],
  showId: string,
  userId?: string
): Promise<void> {
  if (seatIds.length === 0) return;
  const keys = seatIds.map((seatId) => seatLockKey(showId, seatId));

  try {
    if (userId) {
      await redis.eval(unlockOwnedSeatsScript, keys.length, ...keys, userId);
    } else {
      await redis.del(...keys);
    }
  } catch (error) {
    console.error("Error unlocking seats:", error);
  }
}

