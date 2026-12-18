import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import {
  unlockSeats,
  verifySeatLocksWithStatus,
} from "@/utils/redisLock";
import { calculateBookingTotal, fulfillBookingPayment } from "@/lib/bookingFulfillment";
import { cancelSeatExpiry } from "@/lib/queues/queues";
import { invalidateCache, showSeatsCacheKey } from "@/lib/redis/cache";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { tempBookId } = await req.json();
  if (!tempBookId) {
    return NextResponse.json({ error: "tempBookId is required" }, { status: 400 });
  }

  const currentUserId = session.user.id;

  try {
    const tempBooking = await prisma.tempBooking.findUnique({
      where: { id: tempBookId },
    });

    if (!tempBooking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    if (tempBooking.userId !== currentUserId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (tempBooking.expiresAt < new Date()) {
      await prisma.$transaction(async (tx) => {
        await tx.showSeat.updateMany({
          where: {
            id: { in: tempBooking.seatIds },
            showId: tempBooking.showId,
            status: "LOCKED",
          },
          data: { status: "AVAILABLE", isReserved: false },
        });
        await tx.tempBooking.deleteMany({ where: { id: tempBookId } });
      });
      await Promise.all([
      unlockSeats(tempBooking.seatIds, tempBooking.showId, currentUserId),
      cancelSeatExpiry(tempBooking.id),
      invalidateCache(showSeatsCacheKey(tempBooking.showId)),
    ]);
      return NextResponse.json({ error: "Booking expired" }, { status: 410 });
    }

    const lockCheck = await verifySeatLocksWithStatus(
      tempBooking.seatIds,
      tempBooking.showId,
      currentUserId
    );
    if (lockCheck === "CONFLICT") {
      return NextResponse.json(
        { error: "Seats no longer reserved by you" },
        { status: 409 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const deleted = await tx.tempBooking.deleteMany({
        where: { id: tempBookId, userId: currentUserId },
      });
      if (deleted.count === 0) {
        throw new Error("Temporary booking already consumed");
      }

      const seats = await tx.showSeat.findMany({
        where: {
          id: { in: tempBooking.seatIds },
          showId: tempBooking.showId,
          status: "LOCKED",
        },
      });
      if (seats.length !== tempBooking.seatIds.length) {
        throw new Error("Seats no longer locked");
      }

      const amount = calculateBookingTotal(seats);

      const booking = await tx.booking.create({
        data: {
          userId: currentUserId,
          showId: tempBooking.showId,
          status: "PENDING",
          seats: {
            create: tempBooking.seatIds.map((seatId) => ({
              showSeatId: seatId,
            })),
          },
        },
      });

      await tx.showSeat.updateMany({
        where: { id: { in: tempBooking.seatIds }, showId: tempBooking.showId },
        data: { isReserved: true, status: "RESERVED" },
      });

      const paymentIntent = await stripe.paymentIntents.create({
        amount: Math.round(amount * 100),
        currency: "usd",
        description: `Booking ${booking.id} for show ${tempBooking.showId}`,
        metadata: {
          userId: currentUserId,
          bookingId: booking.id,
          showId: tempBooking.showId,
        },
        automatic_payment_methods: {
          enabled: true,
          allow_redirects: "never",
        },
      });

      const payment = await tx.payment.create({
        data: {
          bookingId: booking.id,
          amount,
          mode: "CARD",
          status: "PENDING",
          paymentIntentId: paymentIntent.id,
          clientSecret: paymentIntent.client_secret,
        },
      });

      return { booking, payment, clientSecret: paymentIntent.client_secret, amount };
    });

    await Promise.all([
      unlockSeats(tempBooking.seatIds, tempBooking.showId, currentUserId),
      cancelSeatExpiry(tempBooking.id),
      invalidateCache(showSeatsCacheKey(tempBooking.showId)),
    ]);

    return NextResponse.json(
      {
        bookingId: result.booking.id,
        paymentId: result.payment.id,
        clientSecret: result.clientSecret,
        amount: result.amount,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Confirm booking error:", error);

    const tempBooking = await prisma.tempBooking.findUnique({
      where: { id: tempBookId },
    });

    if (tempBooking && tempBooking.userId === currentUserId) {
      await Promise.all([
      unlockSeats(tempBooking.seatIds, tempBooking.showId, currentUserId),
      cancelSeatExpiry(tempBooking.id),
      invalidateCache(showSeatsCacheKey(tempBooking.showId)),
    ]);
    }

    return NextResponse.json(
      {
        error: "Confirmation failed",
        details: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { paymentId, paymentIntentId } = await req.json();
  if (!paymentId || !paymentIntentId) {
    return NextResponse.json(
      { error: "paymentId and paymentIntentId are required" },
      { status: 400 }
    );
  }

  try {
    const existingPayment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: { booking: true },
    });

    if (!existingPayment) {
      return NextResponse.json({ error: "Payment not found" }, { status: 404 });
    }

    if (existingPayment.booking.userId !== session.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
    const paymentStatus =
      paymentIntent.status === "succeeded"
        ? "COMPLETED"
        : paymentIntent.status === "requires_payment_method"
        ? "FAILED"
        : "PENDING";

    if (paymentStatus === "COMPLETED") {
      await fulfillBookingPayment(existingPayment.bookingId, paymentIntent.id);
    } else {
      await prisma.payment.update({
        where: { id: paymentId },
        data: {
          status: paymentStatus,
          transactionId: paymentIntent.id,
        },
      });
    }

    return NextResponse.json(
      {
        paymentId: existingPayment.id,
        status: paymentStatus,
        bookingId: existingPayment.bookingId,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Payment confirmation error:", error);
    return NextResponse.json(
      { error: "Payment confirmation failed" },
      { status: 500 }
    );
  }
}
