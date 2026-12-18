import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { adviseShowSeats } from "@/lib/ai/seatAdvisor";
import { handleError } from "@/middleware/errorHandler";

const adviseSchema = z.object({
  count: z.number().int().min(1).max(3).default(2),
  maxBudgetPerSeat: z.number().positive().optional(),
  preferredTier: z.enum(["REGULAR", "PREMIUM", "VIP"]).optional(),
  preferCenter: z.boolean().optional(),
});

export const POST = handleError(
  async (
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
  ) => {
    const { id } = await params;
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = adviseSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid preferences", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await adviseShowSeats(id, parsed.data);
    return NextResponse.json(result, { status: 200 });
  }
);
