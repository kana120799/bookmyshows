import redis from "./redisClient";

export type SeatLockResult = "ACQUIRED" | "CONFLICT" | "UNAVAILABLE";
export type SeatLockVerifyResult = "OWNED" | "CONFLICT" | "UNAVAILABLE";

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

export async function lockSeatsWithStatus(
  seatIds: string[],
  showId: string,
  userId: string,
  ttl: number
): Promise<SeatLockResult> {
  if (seatIds.length === 0) return "CONFLICT";
  const keys = seatIds.map((seatId) => seatLockKey(showId, seatId));

  try {
    const result = await redis.eval(
      lockSeatsScript,
      keys.length,
      ...keys,
      userId,
      ttl
    );
    return result === 1 ? "ACQUIRED" : "CONFLICT";
  } catch (error) {
    console.error("Redis seat lock unavailable:", error);
    return "UNAVAILABLE";
  }
}

export async function lockSeats(
  seatIds: string[],
  showId: string,
  userId: string,
  ttl: number
): Promise<boolean> {
  return (await lockSeatsWithStatus(seatIds, showId, userId, ttl)) === "ACQUIRED";
}

export async function verifySeatLocksWithStatus(
  seatIds: string[],
  showId: string,
  userId: string
): Promise<SeatLockVerifyResult> {
  if (seatIds.length === 0) return "CONFLICT";
  const keys = seatIds.map((seatId) => seatLockKey(showId, seatId));

  try {
    const owners = await redis.mget(...keys);
    return owners.every((owner) => owner === userId) ? "OWNED" : "CONFLICT";
  } catch (error) {
    console.error("Redis seat lock verify unavailable:", error);
    return "UNAVAILABLE";
  }
}

export async function verifySeatLocks(
  seatIds: string[],
  showId: string,
  userId: string
): Promise<boolean> {
  return (
    (await verifySeatLocksWithStatus(seatIds, showId, userId)) === "OWNED"
  );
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
