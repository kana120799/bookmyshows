import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hybridMovieSearch } from "@/lib/ai/vectorStore";
import { handleError } from "@/middleware/errorHandler";

const searchQuerySchema = z.object({
  q: z.string().trim().min(1).max(200),
  language: z.string().trim().max(40).optional(),
  genre: z.string().trim().max(40).optional(),
  city: z.string().trim().max(60).optional(),
  minRating: z.coerce.number().min(0).max(10).optional(),
  limit: z.coerce.number().int().min(1).max(20).optional(),
});

export const GET = handleError(async (req: NextRequest) => {
  const { searchParams } = new URL(req.url);
  const parsed = searchQuerySchema.safeParse({
    q: searchParams.get("q") ?? "",
    language: searchParams.get("language") || undefined,
    genre: searchParams.get("genre") || undefined,
    city: searchParams.get("city") || undefined,
    minRating: searchParams.get("minRating") || undefined,
    limit: searchParams.get("limit") || undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid search query", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { q, ...filters } = parsed.data;
  const result = await hybridMovieSearch({ query: q, ...filters });
  return NextResponse.json(result, { status: 200 });
});
