import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

export interface TraceContext {
  traceId: string;
  spanId: string;
  userId?: string;
  route?: string;
}

const traceStorage = new AsyncLocalStorage<TraceContext>();

export function getTraceContext(): TraceContext | undefined {
  return traceStorage.getStore();
}

export function extractTraceId(headers?: Headers): string {
  const fromHeader =
    headers?.get("x-request-id") ||
    headers?.get("x-correlation-id") ||
    headers?.get("traceparent")?.split("-")[1];

  return fromHeader?.trim() || randomUUID();
}

export function runWithTrace<T>(
  ctx: Partial<TraceContext>,
  fn: () => T
): T {
  const parent = traceStorage.getStore();
  const next: TraceContext = {
    traceId: ctx.traceId || parent?.traceId || randomUUID(),
    spanId: ctx.spanId || randomUUID().slice(0, 16),
    userId: ctx.userId ?? parent?.userId,
    route: ctx.route ?? parent?.route,
  };
  return traceStorage.run(next, fn);
}

export async function withSpan<T>(
  name: string,
  fn: () => Promise<T>,
  onFinish?: (durationMs: number, error?: unknown) => void
): Promise<T> {
  const start = performance.now();
  const spanId = randomUUID().slice(0, 16);

  return runWithTrace({ spanId }, async () => {
    try {
      const result = await fn();
      onFinish?.(performance.now() - start);
      return result;
    } catch (error) {
      onFinish?.(performance.now() - start, error);
      throw error;
    }
  });
}
