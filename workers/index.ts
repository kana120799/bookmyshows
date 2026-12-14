import "dotenv/config";
import { logger } from "@/lib/observability/logger";
import { recoverExpiredTempBookings } from "@/lib/queues/recovery";
import { startSeatExpiryWorker } from "./seatExpiryWorker";
import { startNotificationWorker } from "./notificationWorker";
import { startOutboxRelayWorker } from "./outboxRelayWorker";
import { startAiIndexingWorker } from "./aiIndexingWorker";

async function main() {
  await recoverExpiredTempBookings().catch((error) => {
    logger.error("Startup recovery check failed", { error });
  });

  const seatExpiryWorker = startSeatExpiryWorker();
  const notificationWorker = startNotificationWorker();
  const outboxRelayWorker = await startOutboxRelayWorker();
  const aiIndexingWorker = startAiIndexingWorker();

  logger.info("BullMQ workers started", {
    queues: [
      "seat-expiry",
      "ticket-notifications",
      "outbox-relay",
      "ai-indexing",
    ],
  });

  const shutdown = async (signal: string) => {
    logger.info("Shutting down workers", { signal });
    await Promise.all([
      seatExpiryWorker.close(),
      notificationWorker.close(),
      outboxRelayWorker.close(),
      aiIndexingWorker.close(),
    ]);
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((error) => {
  logger.error("Failed to start BullMQ workers", { error });
  process.exit(1);
});
