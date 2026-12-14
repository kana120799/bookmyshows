import client from "prom-client";

const globalForMetrics = globalThis as unknown as {
  promRegister?: client.Registry;
  defaultMetricsCollected?: boolean;
};

const register = globalForMetrics.promRegister ?? new client.Registry();
globalForMetrics.promRegister = register;

if (
  !globalForMetrics.defaultMetricsCollected &&
  process.env.NODE_ENV !== "test"
) {
  client.collectDefaultMetrics({ register });
  globalForMetrics.defaultMetricsCollected = true;
}

function getOrCreateHistogram(config: client.HistogramConfiguration<string>) {
  return (
    (register.getSingleMetric(config.name) as client.Histogram<string>) ??
    new client.Histogram({ ...config, registers: [register] })
  );
}

function getOrCreateCounter(config: client.CounterConfiguration<string>) {
  return (
    (register.getSingleMetric(config.name) as client.Counter<string>) ??
    new client.Counter({ ...config, registers: [register] })
  );
}

export const httpRequestDuration = getOrCreateHistogram({
  name: "http_request_duration_seconds",
  help: "Duration of HTTP requests in seconds",
  labelNames: ["method", "route", "status"],
  buckets: [0.025, 0.05, 0.1, 0.3, 0.5, 1, 2, 5],
});

export const dbQueryDuration = getOrCreateHistogram({
  name: "db_query_duration_seconds",
  help: "Duration of database operations in seconds",
  labelNames: ["model", "operation", "status"],
  buckets: [0.005, 0.01, 0.05, 0.1, 0.3, 0.5, 1, 2],
});

export const redisSeatLockCounter = getOrCreateCounter({
  name: "redis_seat_locks_total",
  help: "Seat lock operations by outcome",
  labelNames: ["outcome"],
});

export const redisCacheCounter = getOrCreateCounter({
  name: "redis_cache_requests_total",
  help: "Redis cache hits and misses",
  labelNames: ["cache", "outcome"],
});

export const bookingOutcomesCounter = getOrCreateCounter({
  name: "booking_outcomes_total",
  help: "Booking lifecycle transitions",
  labelNames: ["status"],
});

export const bullmqJobsCounter = getOrCreateCounter({
  name: "bullmq_jobs_total",
  help: "BullMQ jobs processed by queue and status",
  labelNames: ["queue", "status"],
});

export const stripeWebhookCounter = getOrCreateCounter({
  name: "stripe_webhooks_total",
  help: "Stripe webhook events handled",
  labelNames: ["event_type", "outcome"],
});

export const llmRequestDuration = getOrCreateHistogram({
  name: "llm_request_duration_seconds",
  help: "Duration of AI agent invocations in seconds",
  labelNames: ["status"],
  buckets: [0.25, 0.5, 1, 2, 4, 8, 15],
});

export const llmToolCallsCounter = getOrCreateCounter({
  name: "llm_tool_calls_total",
  help: "AI agent tool calls executed",
  labelNames: ["tool", "status"],
});

export { register as metricsRegister };
