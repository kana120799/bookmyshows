/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";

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

jest.mock("@/lib/redis/rateLimit", () => ({
  checkChatRateLimit: jest.fn(),
}));

jest.mock("@/lib/chatbot/memory", () => ({
  getConversationHistory: jest.fn(),
  appendConversationTurns: jest.fn(),
  clearConversationHistory: jest.fn(),
}));

jest.mock("@/lib/chatbot/engine", () => ({
  processMessage: jest.fn(),
  streamMessage: jest.fn(),
}));

jest.mock("@/lib/chatbot/tools", () => ({
  findMovies: jest.fn(),
  findShows: jest.fn(),
  findCinemas: jest.fn(),
  findBookings: jest.fn(),
}));

jest.mock("@/lib/chatbot/rag", () => ({
  searchKnowledgeBase: jest.fn(),
}));

import { auth } from "@/auth";
import { checkChatRateLimit } from "@/lib/redis/rateLimit";
import {
  clearConversationHistory,
  getConversationHistory,
} from "@/lib/chatbot/memory";
import { processMessage, streamMessage } from "@/lib/chatbot/engine";
import { findBookings } from "@/lib/chatbot/tools";
import { createAgentTools } from "@/lib/chatbot/agentTools";
import { DELETE as chatDelete, GET as chatGet, POST as chatPost } from "@/app/api/chat/route";

describe("AI Agent API, Authorization & Tool Validation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (checkChatRateLimit as jest.Mock).mockResolvedValue({
      allowed: true,
      remaining: 19,
      resetInSeconds: 60,
    });
  });

  it("rejects unauthenticated requests with 401", async () => {
    (auth as jest.Mock).mockResolvedValue(null);

    const req = new NextRequest("http://localhost/api/chat", {
      method: "POST",
      body: JSON.stringify({ message: "Hi" }),
    });
    const res = await chatPost(req);
    expect(res.status).toBe(401);
  });

  it("validates request payload with Zod and returns 400 on empty message", async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: "user-1" } });

    const req = new NextRequest("http://localhost/api/chat", {
      method: "POST",
      body: JSON.stringify({ message: "   " }),
    });
    const res = await chatPost(req);
    expect(res.status).toBe(400);
  });

  it("enforces chat rate limit with 429 and Retry-After header", async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: "user-1" } });
    (checkChatRateLimit as jest.Mock).mockResolvedValue({
      allowed: false,
      remaining: 0,
      resetInSeconds: 42,
    });

    const req = new NextRequest("http://localhost/api/chat", {
      method: "POST",
      body: JSON.stringify({ message: "List movies" }),
    });
    const res = await chatPost(req);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("42");
  });

  it("ignores client-supplied userId and passes server session userId", async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: "real-user" } });
    (processMessage as jest.Mock).mockResolvedValue("Here are your tickets.");

    const req = new NextRequest("http://localhost/api/chat", {
      method: "POST",
      body: JSON.stringify({
        message: "Show my bookings",
        userId: "attacker-spoofed-id",
      }),
    });
    const res = await chatPost(req);
    expect(res.status).toBe(200);
    expect(processMessage).toHaveBeenCalledWith(
      "Show my bookings",
      [],
      "real-user",
      undefined
    );
  });

  it("streams SSE tokens when stream=true", async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: "user-1" } });
    (streamMessage as jest.Mock).mockImplementation(async function* () {
      yield { type: "status", text: "Searching movies..." };
      yield { type: "token", text: "Hello " };
      yield { type: "token", text: "world!" };
      yield { type: "done", fullText: "Hello world!" };
    });

    const req = new NextRequest("http://localhost/api/chat", {
      method: "POST",
      body: JSON.stringify({ message: "Suggest a movie", stream: true }),
    });
    const res = await chatPost(req);

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/event-stream");
    const text = await res.text();
    expect(text).toContain('"type":"status"');
    expect(text).toContain('"text":"Hello "');
    expect(text).toContain('"type":"done"');
  });

  it("reads and clears persisted Redis conversation memory", async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: "user-1" } });
    (getConversationHistory as jest.Mock).mockResolvedValue([
      { role: "user", content: "Hi" },
    ]);

    const getRes = await chatGet(new NextRequest("http://localhost/api/chat?sessionId=s1"));
    expect(getRes.status).toBe(200);
    expect(getConversationHistory).toHaveBeenCalledWith("user-1", "s1");

    const delRes = await chatDelete(new NextRequest("http://localhost/api/chat?sessionId=s1"));
    expect(delRes.status).toBe(200);
    expect(clearConversationHistory).toHaveBeenCalledWith("user-1", "s1");
  });

  it("enforces server-side userId closure and Zod validation in get_my_bookings tool", async () => {
    const anonTools = createAgentTools(undefined);
    const anonBookingsTool = anonTools.find((t) => t.name === "get_my_bookings")!;
    const anonOutput = await anonBookingsTool.invoke({ status: "CONFIRMED" });
    expect(anonOutput).toContain("AUTH_REQUIRED");
    expect(findBookings).not.toHaveBeenCalled();

    (findBookings as jest.Mock).mockResolvedValue("[]");
    const userTools = createAgentTools("session-user-99");
    const userBookingsTool = userTools.find((t) => t.name === "get_my_bookings")!;
    await userBookingsTool.invoke({ status: "CONFIRMED", count: 3 });

    expect(findBookings).toHaveBeenCalledWith("session-user-99", {
      status: "CONFIRMED",
      count: 3,
    });

    // Zod schema rejects out-of-range count
    await expect(userBookingsTool.invoke({ count: 50 })).rejects.toThrow();
  });
});
