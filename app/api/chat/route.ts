import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { processMessage, streamMessage } from "@/lib/chatbot/engine";
import {
  clearConversationHistory,
  getConversationHistory,
} from "@/lib/chatbot/memory";
import { checkChatRateLimit } from "@/lib/redis/rateLimit";
import { extractTraceId, runWithTrace } from "@/lib/observability/tracing";
import { logger } from "@/lib/observability/logger";

const chatRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Message is required")
    .max(1000, "Message must be 1000 characters or fewer"),
  sessionId: z.string().trim().max(64).optional(),
  stream: z.boolean().optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "bot", "assistant"]),
        content: z.string().max(4000),
      })
    )
    .max(20)
    .optional(),
});

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sessionId = req.nextUrl.searchParams.get("sessionId") || "default";
  const history = await getConversationHistory(session.user.id, sessionId);
  return NextResponse.json({ history });
}

export async function DELETE(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sessionId = req.nextUrl.searchParams.get("sessionId") || "default";
  await clearConversationHistory(session.user.id, sessionId);
  return NextResponse.json({ cleared: true });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;
  const traceId = extractTraceId(req.headers);

  return runWithTrace({ traceId, userId, route: "/api/chat" }, async () => {
    const rateLimit = await checkChatRateLimit(userId);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: "Too many messages. Please wait a moment." },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateLimit.resetInSeconds),
            "x-request-id": traceId,
          },
        }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON body" },
        { status: 400 }
      );
    }

    const parsed = chatRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid chat request",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { message, sessionId, stream, history } = parsed.data;
    const wantsStream =
      stream === true ||
      req.headers.get("accept")?.includes("text/event-stream") === true;

    if (!wantsStream) {
      try {
        const response = await processMessage(
          message,
          history || [],
          userId,
          sessionId
        );
        return NextResponse.json(
          { response },
          { headers: { "x-request-id": traceId } }
        );
      } catch (error) {
        logger.error("Chat request failed", { error });
        return NextResponse.json(
          { error: "Failed to process chat request" },
          { status: 500 }
        );
      }
    }

    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      async start(controller) {
        try {
          for await (const event of streamMessage({
            message,
            history: history || [],
            userId,
            sessionId,
          })) {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
            );
          }
        } catch (error) {
          logger.error("Chat stream failed", { error });
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                type: "error",
                message: "Stream interrupted. Please try again.",
              })}\n\n`
            )
          );
        } finally {
          controller.close();
        }
      },
    });

    return new NextResponse(readable, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "x-request-id": traceId,
      },
    });
  });
}
