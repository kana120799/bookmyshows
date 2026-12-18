import "dotenv/config";
import { prisma } from "../lib/prisma";

async function main() {
  await prisma.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS vector;`);

  await prisma.$executeRawUnsafe(`
    DO $$ BEGIN
      CREATE TYPE "OutboxStatus" AS ENUM ('PENDING', 'PROCESSING', 'PUBLISHED', 'FAILED');
    EXCEPTION
      WHEN duplicate_object THEN null;
    END $$;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "OutboxEvent" (
      "id" TEXT NOT NULL,
      "eventType" TEXT NOT NULL,
      "aggregateId" TEXT NOT NULL,
      "payload" JSONB NOT NULL,
      "status" "OutboxStatus" NOT NULL DEFAULT 'PENDING',
      "attempts" INTEGER NOT NULL DEFAULT 0,
      "lastError" TEXT,
      "publishedAt" TIMESTAMP(3),
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "OutboxEvent_pkey" PRIMARY KEY ("id")
    );
  `);

  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "OutboxEvent_status_createdAt_idx"
    ON "OutboxEvent"("status", "createdAt");
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "OutboxEvent_aggregateId_idx"
    ON "OutboxEvent"("aggregateId");
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "MovieEmbedding" (
      "id" TEXT NOT NULL,
      "movieId" TEXT NOT NULL,
      "content" TEXT NOT NULL,
      "embedding" vector(768) NOT NULL,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "MovieEmbedding_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "MovieEmbedding_movieId_key" UNIQUE ("movieId"),
      CONSTRAINT "MovieEmbedding_movieId_fkey" FOREIGN KEY ("movieId") REFERENCES "Movie"("id") ON DELETE CASCADE ON UPDATE CASCADE
    );
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "KnowledgeDocument" (
      "id" TEXT NOT NULL,
      "slug" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "category" TEXT NOT NULL,
      "content" TEXT NOT NULL,
      "embedding" vector(768) NOT NULL,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "KnowledgeDocument_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "KnowledgeDocument_slug_key" UNIQUE ("slug")
    );
  `);

  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "movie_embedding_cosine_idx"
    ON "MovieEmbedding" USING hnsw ("embedding" vector_cosine_ops);
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "knowledge_doc_cosine_idx"
    ON "KnowledgeDocument" USING hnsw ("embedding" vector_cosine_ops);
  `);

  const [movies, outboxCount, movieEmbCount, knowledgeCount] = await Promise.all([
    prisma.movie.count(),
    prisma.outboxEvent.count(),
    prisma.$queryRawUnsafe<Array<{ count: bigint }>>(
      `SELECT COUNT(*) AS count FROM "MovieEmbedding"`
    ),
    prisma.$queryRawUnsafe<Array<{ count: bigint }>>(
      `SELECT COUNT(*) AS count FROM "KnowledgeDocument"`
    ),
  ]);

  console.log({
    moviesPreserved: movies,
    outboxCount,
    movieEmbeddings: Number(movieEmbCount[0]?.count ?? 0),
    knowledgeDocs: Number(knowledgeCount[0]?.count ?? 0),
  });
}

main()
  .catch((err) => {
    console.error("Failed to apply additive schema:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
