

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import {
  unlockSeats,
  verifySeatLocks,
  verifySeatLocksWithStatus,
} from "@/utils/redisLock";
import { calculateBookingTotal } from "@/lib/bookingFulfillment";
import { cancelSeatExpiry } from "@/lib/queues/queues";
import { invalidateCache, showSeatsCacheKey } from "@/lib/redis/cache";
import { withIdempotency } from "@/lib/redis/idempotency";
import { extractTraceId, runWithTrace } from "@/lib/observability/tracing";
import { logger } from "@/lib/observability/logger";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  const currentUserId = session.user.id;
  const traceId = extractTraceId(req.headers);

  return runWithTrace(
    { traceId, userId: currentUserId, route: "/api/stripe/lockpayment" },
    () =>
      withIdempotency(req, `lockpayment:${currentUserId}`, async () => {
        let tempBookingId: string | undefined;

        try {
          const body = await req.json();
          if (!body || typeof body !== "object") {
            return NextResponse.json(
              { success: false, error: "Invalid request body" },
              { status: 400 }
            );
          }

          tempBookingId = body.tempBookingId;
          if (!tempBookingId || typeof tempBookingId !== "string") {
            return NextResponse.json(
              { success: false, error: "Invalid or missing tempBookingId" },
              { status: 400 }
            );
          }

          if (body.userDetails?.id && body.userDetails.id !== currentUserId) {
            return NextResponse.json(
              { success: false, error: "Forbidden" },
              { status: 403 }
            );
          }

          const tempBooking = await prisma.tempBooking.findUnique({
            where: { id: tempBookingId },
          });

          if (!tempBooking) {
            return NextResponse.json(
              { success: false, error: "Temporary booking not found" },
              { status: 404 }
            );
          }

          if (tempBooking.userId !== currentUserId) {
            return NextResponse.json(
              { success: false, error: "Forbidden" },
              { status: 403 }
            );
          }

          if (new Date() > tempBooking.expiresAt) {
            await prisma.$transaction(async (tx) => {
              await tx.showSeat.updateMany({
                where: {
                  id: { in: tempBooking.seatIds },
                  showId: tempBooking.showId,
                  status: "LOCKED",
                },
                data: { status: "AVAILABLE", isReserved: false },
              });
              await tx.tempBooking.deleteMany({ where: { id: tempBooking.id } });
            });
            await unlockSeats(
              tempBooking.seatIds,
              tempBooking.showId,
              currentUserId
            );

            return NextResponse.json(
              { success: false, error: "Temporary booking has expired" },
              { status: 410 }
            );
          }

          const lockCheck =
            typeof verifySeatLocksWithStatus === "function"
              ? await verifySeatLocksWithStatus(
                  tempBooking.seatIds,
                  tempBooking.showId,
                  currentUserId
                )
              : (await verifySeatLocks(
                  tempBooking.seatIds,
                  tempBooking.showId,
                  currentUserId
                ))
                ? "OWNED"
                : "CONFLICT";

          if (lockCheck === "CONFLICT") {
            return NextResponse.json(
              {
                success: false,
                error: "Seat lock expired or owned by another session",
              },
              { status: 409 }
            );
          }

          if (lockCheck === "UNAVAILABLE") {
            logger.warn(
              "Redis unavailable during lockpayment, verifying ownership via TempBooking + Postgres",
              { tempBookingId: tempBooking.id }
            );
          }

          const result = await prisma.$transaction(
            async (tx) => {
              const deleted = await tx.tempBooking.deleteMany({
                where: { id: tempBooking.id, userId: currentUserId },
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
                throw new Error("Some seats are no longer locked");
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
                include: { seats: true },
              });

              const payment = await tx.payment.create({
                data: {
                  bookingId: booking.id,
                  amount,
                  mode: "CARD",
                  status: "PENDING",
                },
              });

              await tx.showSeat.updateMany({
                where: {
                  id: { in: tempBooking.seatIds },
                  showId: tempBooking.showId,
                  status: "LOCKED",
                },
                data: {
                  status: "RESERVED",
                  isReserved: true,
                },
              });

              return { booking, payment };
            },
            {
              maxWait: 5000,
              timeout: 20000,
            }
          );

          await Promise.all([
            unlockSeats(
              result.booking.seats.map((seat) => seat.showSeatId),
              result.booking.showId,
              currentUserId
            ),
            cancelSeatExpiry(tempBooking.id),
            invalidateCache(showSeatsCacheKey(result.booking.showId)),
          ]);

          return NextResponse.json(
            {
              success: true,
              data: {
                bookingId: result.booking.id,
                paymentId: result.payment.id,
                userDetails: {
                  id: currentUserId,
                  name: session.user.name,
                  email: session.user.email,
                  role: session.user.role,
                },
                showId: result.booking.showId,
                total: result.payment.amount,
                status: result.booking.status,
                paymentStatus: result.payment.status,
              },
            },
            { status: 200 }
          );
        } catch (error) {
          logger.error("Lock payment failed", { tempBookingId, error });

          if (tempBookingId) {
            const tempBooking = await prisma.tempBooking.findUnique({
              where: { id: tempBookingId },
            });

            if (tempBooking && tempBooking.userId === currentUserId) {
              await prisma.$transaction(async (tx) => {
                await tx.showSeat.updateMany({
                  where: {
                    id: { in: tempBooking.seatIds },
                    showId: tempBooking.showId,
                    status: "LOCKED",
                  },
                  data: { status: "AVAILABLE", isReserved: false },
                });
                await tx.tempBooking.deleteMany({
                  where: { id: tempBookingId, userId: currentUserId },
                });
              });
              await unlockSeats(
                tempBooking.seatIds,
                tempBooking.showId,
                currentUserId
              );
            }
          }

          return NextResponse.json(
            {
              success: false,
              error:
                error instanceof Error
                  ? error.message
                  : "Booking confirmation failed",
            },
            { status: 400 }
          );
        }
      })
  );
}
