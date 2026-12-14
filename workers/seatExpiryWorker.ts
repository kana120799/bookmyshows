import { Worker, type Job } from "bullmq";
import { prisma } from "@/lib/prisma";
import { createRedisConnection } from "@/utils/redisClient";
import { unlockSeats } from "@/utils/redisLock";
import { invalidateCache, showSeatsCacheKey } from "@/lib/redis/cache";
import { SEAT_EXPIRY_QUEUE, type SeatExpiryJobData } from "@/lib/queues/queues";
import { bullmqJobsCounter } from "@/lib/metrics";
import { logger } from "@/lib/observability/logger";

async function processSeatExpiry(job: Job<SeatExpiryJobData>) {
  const { tempBookingId, showId, seatIds, userId } = job.data;

  const released = await prisma.$transaction(async (tx) => {
    const tempBooking = await tx.tempBooking.findUnique({
      where: { id: tempBookingId },
    });

    if (!tempBooking) {
      return false;
    }

    await tx.showSeat.updateMany({
      where: {
        id: { in: tempBooking.seatIds },
        showId: tempBooking.showId,
        status: "LOCKED",
      },
      data: { status: "AVAILABLE", isReserved: false },
    });

    await tx.tempBooking.deleteMany({
      where: { id: tempBooking.id },
    });

    return true;
  });

  if (released) {
    await unlockSeats(seatIds, showId, userId);
    await invalidateCache(showSeatsCacheKey(showId));
  }
}

export function startSeatExpiryWorker(): Worker<SeatExpiryJobData> {
  const worker = new Worker<SeatExpiryJobData>(
    SEAT_EXPIRY_QUEUE,
    processSeatExpiry,
    {
      connection: createRedisConnection({ forBullMQ: true }),
      concurrency: 10,
    }
  );

  worker.on("completed", () => {
    bullmqJobsCounter.inc({ queue: SEAT_EXPIRY_QUEUE, status: "completed" });
  });

  worker.on("failed", (job, err) => {
    bullmqJobsCounter.inc({ queue: SEAT_EXPIRY_QUEUE, status: "failed" });
    logger.error("Seat expiry job failed", { jobId: job?.id, error: err });
  });

  return worker;
}
