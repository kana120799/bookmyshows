import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { unlockSeats } from "@/utils/redisLock";
import { invalidateCache, showSeatsCacheKey, getCached, setCached } from "@/lib/redis/cache";
import { redisCacheCounter } from "@/lib/metrics";
import { releasePendingBooking } from "@/lib/bookingFulfillment";

const PENDING_PAYMENT_EXPIRY_MS = 35 * 60 * 1000;

type Seat = {
  id: string;
  type: "VIP" | "PREMIUM" | "REGULAR";
};

type SeatLayout = {
  [key: string]: (Seat | null)[];
};

type ShowSeat = {
  showId: string;
  row: string;
  column: string;
  type: "VIP" | "PREMIUM" | "REGULAR";
  price: number;
  isReserved: boolean;
  status: "AVAILABLE" | "RESERVED" | "BOOKED";
};

export async function initializeShowSeats({
  id,
  vipPrice,
  premiumPrice,
  regularPrice,
}: {
  id: string;
  vipPrice: number;
  premiumPrice: number;
  regularPrice: number;
}) {
  const existingSeatsCount = await prisma.showSeat.count({
    where: { showId: id },
  });

  if (existingSeatsCount > 0) {
    return NextResponse.json(
      { message: "Ticket prices already initialized (Not Allow.)" },
      { status: 200 }
    );
  }

  const show = await prisma.show.findUnique({
    where: { id },
    include: {
      cinemaHall: true,
    },
  });

  if (!show) {
    return NextResponse.json({ error: "Show not found" }, { status: 404 });
  }

  const layout = show.cinemaHall.layout as SeatLayout;

  const showSeats: ShowSeat[] = Object.entries(layout).flatMap(
    ([row, seats]: [string, (Seat | null)[]]) =>
      seats
        .filter((seat): seat is Seat => seat !== null)
        ?.map((seat) => {
          const price =
            seat.type === "VIP"
              ? vipPrice
              : seat.type === "PREMIUM"
                ? premiumPrice
                : regularPrice;

          return {
            showId: id,
            row,
            column: seat.id,
            type: seat.type,
            price,
            isReserved: false,
            status: "AVAILABLE" as const,
          };
        })
  );

  await prisma.showSeat.createMany({
    data: showSeats,
  });

  await invalidateCache(showSeatsCacheKey(id));

  return NextResponse.json(
    { message: " Ticket prices submitted successfully!" },
    { status: 200 }
  );
}

export async function getShowSeats(id: string) {
  const cacheKey = showSeatsCacheKey(id);

  try {
    const now = new Date();
    const expiredBookings = await prisma.tempBooking.findMany({
      where: {
        showId: id,
        expiresAt: { lt: now },
      },
    });

    if (expiredBookings.length > 0) {
      const expiredBookingIds = expiredBookings.map((b) => b.id);
      const seatsToRelease = expiredBookings.flatMap((b) => b.seatIds);

      await prisma.$transaction([
        prisma.showSeat.updateMany({
          where: { id: { in: seatsToRelease }, status: "LOCKED" },
          data: { status: "AVAILABLE", isReserved: false },
        }),
        prisma.tempBooking.deleteMany({
          where: { id: { in: expiredBookingIds } },
        }),
      ]);

      await Promise.all(
        expiredBookings.map((b) => unlockSeats(b.seatIds, b.showId, b.userId))
      );
      await invalidateCache(cacheKey);
    }

    // Release any orphaned LOCKED seats that have no active TempBooking.
    const activeTempBookings = await prisma.tempBooking.findMany({
      where: { showId: id, expiresAt: { gte: now } },
      select: { seatIds: true },
    });
    const activeLockedIds = activeTempBookings.flatMap((b) => b.seatIds);

    const orphanedRelease = await prisma.showSeat.updateMany({
      where: {
        showId: id,
        status: "LOCKED",
        ...(activeLockedIds.length > 0 ? { id: { notIn: activeLockedIds } } : {}),
      },
      data: { status: "AVAILABLE", isReserved: false },
    });
    if (orphanedRelease.count > 0) {
      await invalidateCache(cacheKey);
    }

    const stalePendingCutoff = new Date(Date.now() - PENDING_PAYMENT_EXPIRY_MS);
    const stalePendingBookings = await prisma.booking.findMany({
      where: {
        showId: id,
        status: "PENDING",
        payment: {
          is: {
            status: "PENDING",
            createdOn: { lt: stalePendingCutoff },
          },
        },
      },
      select: { id: true },
    });

    for (const stale of stalePendingBookings) {
      await releasePendingBooking(stale.id, "EXPIRED", "FAILED");
    }
  } catch (error) {
    console.error("[LazyRelease] Error releasing seats:", error);
  }

  const cached = await getCached<{ data: unknown }>(cacheKey);
  if (cached) {
    redisCacheCounter.inc({ cache: "seats", outcome: "hit" });
    return NextResponse.json(cached, { status: 200 });
  }
  redisCacheCounter.inc({ cache: "seats", outcome: "miss" });

  const seats = await prisma.showSeat.findMany({
    where: { showId: id },
    include: { show: true },
  });

  const payload = { data: seats };
  await setCached(cacheKey, payload, 60);

  return NextResponse.json(payload, { status: 200 });
}
