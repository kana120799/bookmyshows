/**
 * @jest-environment node
 */
import { NextRequest, NextResponse } from "next/server";

jest.mock("@/auth", () => ({
  auth: jest.fn(),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    showSeat: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    tempBooking: {
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

jest.mock("@/utils/redisClient", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
    eval: jest.fn(),
    mget: jest.fn(),
  },
  createRedisConnection: jest.fn(),
}));

jest.mock("@/utils/redisLock", () => ({
  lockSeats: jest.fn(),
  lockSeatsWithStatus: jest.fn(),
  unlockSeats: jest.fn(),
  verifySeatLocks: jest.fn(),
  verifySeatLocksWithStatus: jest.fn(),
}));

jest.mock("@/lib/redis/rateLimit", () => ({
  checkBookingRateLimit: jest.fn(),
}));

jest.mock("@/lib/redis/cache", () => ({
  invalidateCache: jest.fn(),
  showSeatsCacheKey: (id: string) => `seats:show:${id}`,
}));

jest.mock("@/lib/queues/queues", () => ({
  enqueueSeatExpiry: jest.fn(),
  cancelSeatExpiry: jest.fn(),
}));

import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import redis from "@/utils/redisClient";
import { lockSeats, lockSeatsWithStatus } from "@/utils/redisLock";
import { checkBookingRateLimit } from "@/lib/redis/rateLimit";
import { enqueueSeatExpiry } from "@/lib/queues/queues";
import { POST as bookingPost } from "@/app/api/booking/route";
import { withIdempotency } from "@/lib/redis/idempotency";

describe("Booking API & Idempotency", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (checkBookingRateLimit as jest.Mock).mockResolvedValue({
      allowed: true,
      remaining: 9,
      resetInSeconds: 60,
    });
  });

  it("rejects unauthenticated requests with 401", async () => {
    (auth as jest.Mock).mockResolvedValue(null);

    const req = new NextRequest(
      "http://localhost/api/booking?selectedSeatIds=s1&showId=show1",
      { method: "POST" }
    );
    const res = await bookingPost(req);
    expect(res.status).toBe(401);
  });

  it("rejects mismatched userId parameter with 403", async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: "user-1" } });

    const req = new NextRequest(
      "http://localhost/api/booking?selectedSeatIds=s1&showId=show1&userId=user-2",
      { method: "POST" }
    );
    const res = await bookingPost(req);
    expect(res.status).toBe(403);
  });

  it("calculates total server-side, locks seats, and schedules expiry job", async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: "user-1" } });
    (prisma.showSeat.findMany as jest.Mock).mockResolvedValue([
      { id: "s1", price: 100 },
      { id: "s2", price: 200 },
    ]);
    (lockSeatsWithStatus as jest.Mock).mockResolvedValue("ACQUIRED");
    (lockSeats as jest.Mock).mockResolvedValue(true);

    const txMock = {
      showSeat: {
        updateMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
      tempBooking: {
        create: jest.fn().mockResolvedValue({ id: "tb-123" }),
      },
    };
    (prisma.$transaction as jest.Mock).mockImplementation((cb) => cb(txMock));

    // Client attempts to spoof total=1
    const req = new NextRequest(
      "http://localhost/api/booking?selectedSeatIds=s1,s2,s1&total=1&showId=show-1",
      { method: "POST" }
    );
    const res = await bookingPost(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.tempBookingId).toBe("tb-123");
    expect(body.total).toBe(345);
    expect(body.selectedSeatIds).toEqual(["s1", "s2"]);
    expect(enqueueSeatExpiry).toHaveBeenCalledWith(
      {
        tempBookingId: "tb-123",
        showId: "show-1",
        seatIds: ["s1", "s2"],
        userId: "user-1",
      },
      600_000
    );
  });

  it("returns 409 when Redis seat lock is already held", async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: "user-1" } });
    (prisma.showSeat.findMany as jest.Mock).mockResolvedValue([
      { id: "s1", price: 150 },
    ]);
    (lockSeatsWithStatus as jest.Mock).mockResolvedValue("CONFLICT");
    (lockSeats as jest.Mock).mockResolvedValue(false);

    const req = new NextRequest(
      "http://localhost/api/booking?selectedSeatIds=s1&showId=show-1",
      { method: "POST" }
    );
    const res = await bookingPost(req);

    expect(res.status).toBe(409);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("falls back to Postgres atomic row lock when Redis is unavailable", async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: "user-1" } });
    (prisma.showSeat.findMany as jest.Mock).mockResolvedValue([
      { id: "s1", price: 150 },
    ]);
    (lockSeatsWithStatus as jest.Mock).mockResolvedValue("UNAVAILABLE");

    const txMock = {
      showSeat: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      tempBooking: {
        create: jest.fn().mockResolvedValue({ id: "tb-pg-fallback" }),
      },
    };
    (prisma.$transaction as jest.Mock).mockImplementation((cb) => cb(txMock));

    const req = new NextRequest(
      "http://localhost/api/booking?selectedSeatIds=s1&showId=show-1",
      { method: "POST" }
    );
    const res = await bookingPost(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.tempBookingId).toBe("tb-pg-fallback");
  });

  it("returns 409 when Postgres detects a concurrent seat race during fallback", async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: "user-1" } });
    (prisma.showSeat.findMany as jest.Mock).mockResolvedValue([
      { id: "s1", price: 150 },
      { id: "s2", price: 150 },
    ]);
    (lockSeatsWithStatus as jest.Mock).mockResolvedValue("UNAVAILABLE");

    const txMock = {
      showSeat: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    (prisma.$transaction as jest.Mock).mockImplementation((cb) => cb(txMock));

    const req = new NextRequest(
      "http://localhost/api/booking?selectedSeatIds=s1,s2&showId=show-1",
      { method: "POST" }
    );
    const res = await bookingPost(req);

    expect(res.status).toBe(409);
  });

  it("replays cached response on duplicate Idempotency-Key", async () => {
    (redis.get as jest.Mock).mockResolvedValueOnce(
      JSON.stringify({ status: 200, body: { tempBookingId: "tb-cached" } })
    );

    const handler = jest.fn(async () =>
      NextResponse.json({ tempBookingId: "tb-new" }, { status: 200 })
    );
    const req = new NextRequest("http://localhost/api/booking", {
      method: "POST",
      headers: { "idempotency-key": "idem-1" },
    });

    const res = await withIdempotency(req, "booking:user-1", handler);
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Idempotent-Replay")).toBe("true");
    expect(await res.json()).toEqual({ tempBookingId: "tb-cached" });
    expect(handler).not.toHaveBeenCalled();
  });

  it("returns 409 when an identical Idempotency-Key is in progress", async () => {
    (redis.get as jest.Mock).mockResolvedValueOnce("__IN_PROGRESS__");

    const handler = jest.fn();
    const req = new NextRequest("http://localhost/api/booking", {
      method: "POST",
      headers: { "idempotency-key": "idem-2" },
    });

    const res = await withIdempotency(req, "booking:user-1", handler);
    expect(res.status).toBe(409);
    expect(handler).not.toHaveBeenCalled();
  });
});
