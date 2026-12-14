/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";

process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_secret";

jest.mock("next/headers", () => ({
  headers: jest.fn(),
}));

jest.mock("@/lib/stripe", () => ({
  stripe: {
    webhooks: {
      constructEvent: jest.fn(),
    },
  },
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    booking: { findUnique: jest.fn(), update: jest.fn() },
    payment: { findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    showSeat: { updateMany: jest.fn() },
    tempBooking: { deleteMany: jest.fn() },
    outboxEvent: { create: jest.fn() },
    $transaction: jest.fn(),
  },
}));

jest.mock("@/utils/redisClient", () => ({
  __esModule: true,
  default: {
    set: jest.fn(),
    del: jest.fn(),
  },
}));

jest.mock("@/utils/redisLock", () => ({
  unlockSeats: jest.fn(),
}));

jest.mock("@/lib/redis/cache", () => ({
  invalidateCache: jest.fn(),
  showSeatsCacheKey: (id: string) => `seats:show:${id}`,
}));

jest.mock("@/lib/queues/queues", () => ({
  cancelSeatExpiry: jest.fn(),
}));

jest.mock("@/lib/queues/outbox", () => ({
  OUTBOX_EVENTS: { BOOKING_CONFIRMED: "booking.confirmed" },
  recordOutboxEvent: jest.fn().mockResolvedValue({ id: "outbox-1" }),
  dispatchOutboxEvent: jest.fn().mockResolvedValue(true),
}));

import { headers } from "next/headers";
import { stripe } from "@/lib/stripe";
import { prisma } from "@/lib/prisma";
import redis from "@/utils/redisClient";
import { unlockSeats } from "@/utils/redisLock";
import { cancelSeatExpiry } from "@/lib/queues/queues";
import { dispatchOutboxEvent, recordOutboxEvent } from "@/lib/queues/outbox";
import { POST as webhookPost } from "@/app/api/webhooks/stripe/route";

describe("Stripe Webhook Fulfillment & Deduplication", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (headers as jest.Mock).mockResolvedValue(
      new Headers({ "stripe-signature": "sig_valid" })
    );
    (redis.set as jest.Mock).mockResolvedValue("OK");
  });

  it("returns 400 when webhook signature verification fails", async () => {
    (stripe.webhooks.constructEvent as jest.Mock).mockImplementation(() => {
      throw new Error("Invalid signature");
    });

    const req = new NextRequest("http://localhost/api/webhooks/stripe", {
      method: "POST",
      body: "{}",
    });
    const res = await webhookPost(req);
    expect(res.status).toBe(400);
  });

  it("deduplicates repeated Stripe events by event.id", async () => {
    (stripe.webhooks.constructEvent as jest.Mock).mockReturnValue({
      id: "evt_dup_1",
      type: "checkout.session.completed",
      data: { object: {} },
    });
    (redis.set as jest.Mock).mockResolvedValue(null);

    const req = new NextRequest("http://localhost/api/webhooks/stripe", {
      method: "POST",
      body: "{}",
    });
    const res = await webhookPost(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({ received: true, duplicate: true });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("fulfills booking and dispatches outbox event on checkout.session.completed", async () => {
    (stripe.webhooks.constructEvent as jest.Mock).mockReturnValue({
      id: "evt_complete_1",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_1",
          payment_status: "paid",
          payment_intent: "pi_1",
          metadata: { bookingId: "book-1", tempBookingId: "tb-1" },
        },
      },
    });

    const txMock = {
      booking: {
        findUnique: jest.fn().mockResolvedValue({
          id: "book-1",
          status: "PENDING",
          userId: "user-1",
          showId: "show-1",
          payment: { id: "pay-1", status: "PENDING" },
          seats: [{ showSeatId: "s1" }],
        }),
        update: jest.fn().mockResolvedValue({
          id: "book-1",
          userId: "user-1",
          showId: "show-1",
          status: "CONFIRMED",
          seats: [{ showSeatId: "s1" }],
        }),
      },
      payment: { update: jest.fn() },
      showSeat: { updateMany: jest.fn() },
    };
    (prisma.$transaction as jest.Mock).mockImplementation((cb) => cb(txMock));

    const req = new NextRequest("http://localhost/api/webhooks/stripe", {
      method: "POST",
      body: "{}",
    });
    const res = await webhookPost(req);

    expect(res.status).toBe(200);
    expect(txMock.payment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "COMPLETED", paymentIntentId: "pi_1" }),
      })
    );
    expect(recordOutboxEvent).toHaveBeenCalled();
    expect(dispatchOutboxEvent).toHaveBeenCalledWith("outbox-1");
    expect(cancelSeatExpiry).toHaveBeenCalledWith("tb-1");
  });

  it("releases seats and marks booking EXPIRED on checkout.session.expired", async () => {
    (stripe.webhooks.constructEvent as jest.Mock).mockReturnValue({
      id: "evt_expired_1",
      type: "checkout.session.expired",
      data: {
        object: {
          id: "cs_exp",
          metadata: { bookingId: "book-2" },
        },
      },
    });

    const txMock = {
      booking: {
        findUnique: jest.fn().mockResolvedValue({
          id: "book-2",
          status: "PENDING",
          userId: "user-2",
          showId: "show-2",
          seats: [{ showSeatId: "s10" }],
        }),
        update: jest.fn(),
      },
      showSeat: { updateMany: jest.fn() },
      payment: { updateMany: jest.fn() },
    };
    (prisma.$transaction as jest.Mock).mockImplementation((cb) => cb(txMock));

    const req = new NextRequest("http://localhost/api/webhooks/stripe", {
      method: "POST",
      body: "{}",
    });
    const res = await webhookPost(req);

    expect(res.status).toBe(200);
    expect(txMock.showSeat.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { isReserved: false, status: "AVAILABLE" },
      })
    );
    expect(txMock.booking.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: "EXPIRED" },
      })
    );
    expect(unlockSeats).toHaveBeenCalledWith(["s10"], "show-2", "user-2");
  });
});
