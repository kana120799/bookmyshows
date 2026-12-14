import { NextRequest, NextResponse } from "next/server";
import redis from "@/utils/redisClient";
import { logger } from "@/lib/observability/logger";

const IN_PROGRESS_MARKER = "__IN_PROGRESS__";
const IN_PROGRESS_TTL_SECONDS = 30;
const COMPLETED_TTL_SECONDS = 86400;

interface CachedResponse {
  status: number;
  body: unknown;
}

export async function withIdempotency(
  req: NextRequest,
  scope: string,
  handler: () => Promise<NextResponse>
): Promise<NextResponse> {
  const idempotencyKey = req.headers.get("idempotency-key")?.trim();
  if (!idempotencyKey) {
    return handler();
  }

  const redisKey = `idempotency:${scope}:${idempotencyKey}`;

  try {
    const existing = await redis.get(redisKey);
    if (existing === IN_PROGRESS_MARKER) {
      return NextResponse.json(
        { error: "Request with this Idempotency-Key is already in progress" },
        { status: 409 }
      );
    }

    if (existing) {
      const parsed = JSON.parse(existing) as CachedResponse;
      return NextResponse.json(parsed.body, {
        status: parsed.status,
        headers: { "X-Idempotent-Replay": "true" },
      });
    }

    const acquired = await redis.set(
      redisKey,
      IN_PROGRESS_MARKER,
      "EX",
      IN_PROGRESS_TTL_SECONDS,
      "NX"
    );
    if (!acquired) {
      return NextResponse.json(
        { error: "Request with this Idempotency-Key is already in progress" },
        { status: 409 }
      );
    }
  } catch (error) {
    logger.warn("Idempotency lookup bypassed due to Redis error", {
      scope,
      error,
    });
    return handler();
  }

  try {
    const response = await handler();

    if (response.status >= 500) {
      await redis.del(redisKey).catch(() => {});
      return response;
    }

    try {
      const body = await response.clone().json();
      await redis.set(
        redisKey,
        JSON.stringify({ status: response.status, body }),
        "EX",
        COMPLETED_TTL_SECONDS
      );
    } catch {
      await redis.del(redisKey).catch(() => {});
    }

    return response;
  } catch (error) {
    await redis.del(redisKey).catch(() => {});
    throw error;
  }
}
