import { prisma } from "@/lib/prisma";
import { unlockSeats } from "@/utils/redisLock";
import { NextResponse } from "next/server";

interface TempBooking {
  id: string;
  userId: string;
  seatIds: string[];
  showId: string;
  expiresAt: Date;
}

async function cleanupExpiredBookings() {
  const expiredBookings: TempBooking[] = await prisma.tempBooking.findMany({
    where: { expiresAt: { lt: new Date() } },
  });

  for (const booking of expiredBookings) {
    await prisma.$transaction(async (tx) => {
      await tx.showSeat.updateMany({
        where: { id: { in: booking.seatIds }, status: "LOCKED" },
        data: { status: "AVAILABLE", isReserved: false },
      });
      await tx.tempBooking.deleteMany({ where: { id: booking.id } });
    });
    await unlockSeats(booking.seatIds, booking.showId, booking.userId);
  }
}

export async function GET() {
  try {
    await cleanupExpiredBookings();
    return NextResponse.json({ message: "Cleanup completed" }, { status: 200 });
  } catch (error) {
    console.error("Error in cleanup:", error);
    return NextResponse.json({ error: "Cleanup failed" }, { status: 500 });
  }
}
