import { tool, type StructuredToolInterface } from "@langchain/core/tools";
import { z } from "zod";
import {
  findBookings,
  findCinemas,
  findMovies,
  findShows,
} from "./tools";
import { searchKnowledgeBase } from "./rag";
import { hybridMovieSearch } from "@/lib/ai/vectorStore";
import { adviseShowSeats } from "@/lib/ai/seatAdvisor";
import { llmToolCallsCounter } from "@/lib/metrics";
import { logger } from "@/lib/observability/logger";

async function runInstrumented<T>(
  toolName: string,
  fn: () => Promise<T>
): Promise<T> {
  try {
    const result = await fn();
    llmToolCallsCounter.inc({ tool: toolName, status: "success" });
    return result;
  } catch (error) {
    llmToolCallsCounter.inc({ tool: toolName, status: "error" });
    logger.error("Agent tool execution failed", { tool: toolName, error });
    throw error;
  }
}

export function createAgentTools(userId?: string): StructuredToolInterface[] {
  const searchMoviesTool = tool(
    async (input) =>
      runInstrumented("search_movies", async () => {
        if (input.semanticQuery) {
          const hybrid = await hybridMovieSearch({
            query: input.semanticQuery,
            genre: input.genre,
            language: input.language,
            minRating: input.minRating,
            city: input.city,
          });
          if (hybrid.results.length > 0) {
            return JSON.stringify(hybrid, null, 2);
          }
        }
        return findMovies(input);
      }),
    {
      name: "search_movies",
      description:
        "Search movies by exact title/filters OR by mood, plot, or vibe using semanticQuery (hybrid pgvector + SQL search).",
      schema: z.object({
        semanticQuery: z.string().trim().optional(),
        title: z.string().trim().optional(),
        genre: z.string().trim().optional(),
        language: z.string().trim().optional(),
        city: z.string().trim().optional(),
        minRating: z.number().min(0).max(10).optional(),
        actor: z.string().trim().optional(),
      }),
    }
  );

  const searchShowtimesTool = tool(
    async ({ movieTitle, city }) =>
      runInstrumented("search_showtimes", () => findShows(movieTitle, city)),
    {
      name: "search_showtimes",
      description:
        "Find upcoming showtimes, cinema locations, and available seat counts/prices for a movie, optionally filtered by city.",
      schema: z.object({
        movieTitle: z.string().trim().min(1),
        city: z.string().trim().optional(),
      }),
    }
  );

  const searchCinemasTool = tool(
    async (input) =>
      runInstrumented("search_cinemas", () => findCinemas(input)),
    {
      name: "search_cinemas",
      description:
        "Find cinemas by city, cinema chain name (e.g., INOX, PVR), street/location, or minimum hall seat capacity.",
      schema: z.object({
        city: z.string().trim().optional(),
        name: z.string().trim().optional(),
        minSeats: z.number().int().positive().optional(),
        location: z.string().trim().optional(),
      }),
    }
  );

  const getMyBookingsTool = tool(
    async (input) =>
      runInstrumented("get_my_bookings", async () => {
        if (!userId) {
          return "AUTH_REQUIRED: User must sign in to view booking history.";
        }
        return findBookings(userId, input);
      }),
    {
      name: "get_my_bookings",
      description:
        "Retrieve the currently authenticated user's ticket bookings and seat details.",
      schema: z.object({
        status: z
          .enum(["CONFIRMED", "CANCELED", "PENDING", "EXPIRED"])
          .optional(),
        count: z.number().int().min(1).max(10).optional(),
      }),
    }
  );

  const searchPoliciesTool = tool(
    async ({ query }) =>
      runInstrumented("search_policies", () => searchKnowledgeBase(query)),
    {
      name: "search_policies",
      description:
        "Look up ticket booking steps, cancellation and refund policies, age limits, and seat types.",
      schema: z.object({
        query: z.string().trim().min(1),
      }),
    }
  );

  const recommendSeatsTool = tool(
    async ({ showId, ...prefs }) =>
      runInstrumented("recommend_best_seats", async () => {
        const res = await adviseShowSeats(showId, prefs);
        return JSON.stringify(res, null, 2);
      }),
    {
      name: "recommend_best_seats",
      description:
        "Recommend the best available contiguous seats for a specific showId based on ticket count (1-3), optional max budget per seat, and tier preference.",
      schema: z.object({
        showId: z.string().trim().min(1),
        count: z.number().int().min(1).max(3).default(2),
        maxBudgetPerSeat: z.number().positive().optional(),
        preferredTier: z.enum(["REGULAR", "PREMIUM", "VIP"]).optional(),
      }),
    }
  );

  return [
    searchMoviesTool,
    searchShowtimesTool,
    searchCinemasTool,
    getMyBookingsTool,
    searchPoliciesTool,
    recommendSeatsTool,
  ];
}
