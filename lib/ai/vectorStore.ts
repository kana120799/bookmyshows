import { randomUUID } from "node:crypto";
import { TaskType } from "@google/generative-ai";
import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/observability/logger";

export interface PolicyDocSeed {
  slug: string;
  title: string;
  category: string;
  content: string;
}

export const POLICY_DOCUMENTS: PolicyDocSeed[] = [
  {
    slug: "how-to-book",
    title: "How to book a ticket",
    category: "faq",
    content:
      "Select a city (e.g., Mumbai, Delhi, Bangalore), choose a movie, pick a cinema and showtime, select up to 3 seats (held for 10 minutes), and pay via Stripe Checkout.",
  },
  {
    slug: "booking-status",
    title: "Booking statuses",
    category: "faq",
    content:
      "PENDING means seats are reserved awaiting payment. CONFIRMED means payment succeeded and tickets are issued. CANCELED means aborted, failed, or refunded. EXPIRED means the checkout session timed out.",
  },
  {
    slug: "cancellation-refunds",
    title: "Cancellation and refunds",
    category: "policy",
    content:
      "Confirmed bookings can be cancelled for a full Stripe refund up to 2 hours before the show start time from the My Bookings page. Cancellations are not permitted within 2 hours of showtime.",
  },
  {
    slug: "age-limit",
    title: "Age limits and certification",
    category: "policy",
    content:
      "Children aged 3 years and above require a separate ticket. Movies rated 'A' are strictly restricted to viewers 18 years and older.",
  },
  {
    slug: "seat-types",
    title: "Seat tiers and pricing",
    category: "info",
    content:
      "Shows offer Regular (budget-friendly), Premium (balanced middle-row viewing angle), and VIP (recliner seating) tiers. A 15% convenience fee applies at checkout.",
  },
];

export interface HybridMovieResult {
  id: string;
  title: string;
  description: string;
  genre: string[];
  language: string;
  rating: number | null;
  Actors: string[];
  Director: string[];
  score: number;
  sources: Array<"vector" | "lexical">;
}

export interface HybridSearchParams {
  query: string;
  language?: string;
  genre?: string;
  city?: string;
  minRating?: number;
  limit?: number;
}

function getEmbeddingsClient(taskType: TaskType) {
  const apiKey = process.env.GOOGLE_AI_KEY;
  if (!apiKey) {
    throw new Error("GOOGLE_AI_KEY is missing");
  }

  return new GoogleGenerativeAIEmbeddings({
    model: "models/text-embedding-004",
    apiKey,
    taskType,
  });
}

export function toPgVectorLiteral(values: number[]): string {
  const sanitized = values.map((v) => {
    if (!Number.isFinite(v)) {
      throw new Error("Invalid non-finite embedding value");
    }
    return Number(v.toFixed(6));
  });
  return `[${sanitized.join(",")}]`;
}

export function reciprocalRankFusion<T extends { id: string }>(
  rankedLists: T[][],
  k = 60
): Array<{ item: T; score: number; sources: number[] }> {
  const fused = new Map<
    string,
    { item: T; score: number; sources: number[] }
  >();

  rankedLists.forEach((list, listIdx) => {
    list.forEach((item, rank) => {
      const rrfScore = 1 / (k + rank + 1);
      const existing = fused.get(item.id);
      if (existing) {
        existing.score += rrfScore;
        existing.sources.push(listIdx);
      } else {
        fused.set(item.id, {
          item,
          score: rrfScore,
          sources: [listIdx],
        });
      }
    });
  });

  return Array.from(fused.values()).sort((a, b) => b.score - a.score);
}

