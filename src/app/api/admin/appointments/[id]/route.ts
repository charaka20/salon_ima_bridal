import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import {
  type AdminAppointmentAction,
  BookingValidationError,
  updateAppointmentByAdmin,
} from "@/lib/booking-engine";
import { getDb } from "@/lib/db";
import { sanitizeText } from "@/lib/rate-limit";
import { buildCustomerStatusWhatsAppUrl } from "@/lib/whatsapp";

const VALID_ACTIONS = new Set<AdminAppointmentAction>([
  "confirm",
  "decline",
  "cancel",
  "complete",
  "reschedule",
  "update_note",
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireAdmin();
  if (errorResponse) return errorResponse;

  try {
    const { id } = await context.params;
    const appointmentId = Number(id);
    if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
      return NextResponse.json(
        { error: "Invalid appointment ID." },
        { status: 400 }
      );
    }

    const body = (await request.json()) as Record<string, unknown>;
    const action = sanitizeText(body.action, 30) as AdminAppointmentAction;
    if (!VALID_ACTIONS.has(action)) {
      return NextResponse.json(
        { error: "Unsupported appointment action." },
        { status: 400 }
      );
    }

    const db = getDb();
    const updated = updateAppointmentByAdmin(db, appointmentId, action, {
      appointment_date: body.appointment_date
        ? sanitizeText(body.appointment_date, 20)
        : undefined,
      start_time: body.start_time
        ? sanitizeText(body.start_time, 10)
        : undefined,
      internal_note:
        typeof body.internal_note === "string"
          ? sanitizeText(body.internal_note, 800)
          : undefined,
    });

    const whatsappInfo = {
      booking_ref: updated.booking_ref,
      customer_name: updated.customer_name,
      customer_whatsapp: updated.customer_whatsapp,
      appointment_date: updated.appointment_date,
      start_time: updated.start_time,
      total_estimated_lkr: updated.total_estimated_lkr,
      services: updated.services.map((s) => s.service_name_snapshot),
    };

    const whatsappUrls = {
      confirmed: buildCustomerStatusWhatsAppUrl("confirmed", whatsappInfo),
      declined: buildCustomerStatusWhatsAppUrl("declined", whatsappInfo),
      rescheduled: buildCustomerStatusWhatsAppUrl("rescheduled", whatsappInfo),
      reminder: buildCustomerStatusWhatsAppUrl("reminder", whatsappInfo),
    };

    return NextResponse.json({
      appointment: updated,
      whatsappUrls,
    });
  } catch (error) {
    if (error instanceof BookingValidationError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    console.error("PATCH /api/admin/appointments/[id] error:", error);
    return NextResponse.json(
      { error: "Unable to update appointment." },
      { status: 500 }
    );
  }
}
