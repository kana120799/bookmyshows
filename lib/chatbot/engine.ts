import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import {
  AIMessage,
  type AIMessageChunk,
  type BaseMessage,
  HumanMessage,
  SystemMessage,
  ToolMessage,
} from "@langchain/core/messages";
import { createAgentTools } from "./agentTools";
import {
  appendConversationTurns,
  getConversationHistory,
} from "./memory";
import { llmRequestDuration } from "@/lib/metrics";
import { logger } from "@/lib/observability/logger";

export type ChatStreamEvent =
  | { type: "status"; text: string }
  | { type: "token"; text: string }
  | { type: "done"; fullText: string }
  | { type: "error"; message: string };

const MAX_TOOL_ROUNDS = 4;

const SYSTEM_PROMPT = `You are the Movie Assistant for a BookMyShow ticket booking app.
You ONLY help with movies, cinemas, showtimes, seat availability, ticket bookings, and booking/cancellation policies.
If the user asks about unrelated topics (weather, coding, politics, general trivia), politely decline and explain what you can help with.

Rules:
- Always use the provided tools for live database lookups (movies, showtimes, cinemas, user bookings, policies).
- Never invent movie titles, showtimes, seat counts, or prices. Quote only verified tool output.
- If a tool returns no results or AUTH_REQUIRED, explain clearly and suggest the next step.
- Format lists cleanly and concisely.`;

const TOOL_STATUS_LABELS: Record<string, string> = {
  search_movies: "Searching movies...",
  search_showtimes: "Checking showtimes and seat availability...",
  search_cinemas: "Looking up cinemas...",
  get_my_bookings: "Fetching your bookings...",
  search_policies: "Checking booking policies...",
  recommend_best_seats: "Finding the best available seats...",
};

function getModel() {
  const apiKey = process.env.GOOGLE_AI_KEY;
  if (!apiKey) {
    throw new Error("GOOGLE_AI_KEY is missing");
  }

  return new ChatGoogleGenerativeAI({
    model: "gemini-2.0-flash",
    maxOutputTokens: 700,
    apiKey,
    temperature: 0.3,
  });
}

function extractTextContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";

  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && "text" in part) {
        return String((part as { text?: unknown }).text ?? "");
      }
      return "";
    })
    .join("");
}

function toLangChainMessages(
  history: Array<{ role: string; content: string }>,
  query: string
): BaseMessage[] {
  const messages: BaseMessage[] = [new SystemMessage(SYSTEM_PROMPT)];

  for (const turn of history.slice(-12)) {
    if (!turn?.content) continue;
    if (turn.role === "user") {
      messages.push(new HumanMessage(turn.content));
    } else {
      messages.push(new AIMessage(turn.content));
    }
  }

  messages.push(new HumanMessage(query));
  return messages;
}

export async function* streamMessage(params: {
  message: string;
  history?: Array<{ role: string; content: string }>;
  userId?: string;
  sessionId?: string;
}): AsyncGenerator<ChatStreamEvent> {
  const start = performance.now();
  const { message, history = [], userId, sessionId = "default" } = params;

  try {
    const persistedHistory = userId
      ? await getConversationHistory(userId, sessionId)
      : [];
    const effectiveHistory =
      persistedHistory.length > 0 ? persistedHistory : history;

    const messages = toLangChainMessages(effectiveHistory, message);
    const tools = createAgentTools(userId);
    const toolMap = new Map(tools.map((t) => [t.name, t]));
    const boundModel = getModel().bindTools(tools);

    let finalAnswer = "";

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const stream = await boundModel.stream(messages);
      let aggregated: AIMessageChunk | undefined;
      let roundText = "";

      for await (const chunk of stream) {
        aggregated = aggregated ? aggregated.concat(chunk) : chunk;
        const hasToolChunk =
          Boolean(chunk.tool_call_chunks?.length) ||
          Boolean(chunk.tool_calls?.length);
        const text = extractTextContent(chunk.content);

        if (text && !hasToolChunk) {
          roundText += text;
          yield { type: "token", text };
        }
      }

      const toolCalls = aggregated?.tool_calls ?? [];
      if (toolCalls.length === 0) {
        finalAnswer =
          roundText || extractTextContent(aggregated?.content).trim();
        break;
      }

      const firstTool = toolCalls[0]?.name ?? "";
      yield {
        type: "status",
        text: TOOL_STATUS_LABELS[firstTool] ?? "Looking up details...",
      };

      messages.push(
        aggregated ??
          new AIMessage({
            content: "",
            tool_calls: toolCalls,
          })
      );

      const toolResults = await Promise.all(
        toolCalls.map(async (call) => {
          const toolImpl = toolMap.get(call.name);
          if (!toolImpl) {
            return new ToolMessage({
              content: `Unknown tool: ${call.name}`,
              tool_call_id: call.id ?? call.name,
              name: call.name,
            });
          }

          try {
            const output = await toolImpl.invoke(call.args);
            return new ToolMessage({
              content:
                typeof output === "string" ? output : JSON.stringify(output),
              tool_call_id: call.id ?? call.name,
              name: call.name,
            });
          } catch (err) {
            const errMsg =
              err instanceof Error ? err.message : "Tool execution failed";
            return new ToolMessage({
              content: `Tool error: ${errMsg}`,
              tool_call_id: call.id ?? call.name,
              name: call.name,
            });
          }
        })
      );

      messages.push(...toolResults);
    }

    if (!finalAnswer) {
      finalAnswer =
        "I couldn't complete that lookup right now. Please try rephrasing your question.";
      yield { type: "token", text: finalAnswer };
    }

    if (userId) {
      await appendConversationTurns(
        userId,
        [
          { role: "user", content: message },
          { role: "assistant", content: finalAnswer },
        ],
        sessionId
      );
    }

    llmRequestDuration
      .labels("success")
      .observe((performance.now() - start) / 1000);
    yield { type: "done", fullText: finalAnswer };
  } catch (error) {
    llmRequestDuration
      .labels("error")
      .observe((performance.now() - start) / 1000);
    logger.error("Agent streamMessage failed", { userId, error });
    yield {
      type: "error",
      message:
        "I'm having trouble connecting to the assistant right now. Please try again later.",
    };
  }
}

export async function processMessage(
  query: string,
  history: Array<{ role: string; content: string }> = [],
  userId?: string,
  sessionId?: string
): Promise<string> {
  let fullText = "";
  for await (const event of streamMessage({
    message: query,
    history,
    userId,
    sessionId,
  })) {
    if (event.type === "done") {
      fullText = event.fullText;
    } else if (event.type === "error") {
      return event.message;
    }
  }
  return fullText;
}
