/**
 * @jest-environment node
 */

jest.mock("@/utils/redisClient", () => ({
  __esModule: true,
  default: {
    eval: jest.fn(),
    del: jest.fn(),
    mget: jest.fn(),
  },
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    outboxEvent: {
      updateMany: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  },
}));

jest.mock("@/lib/queues/queues", () => ({
  enqueueTicketConfirmation: jest.fn(),
  enqueueShowUpdatedNotification: jest.fn(),
}));

import redis from "@/utils/redisClient";
import { prisma } from "@/lib/prisma";
import { enqueueTicketConfirmation } from "@/lib/queues/queues";
import { unlockSeats, seatLockKey } from "@/utils/redisLock";
import { relayPendingOutboxEvents } from "@/lib/queues/outbox";

describe("Redis Owner Lock & Transactional Outbox", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("uses owner-checked Lua script when userId is provided to unlockSeats", async () => {
    (redis.eval as jest.Mock).mockResolvedValue(1);

    await unlockSeats(["seat-1", "seat-2"], "show-1", "user-1");

    expect(redis.eval).toHaveBeenCalledWith(
      expect.stringContaining("redis.call('GET', key) == ARGV[1]"),
      2,
      seatLockKey("show-1", "seat-1"),
      seatLockKey("show-1", "seat-2"),
      "user-1"
    );
    expect(redis.del).not.toHaveBeenCalled();
  });

  it("relays pending outbox events and marks them PUBLISHED", async () => {
    (prisma.outboxEvent.updateMany as jest.Mock)
      .mockResolvedValueOnce({ count: 0 }) // stale reclaim
      .mockResolvedValueOnce({ count: 1 }); // claim evt-1

    (prisma.outboxEvent.findMany as jest.Mock).mockResolvedValue([
      { id: "evt-1" },
    ]);
    (prisma.outboxEvent.findUnique as jest.Mock).mockResolvedValue({
      id: "evt-1",
      eventType: "booking.confirmed",
      attempts: 0,
      payload: { bookingId: "book-99" },
    });
    (enqueueTicketConfirmation as jest.Mock).mockResolvedValue(undefined);

    const dispatched = await relayPendingOutboxEvents(10);

    expect(dispatched).toBe(1);
    expect(enqueueTicketConfirmation).toHaveBeenCalledWith("book-99", "evt-1");
    expect(prisma.outboxEvent.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "evt-1" },
        data: expect.objectContaining({ status: "PUBLISHED" }),
      })
    );
  });

  it("marks outbox event FAILED after max retry attempts", async () => {
    (prisma.outboxEvent.updateMany as jest.Mock)
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 });

    (prisma.outboxEvent.findMany as jest.Mock).mockResolvedValue([
      { id: "evt-fail" },
    ]);
    (prisma.outboxEvent.findUnique as jest.Mock).mockResolvedValue({
      id: "evt-fail",
      eventType: "booking.confirmed",
      attempts: 4,
      payload: { bookingId: "book-bad" },
    });
    (enqueueTicketConfirmation as jest.Mock).mockRejectedValue(
      new Error("Redis unavailable")
    );

    const dispatched = await relayPendingOutboxEvents(10);

    expect(dispatched).toBe(0);
    expect(prisma.outboxEvent.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "evt-fail" },
        data: expect.objectContaining({
          status: "FAILED",
          attempts: 5,
          lastError: "Redis unavailable",
        }),
      })
    );
  });
});
