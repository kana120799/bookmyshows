import { prisma } from "@/lib/prisma";
import { unlockSeats } from "@/utils/redisLock";
import { invalidateCache, showSeatsCacheKey } from "@/lib/redis/cache";
import { logger } from "@/lib/observability/logger";
import { relayPendingOutboxEvents } from "./outbox";
import { getNotificationQueue, getSeatExpiryQueue } from "./queues";
import { releasePendingBooking } from "@/lib/bookingFulfillment";

const PENDING_PAYMENT_EXPIRY_MS = 35 * 60 * 1000;

export async function recoverExpiredTempBookings(
  batchSize = 100
): Promise<number> {
  const expired = await prisma.tempBooking.findMany({
    where: { expiresAt: { lt: new Date() } },
    take: batchSize,
    orderBy: { expiresAt: "asc" },
  });

  let recovered = 0;
  for (const temp of expired) {
    try {
      await prisma.$transaction(async (tx) => {
        await tx.showSeat.updateMany({
          where: {
            id: { in: temp.seatIds },
            showId: temp.showId,
            status: "LOCKED",
          },
          data: { status: "AVAILABLE", isReserved: false },
        });
        await tx.tempBooking.deleteMany({ where: { id: temp.id } });
      });

      await unlockSeats(temp.seatIds, temp.showId, temp.userId);
      await invalidateCache(showSeatsCacheKey(temp.showId));
      recovered += 1;
    } catch (error) {
      logger.error("Failed to recover expired temp booking", {
        tempBookingId: temp.id,
        error,
      });
    }
  }

  const stalePendingCutoff = new Date(Date.now() - PENDING_PAYMENT_EXPIRY_MS);
  const stalePendingBookings = await prisma.booking.findMany({
    where: {
      status: "PENDING",
      payment: {
        is: {
          status: "PENDING",
          createdOn: { lt: stalePendingCutoff },
        },
      },
    },
    take: batchSize,
    select: { id: true },
  });

  for (const booking of stalePendingBookings) {
    try {
      const released = await releasePendingBooking(
        booking.id,
        "EXPIRED",
        "FAILED"
      );
      if (released.released) recovered += 1;
    } catch (error) {
      logger.error("Failed to recover stale pending booking", {
        bookingId: booking.id,
        error,
      });
    }
  }

  if (recovered > 0) {
    logger.info("Recovered expired bookings", { count: recovered });
  }
  return recovered;
}

export async function replayFailedOutboxEvents(limit = 50): Promise<number> {
  const failed = await prisma.outboxEvent.findMany({
    where: { status: "FAILED" },
    take: limit,
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });

  if (failed.length === 0) return 0;

  await prisma.outboxEvent.updateMany({
    where: { id: { in: failed.map((e) => e.id) } },
    data: { status: "PENDING", attempts: 0, lastError: null },
  });

  return relayPendingOutboxEvents(limit);
}

export async function getQueueStatus() {
  const [seatCounts, notificationCounts] = await Promise.all([
    getSeatExpiryQueue().getJobCounts(
      "waiting",
      "active",
      "delayed",
      "failed"
    ),
    getNotificationQueue().getJobCounts(
      "waiting",
      "active",
      "delayed",
      "failed"
    ),
  ]);

  return {
    seatExpiry: seatCounts,
    notifications: notificationCounts,
  };
}
