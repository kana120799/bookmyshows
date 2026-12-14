import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { prisma } from "@/lib/prisma";
import redis from "@/utils/redisClient";
import {
  fulfillBookingPayment,
  releasePendingBooking,
} from "@/lib/bookingFulfillment";
import { cancelSeatExpiry } from "@/lib/queues/queues";
import { stripeWebhookCounter } from "@/lib/metrics";
import { logger } from "@/lib/observability/logger";
import { extractTraceId, runWithTrace } from "@/lib/observability/tracing";

const WEBHOOK_DEDUP_TTL_SECONDS = 7 * 24 * 60 * 60;

export async function POST(request: NextRequest) {
  const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!endpointSecret) {
    logger.error("STRIPE_WEBHOOK_SECRET is not configured");
    return NextResponse.json(
      { error: "Webhook secret not configured" },
      { status: 500 }
    );
  }

  const body = await request.text();
  const headersList = await headers();
  const sig = headersList.get("stripe-signature");

  if (!sig) {
    return NextResponse.json(
      { error: "Missing stripe-signature header" },
      { status: 400 }
    );
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, sig, endpointSecret);
  } catch (err) {
    logger.warn("Webhook signature verification failed", {
      error: err instanceof Error ? err.message : "Unknown error",
    });
    return NextResponse.json(
      { error: "Webhook signature verification failed" },
      { status: 400 }
    );
  }

  const traceId = extractTraceId(headersList);
  const dedupKey = `stripe:webhook:event:${event.id}`;

  return runWithTrace(
    { traceId, route: "/api/webhooks/stripe" },
    async () => {
      let dedupAcquired = false;
      try {
        const setResult = await redis.set(
          dedupKey,
          "1",
          "EX",
          WEBHOOK_DEDUP_TTL_SECONDS,
          "NX"
        );
        if (!setResult) {
          stripeWebhookCounter.inc({
            event_type: event.type,
            outcome: "duplicate",
          });
          return NextResponse.json({ received: true, duplicate: true });
        }
        dedupAcquired = true;
      } catch (redisErr) {
        logger.warn("Webhook dedup skipped due to Redis error", {
          eventId: event.id,
          error: redisErr,
        });
      }

      try {
        switch (event.type) {
          case "checkout.session.completed":
            await handleCheckoutSessionCompleted(
              event.data.object as Stripe.Checkout.Session
            );
            break;

          case "checkout.session.expired":
            await handleCheckoutSessionExpired(
              event.data.object as Stripe.Checkout.Session
            );
            break;

          case "payment_intent.succeeded":
            await handlePaymentIntentSucceeded(
              event.data.object as Stripe.PaymentIntent
            );
            break;

          case "payment_intent.payment_failed":
            await handlePaymentIntentFailed(
              event.data.object as Stripe.PaymentIntent
            );
            break;

          default:
            break;
        }

        stripeWebhookCounter.inc({
          event_type: event.type,
          outcome: "processed",
        });
        logger.info("Stripe webhook processed", {
          eventId: event.id,
          eventType: event.type,
        });

        return NextResponse.json({ received: true });
      } catch (error) {
        if (dedupAcquired) {
          await redis.del(dedupKey).catch(() => {});
        }
        stripeWebhookCounter.inc({
          event_type: event.type,
          outcome: "failed",
        });
        logger.error("Error processing Stripe webhook", {
          eventId: event.id,
          eventType: event.type,
          error,
        });
        return NextResponse.json(
          { error: "Webhook processing failed" },
          { status: 500 }
        );
      }
    }
  );
}

async function resolveBookingIdFromPaymentIntent(
  paymentIntent: Stripe.PaymentIntent
): Promise<string | null> {
  if (paymentIntent.metadata?.bookingId) {
    return paymentIntent.metadata.bookingId;
  }

  const payment = await prisma.payment.findUnique({
    where: { paymentIntentId: paymentIntent.id },
    select: { bookingId: true },
  });
  return payment?.bookingId ?? null;
}

async function handleCheckoutSessionCompleted(session: Stripe.Checkout.Session) {
  if (session.payment_status !== "paid") return;

  const bookingId = session.metadata?.bookingId;
  if (!bookingId) return;

  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id;

  await fulfillBookingPayment(bookingId, paymentIntentId || session.id);

  if (session.metadata?.tempBookingId) {
    await prisma.tempBooking.deleteMany({
      where: { id: session.metadata.tempBookingId },
    });
    await cancelSeatExpiry(session.metadata.tempBookingId);
  }
}

async function handleCheckoutSessionExpired(session: Stripe.Checkout.Session) {
  const bookingId = session.metadata?.bookingId;
  if (!bookingId) return;

  await releasePendingBooking(bookingId, "EXPIRED", "FAILED");
}

async function handlePaymentIntentSucceeded(paymentIntent: Stripe.PaymentIntent) {
  const bookingId = await resolveBookingIdFromPaymentIntent(paymentIntent);
  if (!bookingId) return;

  await fulfillBookingPayment(bookingId, paymentIntent.id);
}

async function handlePaymentIntentFailed(paymentIntent: Stripe.PaymentIntent) {
  const bookingId = await resolveBookingIdFromPaymentIntent(paymentIntent);
  if (!bookingId) return;

  await releasePendingBooking(bookingId, "CANCELED", "FAILED");
}
