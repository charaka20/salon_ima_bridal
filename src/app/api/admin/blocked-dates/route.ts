import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { sanitizeText } from "@/lib/rate-limit";
import { adminAddBlockedDate } from "@/lib/salon-service";
import { isValidDateString } from "@/lib/timezone";

export async function POST(request: Request) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const blockedDate = sanitizeText(body.blocked_date, 20);
    const reason = sanitizeText(body.reason, 160) || "Salon Closed / Holiday";

    if (!isValidDateString(blockedDate)) {
      return NextResponse.json(
        { error: "Please choose a valid date (YYYY-MM-DD)." },
        { status: 400 }
      );
    }

    const record = await adminAddBlockedDate(blockedDate, reason);
    return NextResponse.json({ blockedDate: record }, { status: 201 });
  } catch (error) {
    console.error("POST /api/admin/blocked-dates error:", error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Unable to block date.",
      },
      { status: 500 }
    );
  }
}
