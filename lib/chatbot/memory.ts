import redis from "@/utils/redisClient";
import { logger } from "@/lib/observability/logger";

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

const MEMORY_TTL_SECONDS = 24 * 60 * 60;
const MAX_HISTORY_TURNS = 14;

export function chatMemoryKey(userId: string, sessionId = "default"): string {
  const safeSession = sessionId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "default";
  return `chat:memory:${userId}:${safeSession}`;
}

export async function getConversationHistory(
  userId: string,
  sessionId = "default"
): Promise<ChatTurn[]> {
  try {
    const raw = await redis.get(chatMemoryKey(userId, sessionId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    logger.warn("Failed to read chat memory from Redis", { userId, error });
    return [];
  }
}

export async function appendConversationTurns(
  userId: string,
  turns: ChatTurn[],
  sessionId = "default"
): Promise<void> {
  if (turns.length === 0) return;

  try {
    const key = chatMemoryKey(userId, sessionId);
    const existing = await getConversationHistory(userId, sessionId);
    const updated = [...existing, ...turns].slice(-MAX_HISTORY_TURNS);
    await redis.set(key, JSON.stringify(updated), "EX", MEMORY_TTL_SECONDS);
  } catch (error) {
    logger.warn("Failed to persist chat memory to Redis", { userId, error });
  }
}

export async function clearConversationHistory(
  userId: string,
  sessionId = "default"
): Promise<void> {
  try {
    await redis.del(chatMemoryKey(userId, sessionId));
  } catch (error) {
    logger.warn("Failed to clear chat memory in Redis", { userId, error });
  }
}
