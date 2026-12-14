import { tool, type StructuredToolInterface } from "@langchain/core/tools";
import { z } from "zod";
import {
  findBookings,
  findCinemas,
  findMovies,
  findShows,
} from "./tools";
import { searchKnowledgeBase } from "./rag";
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
      runInstrumented("search_movies", () => findMovies(input)),
    {
      name: "search_movies",
      description:
        "Search available movies by title, genre, language, minimum rating, or actor.",
      schema: z.object({
        title: z.string().trim().optional(),
        genre: z.string().trim().optional(),
        language: z.string().trim().optional(),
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

  return [
    searchMoviesTool,
    searchShowtimesTool,
    searchCinemasTool,
    getMyBookingsTool,
    searchPoliciesTool,
  ];
}