export async function ensurePgVectorSetup(): Promise<void> {
  await prisma.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS vector;`);
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS movie_embedding_cosine_idx ON "MovieEmbedding" USING hnsw (embedding vector_cosine_ops);`
  );
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS knowledge_doc_cosine_idx ON "KnowledgeDocument" USING hnsw (embedding vector_cosine_ops);`
  );
}

export async function upsertMovieEmbedding(movieId: string): Promise<boolean> {
  const movie = await prisma.movie.findUnique({ where: { id: movieId } });
  if (!movie) return false;

  const content = [
    `Title: ${movie.title}`,
    `Genres: ${movie.genre.join(", ")}`,
    `Language: ${movie.language}`,
    `Actors: ${movie.Actors.join(", ")}`,
    `Director: ${movie.Director.join(", ")}`,
    `Rating: ${movie.rating ?? "N/A"}`,
    `Description: ${movie.description}`,
  ].join("\n");

  const client = getEmbeddingsClient(TaskType.RETRIEVAL_DOCUMENT);
  const vector = await client.embedQuery(content);
  const literal = toPgVectorLiteral(vector);

  await prisma.$executeRaw(
    Prisma.sql`
      INSERT INTO "MovieEmbedding" ("id", "movieId", "content", "embedding", "updatedAt")
      VALUES (${randomUUID()}, ${movie.id}, ${content}, ${literal}::vector, NOW())
      ON CONFLICT ("movieId")
      DO UPDATE SET
        "content" = EXCLUDED."content",
        "embedding" = EXCLUDED."embedding",
        "updatedAt" = NOW()
    `
  );
  return true;
}

export async function seedPolicyKnowledgeBase(): Promise<number> {
  const client = getEmbeddingsClient(TaskType.RETRIEVAL_DOCUMENT);
  const vectors = await client.embedDocuments(
    POLICY_DOCUMENTS.map((d) => `${d.title}\n${d.content}`)
  );

  for (let i = 0; i < POLICY_DOCUMENTS.length; i++) {
    const doc = POLICY_DOCUMENTS[i];
    const literal = toPgVectorLiteral(vectors[i]);
    await prisma.$executeRaw(
      Prisma.sql`
        INSERT INTO "KnowledgeDocument" ("id", "slug", "title", "category", "content", "embedding", "updatedAt")
        VALUES (${randomUUID()}, ${doc.slug}, ${doc.title}, ${doc.category}, ${doc.content}, ${literal}::vector, NOW())
        ON CONFLICT ("slug")
        DO UPDATE SET
          "title" = EXCLUDED."title",
          "category" = EXCLUDED."category",
          "content" = EXCLUDED."content",
          "embedding" = EXCLUDED."embedding",
          "updatedAt" = NOW()
      `
    );
  }

  return POLICY_DOCUMENTS.length;
}

async function runDenseMovieSearch(
  params: HybridSearchParams,
  candidateLimit: number
) {
  if (!process.env.GOOGLE_AI_KEY || !params.query.trim()) {
    return [];
  }

  try {
    const client = getEmbeddingsClient(TaskType.RETRIEVAL_QUERY);
    const queryVec = await client.embedQuery(params.query);
    const literal = toPgVectorLiteral(queryVec);

    const conditions: Prisma.Sql[] = [Prisma.sql`1 = 1`];
    if (params.language) {
      conditions.push(
        Prisma.sql`LOWER(m."language") = LOWER(${params.language})`
      );
    }
    if (params.genre) {
      conditions.push(Prisma.sql`${params.genre} = ANY(m."genre")`);
    }
    if (typeof params.minRating === "number") {
      conditions.push(Prisma.sql`COALESCE(m."rating", 0) >= ${params.minRating}`);
    }
    if (params.city) {
      conditions.push(
        Prisma.sql`EXISTS (
          SELECT 1
          FROM "Show" s
          JOIN "CinemaHall" ch ON ch."id" = s."cinemaHallId"
          JOIN "Cinema" c ON c."id" = ch."cinemaId"
          JOIN "Address" a ON a."id" = c."addressId"
          WHERE s."movieId" = m."id"
            AND s."startTime" >= NOW()
            AND LOWER(a."city") LIKE LOWER(${`%${params.city}%`})
        )`
      );
    }

    const whereClause = Prisma.join(conditions, " AND ");
    return await prisma.$queryRaw<
      Array<{
        id: string;
        title: string;
        description: string;
        genre: string[];
        language: string;
        rating: number | null;
        Actors: string[];
        Director: string[];
      }>
    >(
      Prisma.sql`
        SELECT m."id", m."title", m."description", m."genre", m."language", m."rating", m."Actors", m."Director"
        FROM "MovieEmbedding" me
        JOIN "Movie" m ON m."id" = me."movieId"
        WHERE ${whereClause}
        ORDER BY me."embedding" <=> ${literal}::vector ASC
        LIMIT ${candidateLimit}
      `
    );
  } catch (error) {
    logger.warn("pgvector movie search fell back to lexical", { error });
    return [];
  }
}

async function runLexicalMovieSearch(
  params: HybridSearchParams,
  candidateLimit: number
) {
  const terms = params.query
    .trim()
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .slice(0, 5);

  const where: Prisma.MovieWhereInput = {
    ...(params.language
      ? { language: { equals: params.language, mode: "insensitive" } }
      : {}),
    ...(params.genre ? { genre: { hasSome: [params.genre] } } : {}),
    ...(typeof params.minRating === "number"
      ? { rating: { gte: params.minRating } }
      : {}),
    ...(params.city
      ? {
          shows: {
            some: {
              startTime: { gte: new Date() },
              cinemaHall: {
                cinema: {
                  address: {
                    city: { contains: params.city, mode: "insensitive" },
                  },
                },
              },
            },
          },
        }
      : {}),
    ...(terms.length > 0
      ? {
          OR: terms.flatMap((term) => [
            { title: { contains: term, mode: "insensitive" } },
            { description: { contains: term, mode: "insensitive" } },
            { genre: { hasSome: [term] } },
          ]),
        }
      : {}),
  };

  return prisma.movie.findMany({
    where,
    orderBy: [{ rating: "desc" }, { releaseDate: "desc" }],
    take: candidateLimit,
    select: {
      id: true,
      title: true,
      description: true,
      genre: true,
      language: true,
      rating: true,
      Actors: true,
      Director: true,
    },
  });
}

export async function hybridMovieSearch(
  params: HybridSearchParams
): Promise<{ results: HybridMovieResult[]; strategy: "hybrid" | "lexical" }> {
  const limit = Math.min(Math.max(params.limit ?? 5, 1), 20);
  const candidateLimit = Math.max(limit * 3, 12);

  const [vectorHits, lexicalHits] = await Promise.all([
    runDenseMovieSearch(params, candidateLimit),
    runLexicalMovieSearch(params, candidateLimit),
  ]);

  const fused = reciprocalRankFusion([vectorHits, lexicalHits]).slice(0, limit);
  const strategy = vectorHits.length > 0 ? "hybrid" : "lexical";

  return {
    strategy,
    results: fused.map(({ item, score, sources }) => ({
      ...item,
      score: Number(score.toFixed(5)),
      sources: sources.map((idx) => (idx === 0 ? "vector" : "lexical")),
    })),
  };
}

export async function searchKnowledgeDocuments(
  query: string,
  limit = 3
): Promise<string> {
  if (process.env.GOOGLE_AI_KEY && query.trim()) {
    try {
      const client = getEmbeddingsClient(TaskType.RETRIEVAL_QUERY);
      const queryVec = await client.embedQuery(query);
      const literal = toPgVectorLiteral(queryVec);

      const docs = await prisma.$queryRaw<
        Array<{ title: string; category: string; content: string }>
      >(
        Prisma.sql`
          SELECT "title", "category", "content"
          FROM "KnowledgeDocument"
          ORDER BY "embedding" <=> ${literal}::vector ASC
          LIMIT ${limit}
        `
      );

      if (docs.length > 0) {
        return docs
          .map((d) => `[${d.category.toUpperCase()}] ${d.title}\n${d.content}`)
          .join("\n\n");
      }
    } catch (error) {
      logger.warn("pgvector knowledge search fell back to keyword match", {
        error,
      });
    }
  }

  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  const scored = POLICY_DOCUMENTS.map((doc) => {
    const haystack = `${doc.title} ${doc.content}`.toLowerCase();
    const hits = terms.reduce(
      (acc, term) => (haystack.includes(term) ? acc + 1 : acc),
      0
    );
    return { doc, hits };
  })
    .sort((a, b) => b.hits - a.hits)
    .slice(0, limit);

  return scored
    .map(
      ({ doc }) =>
        `[${doc.category.toUpperCase()}] ${doc.title}\n${doc.content}`
    )
    .join("\n\n");
}
