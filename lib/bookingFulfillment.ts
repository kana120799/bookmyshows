import { prisma } from "@/lib/prisma";
import { unlockSeats } from "@/utils/redisLock";
import { invalidateCache, showSeatsCacheKey } from "@/lib/redis/cache";
import {
  dispatchOutboxEvent,
  OUTBOX_EVENTS,
  recordOutboxEvent,
} from "@/lib/queues/outbox";
import { bookingOutcomesCounter } from "@/lib/metrics";

const CONVENIENCE_FEE_RATE = 0.15;

export function calculateBookingTotal(seats: Array<{ price: number }>): number {
  const baseTotal = seats.reduce((sum, seat) => sum + seat.price, 0);
  return Math.round(baseTotal * (1 + CONVENIENCE_FEE_RATE) * 100) / 100;
}

export async function fulfillBookingPayment(
  bookingId: string,
  paymentIntentId?: string | null
) {
  const txResult = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { payment: true, seats: true },
    });

    if (!booking) {
      return { found: false as const };
    }

    if (booking.status === "CONFIRMED" && booking.payment?.status === "COMPLETED") {
      return {
        found: true as const,
        alreadyConfirmed: true as const,
        booking,
        outboxEventId: null as string | null,
      };
    }

    if (booking.payment) {
      await tx.payment.update({
        where: { id: booking.payment.id },
        data: {
          status: "COMPLETED",
          ...(paymentIntentId
            ? {
                paymentIntentId,
                transactionId: paymentIntentId,
              }
            : {}),
        },
      });
    }

    const updatedBooking = await tx.booking.update({
      where: { id: bookingId },
      data: { status: "CONFIRMED" },
      include: { seats: true },
    });

    const seatIds = updatedBooking.seats.map((s) => s.showSeatId);
    if (seatIds.length > 0) {
      await tx.showSeat.updateMany({
        where: { id: { in: seatIds } },
        data: { isReserved: true, status: "RESERVED" },
      });
    }

    const outbox = await recordOutboxEvent(tx, {
      eventType: OUTBOX_EVENTS.BOOKING_CONFIRMED,
      aggregateId: updatedBooking.id,
      payload: {
        bookingId: updatedBooking.id,
        userId: updatedBooking.userId,
        showId: updatedBooking.showId,
      },
    });

    return {
      found: true as const,
      alreadyConfirmed: false as const,
      booking: updatedBooking,
      outboxEventId: outbox.id,
    };
  });

  if (txResult.found && !txResult.alreadyConfirmed) {
    bookingOutcomesCounter.inc({ status: "confirmed" });
    await invalidateCache(showSeatsCacheKey(txResult.booking.showId));
    if (txResult.outboxEventId) {
      await dispatchOutboxEvent(txResult.outboxEventId);
    }
  }

  return txResult;
}

export async function releasePendingBooking(
  bookingId: string,
  bookingStatus: "CANCELED" | "EXPIRED" = "CANCELED",
  paymentStatus: "FAILED" | "CANCELED" = "FAILED"
) {
  const result = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { seats: true },
    });

    if (!booking || booking.status === "CONFIRMED") {
      return { released: false as const, booking };
    }

    if (booking.status === bookingStatus) {
      return { released: false as const, booking };
    }

    const seatIds = booking.seats.map((s) => s.showSeatId);
    if (seatIds.length > 0) {
      await tx.showSeat.updateMany({
        where: { id: { in: seatIds } },
        data: { isReserved: false, status: "AVAILABLE" },
      });
    }

    await tx.booking.update({
      where: { id: bookingId },
      data: { status: bookingStatus },
    });

    await tx.payment.updateMany({
      where: { bookingId, status: "PENDING" },
      data: { status: paymentStatus },
    });

    return {
      released: true as const,
      booking,
      seatIds,
    };
  });

  if (result.released) {
    bookingOutcomesCounter.inc({
      status: bookingStatus === "EXPIRED" ? "expired" : "canceled",
    });
    if (result.seatIds.length > 0) {
      await unlockSeats(
        result.seatIds,
        result.booking.showId,
        result.booking.userId
      );
    }
    await invalidateCache(showSeatsCacheKey(result.booking.showId));
  }

  return result;
}
