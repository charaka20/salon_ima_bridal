import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { getDb } from "@/lib/db";
import { sanitizeText } from "@/lib/rate-limit";
import { isValidDateString } from "@/lib/timezone";
import type { BlockedDateRecord } from "@/lib/types";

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

    const db = getDb();
    db.prepare(
      `INSERT INTO blocked_dates (blocked_date, reason)
       VALUES (?, ?)
       ON CONFLICT(blocked_date) DO UPDATE SET reason = excluded.reason`
    ).run(blockedDate, reason);

    const record = db
      .prepare("SELECT * FROM blocked_dates WHERE blocked_date = ?")
      .get(blockedDate) as unknown as BlockedDateRecord;

    return NextResponse.json({ blockedDate: record }, { status: 201 });
  } catch (error) {
    console.error("POST /api/admin/blocked-dates error:", error);
    return NextResponse.json(
      { error: "Unable to block date." },
      { status: 500 }
    );
  }
}
