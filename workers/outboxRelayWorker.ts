import { Worker } from "bullmq";
import { createRedisConnection } from "@/utils/redisClient";
import { relayPendingOutboxEvents } from "@/lib/queues/outbox";
import { recoverExpiredTempBookings } from "@/lib/queues/recovery";
import { getOutboxRelayQueue, OUTBOX_RELAY_QUEUE } from "@/lib/queues/queues";
import { bullmqJobsCounter } from "@/lib/metrics";
import { logger } from "@/lib/observability/logger";

export async function startOutboxRelayWorker(): Promise<Worker> {
  await getOutboxRelayQueue().upsertJobScheduler(
    "outbox-sweep",
    { every: 15_000 },
    { name: "sweep-pending-outbox" }
  );

  const worker = new Worker(
    OUTBOX_RELAY_QUEUE,
    async () => {
      await relayPendingOutboxEvents(25);
      await recoverExpiredTempBookings(50);
    },
    {
      connection: createRedisConnection({ forBullMQ: true }),
      concurrency: 1,
    }
  );

  worker.on("completed", () => {
    bullmqJobsCounter.inc({ queue: OUTBOX_RELAY_QUEUE, status: "completed" });
  });

  worker.on("failed", (job, err) => {
    bullmqJobsCounter.inc({ queue: OUTBOX_RELAY_QUEUE, status: "failed" });
    logger.error("Outbox relay job failed", { jobId: job?.id, error: err });
  });

  return worker;
}
