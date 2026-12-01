import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { adminUpdateBusinessHours } from "@/lib/salon-service";
import { timeToMinutes } from "@/lib/timezone";

export async function PUT(request: Request) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const body = (await request.json()) as {
      hours?: Array<{
        day_of_week: number;
        is_open: boolean | number;
        open_time: string;
        close_time: string;
        break_start?: string | null;
        break_end?: string | null;
      }>;
    };

    if (!Array.isArray(body.hours) || body.hours.length === 0) {
      return NextResponse.json(
        { error: "Business hours payload is required." },
        { status: 400 }
      );
    }

    const normalized = body.hours.map((h) => {
      const openMins = timeToMinutes(h.open_time);
      const closeMins = timeToMinutes(h.close_time);
      if (h.is_open && closeMins <= openMins) {
        throw new Error("Closing time must be after opening time.");
      }
      const breakStart = h.break_start ? h.break_start.trim() : null;
      const breakEnd = h.break_end ? h.break_end.trim() : null;
      if (breakStart && breakEnd) {
        const bStart = timeToMinutes(breakStart);
        const bEnd = timeToMinutes(breakEnd);
        if (bEnd <= bStart) {
          throw new Error("Break end time must be after break start time.");
        }
      }
      return {
        day_of_week: Number(h.day_of_week),
        is_open: Boolean(h.is_open),
        open_time: h.open_time,
        close_time: h.close_time,
        break_start: breakStart || null,
        break_end: breakEnd || null,
      };
    });

    const updated = await adminUpdateBusinessHours(normalized);
    return NextResponse.json({ businessHours: updated });
  } catch (error) {
    console.error("PUT /api/admin/business-hours error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to save business hours.",
      },
      { status: 400 }
    );
  }
}
