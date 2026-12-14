import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import redis from "@/utils/redisClient";

export const runtime = "nodejs";

async function checkDatabase() {
  const start = performance.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      status: "up" as const,
      latencyMs: Math.round(performance.now() - start),
    };
  } catch (error) {
    return {
      status: "down" as const,
      latencyMs: Math.round(performance.now() - start),
      error: error instanceof Error ? error.message : "DB check failed",
    };
  }
}

async function checkRedis() {
  const start = performance.now();
  try {
    const pong = await redis.ping();
    return {
      status: pong === "PONG" ? ("up" as const) : ("down" as const),
      latencyMs: Math.round(performance.now() - start),
    };
  } catch (error) {
    return {
      status: "down" as const,
      latencyMs: Math.round(performance.now() - start),
      error: error instanceof Error ? error.message : "Redis check failed",
    };
  }
}

export async function GET() {
  const [database, cache] = await Promise.all([checkDatabase(), checkRedis()]);

  let outbox = { pending: 0, failed: 0 };
  if (database.status === "up") {
    try {
      const [pending, failed] = await Promise.all([
        prisma.outboxEvent.count({ where: { status: "PENDING" } }),
        prisma.outboxEvent.count({ where: { status: "FAILED" } }),
      ]);
      outbox = { pending, failed };
    } catch {
      // Ignore outbox metrics if schema migration hasn't run yet.
    }
  }

  const healthy = database.status === "up" && cache.status === "up";
  return NextResponse.json(
    {
      status: healthy ? "healthy" : "degraded",
      timestamp: new Date().toISOString(),
      checks: { database, redis: cache, outbox },
    },
    { status: healthy ? 200 : 503 }
  );
}
