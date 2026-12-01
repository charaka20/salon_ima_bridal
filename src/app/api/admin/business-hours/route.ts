import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { getDb } from "@/lib/db";
import { timeToMinutes } from "@/lib/timezone";
import type { BusinessHourRecord } from "@/lib/types";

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

    const db = getDb();
    const stmt = db.prepare(
      `UPDATE business_hours
       SET is_open = ?, open_time = ?, close_time = ?, break_start = ?, break_end = ?
       WHERE day_of_week = ?`
    );

    db.exec("BEGIN IMMEDIATE;");
    try {
      for (const h of body.hours) {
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
        stmt.run(
          h.is_open ? 1 : 0,
          h.open_time,
          h.close_time,
          breakStart || null,
          breakEnd || null,
          Number(h.day_of_week)
        );
      }
      db.exec("COMMIT;");
    } catch (innerErr) {
      db.exec("ROLLBACK;");
      throw innerErr;
    }

    const updated = db
      .prepare("SELECT * FROM business_hours ORDER BY day_of_week ASC")
      .all() as unknown as BusinessHourRecord[];

    return NextResponse.json({ businessHours: updated });
  } catch (error) {
    console.error("PUT /api/admin/business-hours error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Unable to save business hours.",
      },
      { status: 400 }
    );
  }
}
