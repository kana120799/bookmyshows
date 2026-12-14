import { getMoviesWithRegionShows } from "@/controllers/movieController";
import { handleError } from "@/middleware/errorHandler";
import { NextRequest, NextResponse } from "next/server";

export const GET = handleError(async (req: NextRequest) => {
  const { searchParams } = new URL(req.url);
  const city = searchParams.get("city")?.trim() || undefined;

  try {
    return await getMoviesWithRegionShows(city);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.startsWith("No movies with shows found")
    ) {
      return NextResponse.json({ data: [] }, { status: 200 });
    }
    throw error;
  }
});
