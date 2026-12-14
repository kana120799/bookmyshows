import { NextRequest, NextResponse } from "next/server";
import { metricsRegister } from "@/lib/metrics";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const token = process.env.METRICS_AUTH_TOKEN;
  if (token) {
    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${token}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const metrics = await metricsRegister.metrics();
  return new NextResponse(metrics, {
    status: 200,
    headers: { "Content-Type": metricsRegister.contentType },
  });
}
