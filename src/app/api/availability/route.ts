import { NextResponse } from "next/server";
import {
  BookingValidationError,
  getAvailableTimeSlots,
} from "@/lib/booking-engine";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date") || "";
    const duration = Number(searchParams.get("duration") || "0");
    const excludeParam = searchParams.get("excludeId");
    const excludeAppointmentId = excludeParam ? Number(excludeParam) : undefined;

    const db = getDb();
    const result = getAvailableTimeSlots(db, date, duration, {
      excludeAppointmentId,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof BookingValidationError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    console.error("GET /api/availability error:", error);
    return NextResponse.json(
      { error: "Unable to check availability." },
      { status: 500 }
    );
  }
}
