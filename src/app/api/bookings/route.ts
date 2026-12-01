import { NextResponse } from "next/server";
import {
  attachServicesToAppointments,
  BookingValidationError,
  createAtomicBooking,
  expireStalePendingBookings,
} from "@/lib/booking-engine";
import { getDb, getSettingsMap } from "@/lib/db";
import { checkRateLimit, getClientIp, sanitizeText } from "@/lib/rate-limit";
import type { AppointmentRecord } from "@/lib/types";
import { buildOwnerBookingNotificationUrl } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const ref = sanitizeText(searchParams.get("ref"), 40).toUpperCase();
    const mobile = sanitizeText(searchParams.get("mobile"), 30).replace(/\D/g, "");

    if (!ref || mobile.length < 7) {
      return NextResponse.json(
        { error: "Please provide both your booking reference and mobile number." },
        { status: 400 }
      );
    }

    const db = getDb();
    expireStalePendingBookings(db);

    const appt = db
      .prepare("SELECT * FROM appointments WHERE UPPER(booking_ref) = ?")
      .get(ref) as unknown as Omit<AppointmentRecord, "services"> | undefined;

    if (!appt) {
      return NextResponse.json(
        { error: "No booking found with that reference and mobile number." },
        { status: 404 }
      );
    }

    const storedDigits = appt.customer_mobile.replace(/\D/g, "");
    const matchesMobile =
      storedDigits.endsWith(mobile.slice(-9)) ||
      mobile.endsWith(storedDigits.slice(-9));

    if (!matchesMobile) {
      return NextResponse.json(
        { error: "No booking found with that reference and mobile number." },
        { status: 404 }
      );
    }

    const [full] = attachServicesToAppointments(db, [appt]);
    // Omit internal_note from public customer lookup
    const { internal_note: _omit, ...publicBooking } = full;
    void _omit;

    return NextResponse.json({ appointment: publicBooking });
  } catch (error) {
    console.error("GET /api/bookings error:", error);
    return NextResponse.json(
      { error: "Unable to look up booking." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`booking:${ip}`, 15, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many booking requests. Please wait ${rate.retryAfterSeconds} seconds and try again.`,
        },
        { status: 429 }
      );
    }

    const body = (await request.json()) as Record<string, unknown>;
    const serviceIds = Array.isArray(body.service_ids)
      ? body.service_ids.map((id) => Number(id))
      : [];

    const db = getDb();
    const created = createAtomicBooking(db, {
      service_ids: serviceIds,
      appointment_date: sanitizeText(body.appointment_date, 20),
      start_time: sanitizeText(body.start_time, 10),
      customer_name: sanitizeText(body.customer_name, 120),
      customer_mobile: sanitizeText(body.customer_mobile, 30),
      customer_whatsapp: sanitizeText(body.customer_whatsapp, 30),
      customer_email: sanitizeText(body.customer_email, 160),
      customer_notes: sanitizeText(body.customer_notes, 600),
    });

    const settings = getSettingsMap(db);
    const ownerWhatsappUrl = buildOwnerBookingNotificationUrl(
      settings.whatsapp_number || "94771234567",
      {
        booking_ref: created.booking_ref,
        customer_name: created.customer_name,
        customer_whatsapp: created.customer_whatsapp,
        appointment_date: created.appointment_date,
        start_time: created.start_time,
        total_estimated_lkr: created.total_estimated_lkr,
        services: created.services.map((s) => s.service_name_snapshot),
      }
    );

    const { internal_note: _omit, ...publicAppointment } = created;
    void _omit;

    return NextResponse.json(
      {
        appointment: publicAppointment,
        ownerWhatsappUrl,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof BookingValidationError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    console.error("POST /api/bookings error:", error);
    return NextResponse.json(
      { error: "Unable to submit appointment request. Please try again." },
      { status: 500 }
    );
  }
}
