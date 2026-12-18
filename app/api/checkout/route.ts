import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { stripe } from "@/lib/stripe";
import { prisma } from "@/lib/prisma";
import { withIdempotency } from "@/lib/redis/idempotency";
import { extractTraceId, runWithTrace } from "@/lib/observability/tracing";
import { logger } from "@/lib/observability/logger";

const getAppUrl = (request: NextRequest): string => {
  const originHeader = request.headers.get("origin")?.trim();
  if (originHeader && originHeader.startsWith("http")) {
    return originHeader.replace(/\/+$/, "");
  }

  const forwardedHost = request.headers.get("x-forwarded-host")?.trim();
  const forwardedProto =
    request.headers.get("x-forwarded-proto")?.trim() || "https";
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`.replace(/\/+$/, "");
  }

  const envUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (envUrl) {
    const normalized = envUrl.startsWith("http") ? envUrl : `http://${envUrl}`;
    return normalized.replace(/\/+$/, "");
  }

  if (request.nextUrl?.origin && request.nextUrl.origin !== "null") {
    return request.nextUrl.origin.replace(/\/+$/, "");
  }

  return "http://localhost:3000";
};

export async function POST(request: NextRequest) {
  const authSession = await auth();
  if (!authSession?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const traceId = extractTraceId(request.headers);

  return runWithTrace(
    { traceId, userId: authSession.user.id, route: "/api/checkout" },
    () =>
      withIdempotency(request, `checkout:${authSession.user.id}`, async () => {
        try {
          const { bookingId, tempBookingId } = await request.json();

          if (!bookingId) {
            return NextResponse.json(
              { error: "Booking ID is required" },
              { status: 400 }
            );
          }

          const booking = await prisma.booking.findUnique({
            where: { id: bookingId },
            include: {
              payment: true,
              seats: {
                include: { showSeat: true },
              },
              show: {
                include: { movie: true },
              },
              user: true,
            },
          });

          if (!booking) {
            return NextResponse.json(
              { error: "Booking not found" },
              { status: 404 }
            );
          }

          if (booking.userId !== authSession.user.id) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
          }

          if (!booking.payment) {
            return NextResponse.json(
              { error: "Payment record not found" },
              { status: 404 }
            );
          }

          if (
            booking.status !== "PENDING" ||
            booking.payment.status === "COMPLETED"
          ) {
            return NextResponse.json(
              { error: "Booking is no longer pending payment" },
              { status: 409 }
            );
          }

          const appUrl = getAppUrl(request);

          const session = await stripe.checkout.sessions.create({
            payment_method_types: ["card"],
            mode: "payment",
            line_items: [
              {
                price_data: {
                  currency: "inr",
                  product_data: {
                    name: booking.show.movie.title,
                    description: `Booking for ${booking.seats.length} seats: ${booking.seats.map((s) => `${s.showSeat.row}-${s.showSeat.column}`).join(", ")}`,
                    metadata: {
                      showId: booking.showId,
                      movie: booking.show.movie.title,
                    },
                  },
                  unit_amount: Math.round(booking.payment.amount * 100),
                },
                quantity: 1,
              },
            ],
            success_url: `${appUrl}/success?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${appUrl}/cancel?bookingId=${bookingId}&tempBookingId=${tempBookingId || ""}`,
            expires_at: Math.floor(Date.now() / 1000) + 30 * 60,
            metadata: {
              bookingId: booking.id,
              tempBookingId: tempBookingId || "",
              userId: booking.userId,
            },
            customer_email: booking.user?.email || undefined,
            billing_address_collection: "required",
          });

          return NextResponse.json({ url: session.url });
        } catch (error) {
          logger.error("Checkout session creation failed", { error });

          return NextResponse.json(
            {
              error: "Failed to create checkout session",
              details: error instanceof Error ? error.message : "Unknown error",
            },
            { status: 500 }
          );
        }
      })
  );
}
