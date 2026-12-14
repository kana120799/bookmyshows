import { Worker, type Job } from "bullmq";
import { prisma } from "@/lib/prisma";
import { createRedisConnection } from "@/utils/redisClient";
import { AI_INDEXING_QUEUE, type AiIndexingJobData } from "@/lib/queues/queues";
import {
  ensurePgVectorSetup,
  seedPolicyKnowledgeBase,
  upsertMovieEmbedding,
} from "@/lib/ai/vectorStore";
import { bullmqJobsCounter } from "@/lib/metrics";
import { logger } from "@/lib/observability/logger";

async function processAiIndexing(job: Job<AiIndexingJobData>) {
  await ensurePgVectorSetup();

  if (job.data.kind === "movie" && job.data.movieId) {
    await upsertMovieEmbedding(job.data.movieId);
    return;
  }

  if (job.data.kind === "bulk-sync") {
    await seedPolicyKnowledgeBase();
    const movies = await prisma.movie.findMany({ select: { id: true } });
    for (const movie of movies) {
      await upsertMovieEmbedding(movie.id);
    }
  }
}

export function startAiIndexingWorker(): Worker<AiIndexingJobData> {
  const worker = new Worker<AiIndexingJobData>(
    AI_INDEXING_QUEUE,
    processAiIndexing,
    {
      connection: createRedisConnection({ forBullMQ: true }),
      concurrency: 2,
    }
  );

  worker.on("completed", () => {
    bullmqJobsCounter.inc({ queue: AI_INDEXING_QUEUE, status: "completed" });
  });

  worker.on("failed", (job, err) => {
    bullmqJobsCounter.inc({ queue: AI_INDEXING_QUEUE, status: "failed" });
    logger.error("AI indexing job failed", { jobId: job?.id, error: err });
  });

  return worker;
}
