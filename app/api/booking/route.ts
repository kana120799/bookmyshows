import { auth } from "@/auth";
import { lockBooking } from "@/controllers/bookingController";
import { withIdempotency } from "@/lib/redis/idempotency";
import { extractTraceId, runWithTrace } from "@/lib/observability/tracing";
import { NextRequest, NextResponse } from "next/server";

export const POST = async (req: NextRequest) => {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const traceId = extractTraceId(req.headers);

  return runWithTrace(
    { traceId, userId: session.user.id, route: "/api/booking" },
    () =>
      withIdempotency(req, `booking:${session.user.id}`, async () => {
        const { searchParams } = new URL(req.url);
        const selectedSeatIdsString = searchParams.get("selectedSeatIds");
        const requestedUserId = searchParams.get("userId");
        const showId = searchParams.get("showId");

        if (!selectedSeatIdsString || !showId) {
          return NextResponse.json(
            { error: "Missing parameters" },
            { status: 400 }
          );
        }

        if (requestedUserId && requestedUserId !== session.user.id) {
          return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const selectedSeatIds = Array.from(
          new Set(selectedSeatIdsString.split(",").filter(Boolean))
        );

        if (selectedSeatIds.length === 0) {
          return NextResponse.json(
            { error: "Invalid seat IDs" },
            { status: 400 }
          );
        }

        const res = await lockBooking({
          selectedSeatIds,
          userId: session.user.id,
          showId,
        });
        res.headers.set("x-request-id", traceId);
        return res;
      })
  );
};
