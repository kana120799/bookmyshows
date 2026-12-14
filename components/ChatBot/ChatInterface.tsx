"use client";

import { useState, useRef, useEffect } from "react";
import { Send, X, MessageCircle, Loader2, Trash2 } from "lucide-react";
import { useSession } from "next-auth/react";

interface Message {
  role: "user" | "bot";
  content: string;
}

interface ChatInterfaceProps {
  isOpen: boolean;
  onClose: () => void;
}

const WELCOME_MESSAGE: Message = {
  role: "bot",
  content:
    "Hi! I'm your Movie Assistant. Ask me about movies, showtimes, cinemas, your bookings, or cancellation policies.",
};

export default function ChatInterface({ isOpen, onClose }: ChatInterfaceProps) {
  const { data: session } = useSession();
  const [messages, setMessages] = useState<Message[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, statusText]);

  useEffect(() => {
    if (!isOpen || !session?.user) return;

    let cancelled = false;
    fetch("/api/chat")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.history?.length) return;
        const loaded: Message[] = data.history.map(
          (turn: { role: string; content: string }) => ({
            role: turn.role === "user" ? "user" : "bot",
            content: turn.content,
          })
        );
        setMessages([WELCOME_MESSAGE, ...loaded]);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isOpen, session]);

  const handleClear = async () => {
    if (!session || isLoading) return;
    setMessages([WELCOME_MESSAGE]);
    await fetch("/api/chat", { method: "DELETE" }).catch(() => {});
  };

  const handleSend = async () => {
    if (!session || !input.trim() || isLoading) return;

    const userMessage = input.trim();
    setMessages((prev) => [
      ...prev,
      { role: "user", content: userMessage },
      { role: "bot", content: "" },
    ]);
    setInput("");
    setIsLoading(true);
    setStatusText(null);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify({ message: userMessage, stream: true }),
      });

      if (!res.ok || !res.body) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.error || "Failed to send message");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const rawEvent of events) {
          const line = rawEvent
            .split("\n")
            .find((l) => l.startsWith("data: "));
          if (!line) continue;

          const evt = JSON.parse(line.slice(6)) as {
            type: "status" | "token" | "done" | "error";
            text?: string;
            fullText?: string;
            message?: string;
          };

          if (evt.type === "status" && evt.text) {
            setStatusText(evt.text);
          } else if (evt.type === "token" && evt.text) {
            setStatusText(null);
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (last?.role === "bot") {
                next[next.length - 1] = {
                  ...last,
                  content: last.content + evt.text,
                };
              }
              return next;
            });
          } else if (evt.type === "error" && evt.message) {
            setMessages((prev) => {
              const next = [...prev];
              next[next.length - 1] = { role: "bot", content: evt.message! };
              return next;
            });
          }
        }
      }
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : "Sorry, I encountered an error. Please try again.";
      setMessages((prev) => {
        const next = [...prev];
        next[next.length - 1] = { role: "bot", content: msg };
        return next;
      });
    } finally {
      setStatusText(null);
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed bottom-24 right-6 w-96 h-[500px] bg-white rounded-xl shadow-2xl flex flex-col border border-gray-200 z-50 overflow-hidden animate-in slide-in-from-bottom-5 fade-in duration-300">
      <div className="bg-indigo-600 p-4 flex justify-between items-center text-white">
        <div className="flex items-center gap-2">
          <MessageCircle size={20} />
          <h3 className="font-semibold">Movie Assistant</h3>
        </div>
        <div className="flex items-center gap-1">
          {session && (
            <button
              onClick={handleClear}
              title="Clear conversation"
              className="hover:bg-indigo-700 p-1 rounded transition-colors"
            >
              <Trash2 size={18} />
            </button>
          )}
          <button
            onClick={onClose}
            className="hover:bg-indigo-700 p-1 rounded transition-colors"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50">
        {messages.map((msg, idx) => (
          <div
            key={idx}
            className={`flex ${
              msg.role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            <div
              className={`max-w-[80%] p-3 rounded-lg text-base whitespace-pre-wrap ${
                msg.role === "user"
                  ? "bg-indigo-600 text-white rounded-br-none"
                  : "bg-white text-gray-800 border border-gray-200 rounded-bl-none shadow-sm"
              }`}
            >
              {msg.content || (
                <span className="inline-flex items-center gap-2 text-gray-500 text-sm">
                  <Loader2 className="animate-spin text-indigo-600" size={16} />
                  {statusText || "Thinking..."}
                </span>
              )}
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <div className="p-4 bg-white border-t border-gray-100">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSend()}
            placeholder={
              !session ? "Please sign in to chat..." : "Ask about movies..."
            }
            className="flex-1 px-4 py-2 border border-gray-300 rounded-full focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-base"
            disabled={isLoading || !session}
          />
          <button
            onClick={handleSend}
            disabled={isLoading || !input.trim() || !session}
            className="bg-indigo-600 text-white p-2 rounded-full hover:bg-indigo-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors"
          >
            <Send size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}
