import { auth } from "@/auth";
import {
  deleteUser,
  getUserBookings,
  getUsers,
} from "@/controllers/userController";
import { handleError } from "@/middleware/errorHandler";
import { NextRequest, NextResponse } from "next/server";

export const GET = handleError(async (req: NextRequest) => {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("userId");

  if (userId) {
    if (userId !== session.user.id && session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return await getUserBookings(userId);
  }

  if (session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return await getUsers();
});

export const DELETE = handleError(async (req: NextRequest) => {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("id");
  if (!userId) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  return await deleteUser(userId);
});
