import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { enqueueBulkAiSync } from "@/lib/queues/queues";

export async function POST() {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await enqueueBulkAiSync();
  return NextResponse.json(
    { queued: true, message: "AI indexing job enqueued" },
    { status: 202 }
  );
}
