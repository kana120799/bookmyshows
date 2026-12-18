import { Queue } from "bullmq";
import { createRedisConnection, isRedisConfigured } from "@/utils/redisClient";

const PRODUCER_TIMEOUT_MS = 2000;

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} timed out after ${timeoutMs}ms`)),
          timeoutMs
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function shouldSkipQueueOnServerless(): boolean {
  return Boolean(process.env.VERCEL) && !isRedisConfigured();
}

export const SEAT_EXPIRY_QUEUE = "seat-expiry";
export const NOTIFICATION_QUEUE = "ticket-notifications";
export const OUTBOX_RELAY_QUEUE = "outbox-relay";
export const AI_INDEXING_QUEUE = "ai-indexing";

export interface AiIndexingJobData {
  kind: "movie" | "bulk-sync";
  movieId?: string;
}

export interface SeatExpiryJobData {
  tempBookingId: string;
  showId: string;
  seatIds: string[];
  userId: string;
}

export interface TicketConfirmationJobData {
  bookingId: string;
  outboxEventId?: string;
}

export interface ShowUpdatedJobData {
  showId: string;
  newStartTime: string;
  outboxEventId?: string;
}

const globalForQueues = globalThis as unknown as {
  seatExpiryQueue?: Queue<SeatExpiryJobData>;
  notificationQueue?: Queue<TicketConfirmationJobData | ShowUpdatedJobData>;
  outboxRelayQueue?: Queue;
  aiIndexingQueue?: Queue<AiIndexingJobData>;
};

export function getSeatExpiryQueue(): Queue<SeatExpiryJobData> {
  if (!globalForQueues.seatExpiryQueue) {
    globalForQueues.seatExpiryQueue = new Queue<SeatExpiryJobData>(
      SEAT_EXPIRY_QUEUE,
      {
        connection: createRedisConnection({ forBullMQ: true }),
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: "exponential", delay: 2000 },
          removeOnComplete: 200,
          removeOnFail: 200,
        },
      }
    );
  }
  return globalForQueues.seatExpiryQueue;
}

export function getNotificationQueue(): Queue<
  TicketConfirmationJobData | ShowUpdatedJobData
> {
  if (!globalForQueues.notificationQueue) {
    globalForQueues.notificationQueue = new Queue(NOTIFICATION_QUEUE, {
      connection: createRedisConnection({ forBullMQ: true }),
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: "exponential", delay: 3000 },
        removeOnComplete: 500,
        // Retain failed jobs for dead-letter inspection and manual replay.
        removeOnFail: false,
      },
    });
  }
  return globalForQueues.notificationQueue;
}

export function getOutboxRelayQueue(): Queue {
  if (!globalForQueues.outboxRelayQueue) {
    globalForQueues.outboxRelayQueue = new Queue(OUTBOX_RELAY_QUEUE, {
      connection: createRedisConnection({ forBullMQ: true }),
      defaultJobOptions: {
        removeOnComplete: 50,
        removeOnFail: 50,
      },
    });
  }
  return globalForQueues.outboxRelayQueue;
}

export function getAiIndexingQueue(): Queue<AiIndexingJobData> {
  if (!globalForQueues.aiIndexingQueue) {
    globalForQueues.aiIndexingQueue = new Queue<AiIndexingJobData>(
      AI_INDEXING_QUEUE,
      {
        connection: createRedisConnection({ forBullMQ: true }),
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: "exponential", delay: 5000 },
          removeOnComplete: 100,
          removeOnFail: 100,
        },
      }
    );
  }
  return globalForQueues.aiIndexingQueue;
}

export async function enqueueMovieIndexing(movieId: string): Promise<void> {
  await getAiIndexingQueue().add(
    "index-movie",
    { kind: "movie", movieId },
    { jobId: `index-movie-${movieId}` }
  );
}

export async function enqueueBulkAiSync(): Promise<void> {
  await getAiIndexingQueue().add(
    "bulk-sync",
    { kind: "bulk-sync" },
    { jobId: `bulk-sync-${Date.now()}` }
  );
}

export async function enqueueSeatExpiry(
  data: SeatExpiryJobData,
  delayMs: number
): Promise<void> {
  if (shouldSkipQueueOnServerless()) return;
  try {
    await withTimeout(
      getSeatExpiryQueue().add("expire-temp-booking", data, {
        jobId: data.tempBookingId,
        delay: Math.max(delayMs, 0),
      }),
      PRODUCER_TIMEOUT_MS,
      "enqueueSeatExpiry"
    );
  } catch (error) {
    console.error("Failed to enqueue seat expiry job:", error);
  }
}

export async function cancelSeatExpiry(tempBookingId: string): Promise<void> {
  if (shouldSkipQueueOnServerless()) return;
  try {
    const job = await withTimeout(
      getSeatExpiryQueue().getJob(tempBookingId),
      PRODUCER_TIMEOUT_MS,
      "cancelSeatExpiry.getJob"
    );
    if (job) {
      await withTimeout(
        job.remove(),
        PRODUCER_TIMEOUT_MS,
        "cancelSeatExpiry.remove"
      );
    }
  } catch (error) {
    console.error(`Failed to cancel seat expiry job ${tempBookingId}:`, error);
  }
}

export async function enqueueTicketConfirmation(
  bookingId: string,
  outboxEventId?: string
): Promise<void> {
  if (shouldSkipQueueOnServerless()) {
    throw new Error("Redis is not configured on Vercel serverless runtime");
  }
  await withTimeout(
    getNotificationQueue().add(
      "send-ticket-confirmation",
      { bookingId, outboxEventId },
      { jobId: `ticket-${bookingId}` }
    ),
    PRODUCER_TIMEOUT_MS,
    "enqueueTicketConfirmation"
  );
}

export async function enqueueShowUpdatedNotification(
  showId: string,
  newStartTime: string,
  outboxEventId?: string
): Promise<void> {
  if (shouldSkipQueueOnServerless()) {
    throw new Error("Redis is not configured on Vercel serverless runtime");
  }
  await withTimeout(
    getNotificationQueue().add("show-updated", {
      showId,
      newStartTime,
      outboxEventId,
    }),
    PRODUCER_TIMEOUT_MS,
    "enqueueShowUpdatedNotification"
  );
}
