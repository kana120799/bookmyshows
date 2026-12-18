/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";

jest.mock("@langchain/google-genai", () => ({
  GoogleGenerativeAIEmbeddings: jest.fn().mockImplementation(() => ({
    embedQuery: jest.fn().mockRejectedValue(new Error("Offline test mode")),
    embedDocuments: jest.fn().mockRejectedValue(new Error("Offline test mode")),
  })),
  ChatGoogleGenerativeAI: jest.fn(),
}));

jest.mock("@/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    showSeat: { findMany: jest.fn() },
    movie: { findMany: jest.fn() },
    $queryRaw: jest.fn(),
  },
}));

jest.mock("@/lib/queues/queues", () => ({
  enqueueBulkAiSync: jest.fn(),
}));

jest.mock("@/lib/redis/rateLimit", () => ({
  checkChatRateLimit: jest.fn().mockResolvedValue({
    allowed: true,
    remaining: 19,
    resetInSeconds: 60,
  }),
}));

jest.mock("@/lib/chatbot/tools", () => ({
  findMovies: jest.fn(),
  findShows: jest.fn(),
  findCinemas: jest.fn(),
  findBookings: jest.fn().mockResolvedValue("[]"),
}));

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { enqueueBulkAiSync } from "@/lib/queues/queues";
import { findBookings } from "@/lib/chatbot/tools";
import { createAgentTools } from "@/lib/chatbot/agentTools";
import {
  adviseShowSeats,
  recommendBestSeats,
  type SeatCandidate,
} from "@/lib/ai/seatAdvisor";
import { hybridMovieSearch } from "@/lib/ai/vectorStore";
import {
  evaluateHybridFusionCases,
  evaluateSeatAdvisorCases,
} from "@/lib/ai/eval";
import { POST as advisePost } from "@/app/api/seats/[id]/advise/route";
import { GET as searchGet } from "@/app/api/movie/search/route";
import { POST as reindexPost } from "@/app/api/admin/ai/reindex/route";
import { POST as chatPost } from "@/app/api/chat/route";

describe("Phase 5: Advanced AI, Hybrid Search, Seat Advisor & Security", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("recommends contiguous center seats and excludes reserved seats", () => {
    const seats: SeatCandidate[] = [
      { id: "1", row: "A", column: "C1", type: "REGULAR", price: 150, status: "AVAILABLE", isReserved: false },
      { id: "2", row: "A", column: "C2", type: "REGULAR", price: 150, status: "AVAILABLE", isReserved: false },
      { id: "3", row: "B", column: "C1", type: "PREMIUM", price: 250, status: "AVAILABLE", isReserved: false },
      { id: "4", row: "B", column: "C2", type: "PREMIUM", price: 250, status: "RESERVED", isReserved: true },
      { id: "5", row: "B", column: "C3", type: "PREMIUM", price: 250, status: "AVAILABLE", isReserved: false },
      { id: "6", row: "C", column: "C1", type: "VIP", price: 450, status: "AVAILABLE", isReserved: false },
      { id: "7", row: "C", column: "C2", type: "VIP", price: 450, status: "AVAILABLE", isReserved: false },
    ];

    const res = recommendBestSeats(seats, {
      count: 2,
      preferredTier: "VIP",
    });

    expect(res.best?.seatIds).toEqual(["6", "7"]);
    expect(res.best?.tier).toBe("VIP");
    expect(res.best?.adjacent).toBe(true);
    expect(res.best?.totalPrice).toBe(900);
  });

  it("validates Smart Seat Advisor endpoint inputs with Zod", async () => {
    (prisma.showSeat.findMany as jest.Mock).mockResolvedValue([
      { id: "s1", row: "A", column: "C1", type: "REGULAR", price: 150, status: "AVAILABLE", isReserved: false },
    ]);

    const badReq = new NextRequest("http://localhost/api/seats/show-1/advise", {
      method: "POST",
      body: JSON.stringify({ count: 6 }),
    });
    const badRes = await advisePost(badReq, {
      params: Promise.resolve({ id: "show-1" }),
    });
    expect(badRes.status).toBe(400);

    const goodReq = new NextRequest("http://localhost/api/seats/show-1/advise", {
      method: "POST",
      body: JSON.stringify({ count: 1 }),
    });
    const goodRes = await advisePost(goodReq, {
      params: Promise.resolve({ id: "show-1" }),
    });
    expect(goodRes.status).toBe(200);
    const body = await goodRes.json();
    expect(body.recommendation.seatIds).toEqual(["s1"]);
  });

  it("gracefully falls back to lexical search in hybridMovieSearch when pgvector is unavailable", async () => {
    (prisma.movie.findMany as jest.Mock).mockResolvedValue([
      {
        id: "m1",
        title: "Inception",
        description: "Dream heist",
        genre: ["Sci-Fi"],
        language: "English",
        rating: 8.8,
        Actors: ["Leonardo DiCaprio"],
        Director: ["Christopher Nolan"],
      },
    ]);

    const result = await hybridMovieSearch({ query: "dream heist" });
    expect(result.strategy).toBe("lexical");
    expect(result.results[0]?.title).toBe("Inception");
  });

  it("validates GET /api/movie/search query parameters", async () => {
    const emptyReq = new NextRequest("http://localhost/api/movie/search?q=");
    const emptyRes = await searchGet(emptyReq, {
      params: Promise.resolve({} as never),
    });
    expect(emptyRes.status).toBe(400);
  });

  it("passes deterministic AI evaluation benchmarks", () => {
    const seatEval = evaluateSeatAdvisorCases();
    const rrfEval = evaluateHybridFusionCases();

    expect(seatEval.passRate).toBe(1);
    expect(rrfEval.passRate).toBe(1);
  });

  it("blocks prompt-injected userId override in get_my_bookings tool", async () => {
    const tools = createAgentTools("auth-user-1");
    const bookingsTool = tools.find((t) => t.name === "get_my_bookings")!;

    await bookingsTool.invoke({
      status: "CONFIRMED",
      // Attempted injection via extra field
      userId: "victim-admin-999",
    } as Record<string, unknown>);

    expect(findBookings).toHaveBeenCalledWith("auth-user-1", {
      status: "CONFIRMED",
    });
  });

  it("rejects oversized chat prompts (>1000 chars) and non-admin AI reindex requests", async () => {
    (auth as jest.Mock).mockResolvedValue({
      user: { id: "cust-1", role: "CUSTOMER" },
    });

    const longPromptReq = new NextRequest("http://localhost/api/chat", {
      method: "POST",
      body: JSON.stringify({ message: "a".repeat(1200) }),
    });
    const chatRes = await chatPost(longPromptReq);
    expect(chatRes.status).toBe(400);

    const reindexRes = await reindexPost();
    expect(reindexRes.status).toBe(403);
    expect(enqueueBulkAiSync).not.toHaveBeenCalled();

    (auth as jest.Mock).mockResolvedValue({
      user: { id: "admin-1", role: "ADMIN" },
    });
    const adminRes = await reindexPost();
    expect(adminRes.status).toBe(202);
    expect(enqueueBulkAiSync).toHaveBeenCalled();
  });

  it("adviseShowSeats returns helpful message when no seats are available", async () => {
    (prisma.showSeat.findMany as jest.Mock).mockResolvedValue([]);
    const res = await adviseShowSeats("show-empty", { count: 2 });
    expect(res.recommendation).toBeNull();
    expect(res.explanation).toContain("Not enough available seats");
  });
});
