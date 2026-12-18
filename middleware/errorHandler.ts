import { NextRequest, NextResponse } from "next/server";
import { httpRequestDuration } from "@/lib/metrics";
import { logger } from "@/lib/observability/logger";
import { extractTraceId, runWithTrace } from "@/lib/observability/tracing";

type RouteContext<T = never> = {
  params: Promise<T>;
};

type AsyncHandler<T = never> = (
  req: NextRequest,
  context: RouteContext<T>
) => Promise<NextResponse>;

export const handleError = <T = never>(fn: AsyncHandler<T>) => {
  return async (
    request: NextRequest,
    context: RouteContext<T>
  ): Promise<NextResponse> => {
    const routeContext: RouteContext<T> = {
      params: context?.params ?? Promise.resolve({} as T),
    };
    const traceId = extractTraceId(request.headers);
    const route = request.nextUrl?.pathname ?? "unknown";
    const start = performance.now();

    return runWithTrace({ traceId, route }, async () => {
      try {
        const response = await fn(request, routeContext);
        httpRequestDuration
          .labels(request.method, route, String(response.status))
          .observe((performance.now() - start) / 1000);
        response.headers.set("x-request-id", traceId);
        return response;
      } catch (error) {
        const status =
          error instanceof Error && error.message === "User not found"
            ? 404
            : 500;

        httpRequestDuration
          .labels(request.method, route, String(status))
          .observe((performance.now() - start) / 1000);

        logger.error("Unhandled route error", {
          method: request.method,
          route,
          status,
          error,
        });

        const message =
          error instanceof Error ? error.message : "Internal server error";
        const res = NextResponse.json({ error: message, traceId }, { status });
        res.headers.set("x-request-id", traceId);
        return res;
      }
    });
  };
};
