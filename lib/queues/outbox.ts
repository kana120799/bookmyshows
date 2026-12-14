import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  enqueueShowUpdatedNotification,
  enqueueTicketConfirmation,
} from "./queues";

export const OUTBOX_EVENTS = {
  BOOKING_CONFIRMED: "booking.confirmed",
  SHOW_UPDATED: "show.updated",
} as const;

const MAX_OUTBOX_ATTEMPTS = 5;

export async function recordOutboxEvent(
  tx: Prisma.TransactionClient,
  params: {
    eventType: string;
    aggregateId: string;
    payload: Prisma.InputJsonValue;
  }
) {
  return tx.outboxEvent.create({
    data: {
      eventType: params.eventType,
      aggregateId: params.aggregateId,
      payload: params.payload,
      status: "PENDING",
    },
  });
}

export async function dispatchOutboxEvent(eventId: string): Promise<boolean> {
  const claimed = await prisma.outboxEvent.updateMany({
    where: { id: eventId, status: "PENDING" },
    data: { status: "PROCESSING" },
  });

  if (claimed.count === 0) {
    return false;
  }

  const event = await prisma.outboxEvent.findUnique({
    where: { id: eventId },
  });
  if (!event) return false;

  try {
    const payload = event.payload as Record<string, unknown>;

    switch (event.eventType) {
      case OUTBOX_EVENTS.BOOKING_CONFIRMED:
        await enqueueTicketConfirmation(String(payload.bookingId), event.id);
        break;

      case OUTBOX_EVENTS.SHOW_UPDATED:
        await enqueueShowUpdatedNotification(
          String(payload.showId),
          String(payload.newStartTime),
          event.id
        );
        break;

      default:
        throw new Error(`Unsupported outbox event type: ${event.eventType}`);
    }

    await prisma.outboxEvent.update({
      where: { id: event.id },
      data: {
        status: "PUBLISHED",
        publishedAt: new Date(),
        lastError: null,
      },
    });
    return true;
  } catch (error) {
    const nextAttempts = event.attempts + 1;
    const message = error instanceof Error ? error.message : "Unknown error";

    await prisma.outboxEvent.update({
      where: { id: event.id },
      data: {
        status: nextAttempts >= MAX_OUTBOX_ATTEMPTS ? "FAILED" : "PENDING",
        attempts: nextAttempts,
        lastError: message,
      },
    });
    console.error(`Outbox dispatch failed for ${event.id}:`, error);
    return false;
  }
}

export async function relayPendingOutboxEvents(batchSize = 25): Promise<number> {
  const staleCutoff = new Date(Date.now() - 2 * 60 * 1000);

  // Reclaim stuck PROCESSING rows if a relay process crashed mid-dispatch.
  await prisma.outboxEvent.updateMany({
    where: {
      status: "PROCESSING",
      updatedAt: { lt: staleCutoff },
    },
    data: { status: "PENDING" },
  });

  const pendingEvents = await prisma.outboxEvent.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    take: batchSize,
    select: { id: true },
  });

  let dispatched = 0;
  for (const event of pendingEvents) {
    if (await dispatchOutboxEvent(event.id)) {
      dispatched += 1;
    }
  }
  return dispatched;
}
