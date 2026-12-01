import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { BookingValidationError } from "@/lib/booking-engine";
import { sanitizeText } from "@/lib/rate-limit";
import { adminUpdateConsultation } from "@/lib/salon-service";
import type { BridalConsultationStatus } from "@/lib/types";
import { buildBridalConsultationWhatsAppUrl } from "@/lib/whatsapp";

const VALID_STATUSES = new Set<BridalConsultationStatus>([
  "pending",
  "contacted",
  "confirmed",
  "declined",
  "completed",
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    if (!id || !id.trim()) {
      return NextResponse.json(
        { error: "Invalid consultation ID." },
        { status: 400 }
      );
    }

    const body = (await request.json()) as Record<string, unknown>;
    const nextStatus = body.status
      ? (sanitizeText(body.status, 30) as BridalConsultationStatus)
      : undefined;

    if (nextStatus && !VALID_STATUSES.has(nextStatus)) {
      return NextResponse.json(
        { error: "Invalid consultation status." },
        { status: 400 }
      );
    }

    const nextNote =
      typeof body.internal_note === "string"
        ? sanitizeText(body.internal_note, 800)
        : undefined;

    const updated = await adminUpdateConsultation(
      id.trim(),
      nextStatus,
      nextNote
    );

    const whatsappUrl = buildBridalConsultationWhatsAppUrl(
      updated.customer_whatsapp,
      {
        consultation_ref: updated.consultation_ref,
        customer_name: updated.customer_name,
        bridal_service_type: updated.bridal_service_type,
        wedding_date: updated.wedding_date,
        event_location: updated.event_location,
        preferred_consultation_date: updated.preferred_consultation_date,
      },
      "to_customer"
    );

    return NextResponse.json({ consultation: updated, whatsappUrl });
  } catch (error) {
    if (error instanceof BookingValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("PATCH /api/admin/consultations/[id] error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to update bridal consultation.",
      },
      { status: 500 }
    );
  }
}
