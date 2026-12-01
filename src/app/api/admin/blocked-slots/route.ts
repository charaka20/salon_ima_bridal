import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { sanitizeText } from "@/lib/rate-limit";
import { adminAddBlockedSlot } from "@/lib/salon-service";
import { isValidDateString, timeToMinutes } from "@/lib/timezone";

export async function POST(request: Request) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const slotDate = sanitizeText(body.slot_date, 20);
    const startTime = sanitizeText(body.start_time, 10);
    const endTime = sanitizeText(body.end_time, 10);
    const reason = sanitizeText(body.reason, 160) || "Owner Unavailable";

    if (!isValidDateString(slotDate)) {
      return NextResponse.json(
        { error: "Please select a valid date." },
        { status: 400 }
      );
    }

    const startMins = timeToMinutes(startTime);
    const endMins = timeToMinutes(endTime);
    if (endMins <= startMins) {
      return NextResponse.json(
        { error: "End time must be after start time." },
        { status: 400 }
      );
    }

    const record = await adminAddBlockedSlot({
      slot_date: slotDate,
      start_time: startTime,
      end_time: endTime,
      reason,
    });

    return NextResponse.json({ blockedSlot: record }, { status: 201 });
  } catch (error) {
    console.error("POST /api/admin/blocked-slots error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Unable to block time slot.",
      },
      { status: 400 }
    );
  }
}
