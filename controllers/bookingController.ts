

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  lockSeats,
  lockSeatsWithStatus,
  unlockSeats,
} from "@/utils/redisLock";
import { calculateBookingTotal } from "@/lib/bookingFulfillment";
import { checkBookingRateLimit } from "@/lib/redis/rateLimit";
import { invalidateCache, showSeatsCacheKey } from "@/lib/redis/cache";
import { enqueueSeatExpiry } from "@/lib/queues/queues";
import { bookingOutcomesCounter, redisSeatLockCounter } from "@/lib/metrics";
import { logger } from "@/lib/observability/logger";

const LOCK_TTL_SECONDS = 600;

export async function lockBooking({
  selectedSeatIds,
  userId,
  showId,
}: {
  selectedSeatIds: string[];
  total?: number;
  userId: string;
  showId: string;
}): Promise<NextResponse> {
  const seatIds = Array.from(new Set(selectedSeatIds));
  if (seatIds.length === 0) {
    return NextResponse.json({ error: "No seats selected" }, { status: 400 });
  }

  const rateLimit = await checkBookingRateLimit(userId);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many booking attempts. Please wait a moment and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.resetInSeconds) },
      }
    );
  }

  let redisLocked = false;

  try {
    const seats = await prisma.showSeat.findMany({
      where: {
        id: { in: seatIds },
        showId,
        isReserved: false,
        status: "AVAILABLE",
      },
    });

    if (seats.length !== seatIds.length) {
      redisSeatLockCounter.inc({ outcome: "conflict" });
      return NextResponse.json(
        { error: "Some seats are already reserved or unavailable" },
        { status: 409 }
      );
    }

    const serverTotal = calculateBookingTotal(seats);

    const lockStatus =
      typeof lockSeatsWithStatus === "function"
        ? await lockSeatsWithStatus(seatIds, showId, userId, LOCK_TTL_SECONDS)
        : (await lockSeats(seatIds, showId, userId, LOCK_TTL_SECONDS))
          ? "ACQUIRED"
          : "CONFLICT";

    if (lockStatus === "CONFLICT") {
      redisSeatLockCounter.inc({ outcome: "conflict" });
      return NextResponse.json(
        { error: "Some seats are already locked by another user" },
        { status: 409 }
      );
    }

    if (lockStatus === "ACQUIRED") {
      redisLocked = true;
      redisSeatLockCounter.inc({ outcome: "acquired" });
    } else {
      // Redis unavailable: rely on Postgres atomic conditional update below.
      redisSeatLockCounter.inc({ outcome: "error" });
      logger.warn("Redis unavailable during lockBooking, falling back to Postgres atomic lock", {
        showId,
        seatCount: seatIds.length,
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const updateResult = await tx.showSeat.updateMany({
        where: {
          id: { in: seatIds },
          showId,
          status: "AVAILABLE",
          isReserved: false,
        },
        data: { status: "LOCKED", isReserved: true },
      });

      if (updateResult.count !== seatIds.length) {
        throw new Error("Race condition detected: some seats were taken just now.");
      }

      return tx.tempBooking.create({
        data: {
          userId,
          showId,
          seatIds,
          total: serverTotal,
          expiresAt: new Date(Date.now() + LOCK_TTL_SECONDS * 1000),
        },
      });
    });

    bookingOutcomesCounter.inc({ status: "locked" });

    await Promise.all([
      invalidateCache(showSeatsCacheKey(showId)),
      enqueueSeatExpiry(
        {
          tempBookingId: result.id,
          showId,
          seatIds,
          userId,
        },
        LOCK_TTL_SECONDS * 1000
      ),
    ]);

    return NextResponse.json(
      {
        tempBookingId: result.id,
        userId,
        showId,
        selectedSeatIds: seatIds,
        total: serverTotal,
        createdAt: Date.now(),
      },
      { status: 200 }
    );
  } catch (error) {
    logger.error("Lock booking failed", { showId, seatCount: seatIds.length, error });
    if (redisLocked) {
      redisSeatLockCounter.inc({ outcome: "released" });
      await unlockSeats(seatIds, showId, userId);
    } else {
      redisSeatLockCounter.inc({ outcome: "error" });
    }

    const isConflict =
      error instanceof Error &&
      error.message.toLowerCase().includes("race condition");

    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Booking failed" },
      { status: isConflict ? 409 : 500 }
    );
  }
}
