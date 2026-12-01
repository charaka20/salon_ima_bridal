import { NextResponse } from "next/server";
import {
  BookingValidationError,
  createBridalConsultation,
} from "@/lib/booking-engine";
import { getDb, getSettingsMap } from "@/lib/db";
import { checkRateLimit, getClientIp, sanitizeText } from "@/lib/rate-limit";
import type { BridalConsultationRecord } from "@/lib/types";
import { buildBridalConsultationWhatsAppUrl } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`bridal:${ip}`, 10, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many requests. Please wait ${rate.retryAfterSeconds} seconds.`,
        },
        { status: 429 }
      );
    }

    const body = (await request.json()) as Record<string, unknown>;
    const db = getDb();

    const created = createBridalConsultation(db, {
      bridal_service_type: sanitizeText(body.bridal_service_type, 160),
      wedding_date: sanitizeText(body.wedding_date, 20),
      event_location: sanitizeText(body.event_location, 200),
      preferred_consultation_date: sanitizeText(
        body.preferred_consultation_date,
        20
      ),
      customer_name: sanitizeText(body.customer_name, 120),
      customer_mobile: sanitizeText(body.customer_mobile, 30),
      customer_whatsapp: sanitizeText(body.customer_whatsapp, 30),
      customer_email: sanitizeText(body.customer_email, 160),
      notes: sanitizeText(body.notes, 800),
    }) as unknown as BridalConsultationRecord;

    const settings = getSettingsMap(db);
    const salonWhatsappUrl = buildBridalConsultationWhatsAppUrl(
      settings.whatsapp_number || "94771234567",
      {
        consultation_ref: created.consultation_ref,
        customer_name: created.customer_name,
        bridal_service_type: created.bridal_service_type,
        wedding_date: created.wedding_date,
        event_location: created.event_location,
        preferred_consultation_date: created.preferred_consultation_date,
      },
      "to_salon"
    );

    const { internal_note: _omit, ...publicConsultation } = created;
    void _omit;

    return NextResponse.json(
      {
        consultation: publicConsultation,
        salonWhatsappUrl,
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
    console.error("POST /api/bridal-consultations error:", error);
    return NextResponse.json(
      { error: "Unable to submit bridal consultation request." },
      { status: 500 }
    );
  }
}
