import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { getDb } from "@/lib/db";
import { sanitizeText } from "@/lib/rate-limit";
import type {
  BridalConsultationRecord,
  BridalConsultationStatus,
} from "@/lib/types";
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
    const consultationId = Number(id);
    if (!Number.isInteger(consultationId) || consultationId <= 0) {
      return NextResponse.json(
        { error: "Invalid consultation ID." },
        { status: 400 }
      );
    }

    const body = (await request.json()) as Record<string, unknown>;
    const db = getDb();

    const existing = db
      .prepare("SELECT * FROM bridal_consultations WHERE id = ?")
      .get(consultationId) as unknown as BridalConsultationRecord | undefined;

    if (!existing) {
      return NextResponse.json(
        { error: "Bridal consultation not found." },
        { status: 404 }
      );
    }

    const nextStatus = body.status
      ? (sanitizeText(body.status, 30) as BridalConsultationStatus)
      : existing.status;

    if (!VALID_STATUSES.has(nextStatus)) {
      return NextResponse.json(
        { error: "Invalid consultation status." },
        { status: 400 }
      );
    }

    const nextNote =
      typeof body.internal_note === "string"
        ? sanitizeText(body.internal_note, 800)
        : existing.internal_note;

    db.prepare(
      `UPDATE bridal_consultations
       SET status = ?, internal_note = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(nextStatus, nextNote, consultationId);

    const updated = db
      .prepare("SELECT * FROM bridal_consultations WHERE id = ?")
      .get(consultationId) as unknown as BridalConsultationRecord;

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
    console.error("PATCH /api/admin/consultations/[id] error:", error);
    return NextResponse.json(
      { error: "Unable to update bridal consultation." },
      { status: 500 }
    );
  }
}
