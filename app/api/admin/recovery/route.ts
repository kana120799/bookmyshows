import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import {
  getQueueStatus,
  recoverExpiredTempBookings,
  replayFailedOutboxEvents,
} from "@/lib/queues/recovery";

export async function GET() {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [queues, pendingOutbox, failedOutbox, publishedOutbox] =
    await Promise.all([
      getQueueStatus(),
      prisma.outboxEvent.count({ where: { status: "PENDING" } }),
      prisma.outboxEvent.count({ where: { status: "FAILED" } }),
      prisma.outboxEvent.count({ where: { status: "PUBLISHED" } }),
    ]);

  return NextResponse.json({
    queues,
    outbox: {
      pending: pendingOutbox,
      failed: failedOutbox,
      published: publishedOutbox,
    },
  });
}

export async function POST() {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [recoveredBookings, replayedOutbox] = await Promise.all([
    recoverExpiredTempBookings(),
    replayFailedOutboxEvents(),
  ]);

  return NextResponse.json({
    recoveredBookings,
    replayedOutbox,
  });
}
