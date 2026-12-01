import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { getSettingsMap } from "./db.ts";
import {
  addMinutesIso,
  getColomboNow,
  getDayOfWeek,
  isValidDateString,
  minutesToTime,
  timeToMinutes,
} from "./timezone.ts";
import type {
  AppointmentRecord,
  AppointmentServiceSnapshot,
  AppointmentStatus,
  BlockedSlotRecord,
  BusinessHourRecord,
  ServiceItem,
} from "./types";

export class BookingValidationError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 400, code = "VALIDATION_ERROR") {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class BookingConflictError extends BookingValidationError {
  constructor(message: string) {
    super(message, 409, "SLOT_CONFLICT");
  }
}

/**
 * Transitions expired pending bookings to 'expired' so their reserved time slots
 * are automatically released back into availability.
 */
export function expireStalePendingBookings(
  db: DatabaseSync,
  nowIso: string = new Date().toISOString()
): number {
  const result = db
    .prepare(
      `UPDATE appointments
       SET status = 'expired', updated_at = datetime('now')
       WHERE status = 'pending'
         AND hold_expires_at IS NOT NULL
         AND hold_expires_at <= ?`
    )
    .run(nowIso);
  return Number(result.changes);
}

export interface TimeSlotAvailability {
  start_time: string;
  end_time: string;
  available: boolean;
  reason?: string;
}

export interface DateAvailabilityResult {
  date: string;
  is_open: boolean;
  closed_reason?: string;
  open_time?: string;
  close_time?: string;
  total_duration_minutes: number;
  slots: TimeSlotAvailability[];
}

function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number
): boolean {
  return aStart < bEnd && aEnd > bStart;
}

function getBlockedIntervalsForDate(
  db: DatabaseSync,
  dateStr: string,
  hours: BusinessHourRecord,
  excludeAppointmentId?: number
): Array<{ start: number; end: number; reason: string }> {
  const intervals: Array<{ start: number; end: number; reason: string }> = [];

  if (hours.break_start && hours.break_end) {
    intervals.push({
      start: timeToMinutes(hours.break_start),
      end: timeToMinutes(hours.break_end),
      reason: "Salon break",
    });
  }

  const blockedSlots = db
    .prepare("SELECT * FROM blocked_slots WHERE slot_date = ?")
    .all(dateStr) as unknown as BlockedSlotRecord[];

  for (const bs of blockedSlots) {
    intervals.push({
      start: timeToMinutes(bs.start_time),
      end: timeToMinutes(bs.end_time),
      reason: bs.reason || "Unavailable",
    });
  }

  const activeBookings = db
    .prepare(
      `SELECT id, start_minutes, end_minutes, status
       FROM appointments
       WHERE appointment_date = ?
         AND status IN ('pending', 'confirmed')`
    )
    .all(dateStr) as Array<{
    id: number;
    start_minutes: number;
    end_minutes: number;
    status: string;
  }>;

  for (const appt of activeBookings) {
    if (excludeAppointmentId !== undefined && appt.id === excludeAppointmentId) {
      continue;
    }
    intervals.push({
      start: appt.start_minutes,
      end: appt.end_minutes,
      reason:
        appt.status === "pending"
          ? "Temporarily held by another request"
          : "Already booked",
    });
  }

  return intervals;
}

export function getAvailableTimeSlots(
  db: DatabaseSync,
  dateStr: string,
  totalDurationMinutes: number,
  options?: { now?: Date; excludeAppointmentId?: number }
): DateAvailabilityResult {
  if (!isValidDateString(dateStr)) {
    throw new BookingValidationError("Please choose a valid date (YYYY-MM-DD).");
  }
  if (!Number.isFinite(totalDurationMinutes) || totalDurationMinutes <= 0) {
    throw new BookingValidationError("Please select at least one service first.");
  }

  const referenceNow = options?.now ?? new Date();
  expireStalePendingBookings(db, referenceNow.toISOString());

  const colomboNow = getColomboNow(referenceNow);
  if (dateStr < colomboNow.dateStr) {
    return {
      date: dateStr,
      is_open: false,
      closed_reason: "Past dates cannot be booked.",
      total_duration_minutes: totalDurationMinutes,
      slots: [],
    };
  }

  const blockedDate = db
    .prepare("SELECT reason FROM blocked_dates WHERE blocked_date = ?")
    .get(dateStr) as { reason: string } | undefined;

  if (blockedDate) {
    return {
      date: dateStr,
      is_open: false,
      closed_reason: blockedDate.reason || "Salon is closed on this date.",
      total_duration_minutes: totalDurationMinutes,
      slots: [],
    };
  }

  const dayOfWeek = getDayOfWeek(dateStr);
  const hours = db
    .prepare("SELECT * FROM business_hours WHERE day_of_week = ?")
    .get(dayOfWeek) as unknown as BusinessHourRecord | undefined;

  if (!hours || !hours.is_open) {
    return {
      date: dateStr,
      is_open: false,
      closed_reason: "Salon is closed on this day of the week.",
      total_duration_minutes: totalDurationMinutes,
      slots: [],
    };
  }

  const settings = getSettingsMap(db);
  const intervalMinutes = Math.max(
    15,
    Number(settings.slot_interval_minutes || 30)
  );
  const openMinutes = timeToMinutes(hours.open_time);
  const closeMinutes = timeToMinutes(hours.close_time);
  const occupied = getBlockedIntervalsForDate(
    db,
    dateStr,
    hours,
    options?.excludeAppointmentId
  );

  // Minimum lead buffer of 15 mins when booking for today in Asia/Colombo
  const minTodayStart =
    dateStr === colomboNow.dateStr ? colomboNow.minutes + 15 : -1;

  const slots: TimeSlotAvailability[] = [];

  for (
    let start = openMinutes;
    start + totalDurationMinutes <= closeMinutes;
    start += intervalMinutes
  ) {
    const end = start + totalDurationMinutes;
    const startTime = minutesToTime(start);
    const endTime = minutesToTime(end);

    if (start < minTodayStart) {
      slots.push({
        start_time: startTime,
        end_time: endTime,
        available: false,
        reason: "Time has already passed",
      });
      continue;
    }

    const conflict = occupied.find((o) =>
      intervalsOverlap(start, end, o.start, o.end)
    );

    if (conflict) {
      slots.push({
        start_time: startTime,
        end_time: endTime,
        available: false,
        reason: conflict.reason,
      });
    } else {
      slots.push({
        start_time: startTime,
        end_time: endTime,
        available: true,
      });
    }
  }

  return {
    date: dateStr,
    is_open: true,
    open_time: hours.open_time,
    close_time: hours.close_time,
    total_duration_minutes: totalDurationMinutes,
    slots,
  };
}

export interface CreateBookingInput {
  service_ids: number[];
  appointment_date: string;
  start_time: string;
  customer_name: string;
  customer_mobile: string;
  customer_whatsapp: string;
  customer_email?: string;
  customer_notes?: string;
}

function generateBookingRef(prefix: string, dateStr: string): string {
  const compactDate = dateStr.replace(/-/g, "");
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `${prefix}-${compactDate}-${suffix}`;
}

export function attachServicesToAppointments(
  db: DatabaseSync,
  appointments: Omit<AppointmentRecord, "services">[]
): AppointmentRecord[] {
  if (appointments.length === 0) return [];
  const stmt = db.prepare(
    "SELECT * FROM appointment_services WHERE appointment_id = ? ORDER BY id ASC"
  );
  return appointments.map((appt) => ({
    ...appt,
    services: stmt.all(appt.id) as unknown as AppointmentServiceSnapshot[],
  }));
}

export function createAtomicBooking(
  db: DatabaseSync,
  input: CreateBookingInput,
  options?: { now?: Date }
): AppointmentRecord {
  const name = (input.customer_name || "").trim();
  const mobile = (input.customer_mobile || "").trim();
  const whatsapp = (input.customer_whatsapp || "").trim();
  const email = (input.customer_email || "").trim() || null;
  const notes = (input.customer_notes || "").trim();

  if (name.length < 2) {
    throw new BookingValidationError("Please enter your full name.");
  }
  if (mobile.replace(/\D/g, "").length < 9) {
    throw new BookingValidationError("Please enter a valid mobile number.");
  }
  if (whatsapp.replace(/\D/g, "").length < 9) {
    throw new BookingValidationError("Please enter a valid WhatsApp number.");
  }
  if (!isValidDateString(input.appointment_date)) {
    throw new BookingValidationError("Please select a valid appointment date.");
  }

  const uniqueServiceIds = Array.from(
    new Set((input.service_ids || []).map((id) => Number(id)).filter((id) => id > 0))
  );
  if (uniqueServiceIds.length === 0) {
    throw new BookingValidationError("Please select at least one service.");
  }

  let startMinutes: number;
  try {
    startMinutes = timeToMinutes(input.start_time);
  } catch {
    throw new BookingValidationError("Please select a valid start time.");
  }

  const referenceNow = options?.now ?? new Date();

  db.exec("BEGIN IMMEDIATE;");
  try {
    expireStalePendingBookings(db, referenceNow.toISOString());

    const placeholders = uniqueServiceIds.map(() => "?").join(",");
    const services = db
      .prepare(
        `SELECT s.*, c.is_bridal
         FROM services s
         JOIN service_categories c ON c.id = s.category_id
         WHERE s.id IN (${placeholders})`
      )
      .all(...uniqueServiceIds) as unknown as Array<
      ServiceItem & { is_bridal: number }
    >;

    if (services.length !== uniqueServiceIds.length) {
      throw new BookingValidationError(
        "One or more selected services could not be found."
      );
    }

    for (const svc of services) {
      if (!svc.is_available) {
        throw new BookingValidationError(
          `"${svc.name}" is currently unavailable. Please choose another service.`
        );
      }
      if (svc.is_bridal || svc.is_consultation) {
        throw new BookingValidationError(
          `"${svc.name}" requires a Bridal Consultation Request instead of instant slot booking.`
        );
      }
    }

    const totalDuration = services.reduce(
      (sum, s) => sum + s.duration_minutes,
      0
    );
    const totalPrice = services.reduce(
      (sum, s) => sum + (s.price_lkr ?? 0),
      0
    );

    const endMinutes = startMinutes + totalDuration;
    const endTime = minutesToTime(endMinutes);

    // Server-side availability verification inside the IMMEDIATE lock
    const availability = getAvailableTimeSlots(
      db,
      input.appointment_date,
      totalDuration,
      { now: referenceNow }
    );

    if (!availability.is_open) {
      throw new BookingConflictError(
        availability.closed_reason || "Salon is closed on the selected date."
      );
    }

    const matchingSlot = availability.slots.find(
      (s) => s.start_time === input.start_time
    );

    if (!matchingSlot || !matchingSlot.available) {
      throw new BookingConflictError(
        matchingSlot?.reason ||
          "This time slot is no longer available for the selected duration. Please pick another time."
      );
    }

    // Upsert customer record
    const existingCustomer = db
      .prepare("SELECT id FROM customers WHERE mobile = ?")
      .get(mobile) as { id: number } | undefined;

    let customerId: number;
    if (existingCustomer) {
      db.prepare(
        `UPDATE customers
         SET full_name = ?, whatsapp = ?, email = COALESCE(?, email), updated_at = datetime('now')
         WHERE id = ?`
      ).run(name, whatsapp, email, existingCustomer.id);
      customerId = existingCustomer.id;
    } else {
      const custRes = db
        .prepare(
          "INSERT INTO customers (full_name, mobile, whatsapp, email) VALUES (?, ?, ?, ?)"
        )
        .run(name, mobile, whatsapp, email);
      customerId = Number(custRes.lastInsertRowid);
    }

    const settings = getSettingsMap(db);
    const holdMinutes = Math.max(
      5,
      Number(settings.pending_hold_minutes || 30)
    );
    const holdExpiresAt = addMinutesIso(holdMinutes, referenceNow);
    const bookingRef = generateBookingRef("IMA", input.appointment_date);

    const apptRes = db
      .prepare(
        `INSERT INTO appointments (
          booking_ref, customer_id, customer_name, customer_mobile,
          customer_whatsapp, customer_email, appointment_date,
          start_time, end_time, start_minutes, end_minutes,
          total_duration_minutes, total_estimated_lkr, status,
          customer_notes, hold_expires_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
      )
      .run(
        bookingRef,
        customerId,
        name,
        mobile,
        whatsapp,
        email,
        input.appointment_date,
        input.start_time,
        endTime,
        startMinutes,
        endMinutes,
        totalDuration,
        totalPrice,
        notes,
        holdExpiresAt
      );

    const appointmentId = Number(apptRes.lastInsertRowid);
    const insertSnap = db.prepare(
      `INSERT INTO appointment_services (
        appointment_id, service_id, service_name_snapshot,
        price_lkr_snapshot, duration_minutes_snapshot, is_consultation_snapshot
      ) VALUES (?, ?, ?, ?, ?, ?)`
    );

    for (const svc of services) {
      insertSnap.run(
        appointmentId,
        svc.id,
        svc.name,
        svc.price_lkr,
        svc.duration_minutes,
        svc.is_consultation
      );
    }

    db.exec("COMMIT;");

    const created = db
      .prepare("SELECT * FROM appointments WHERE id = ?")
      .get(appointmentId) as unknown as Omit<AppointmentRecord, "services">;

    return attachServicesToAppointments(db, [created])[0];
  } catch (err) {
    try {
      db.exec("ROLLBACK;");
    } catch {
      // ignore if already rolled back
    }
    throw err;
  }
}

export type AdminAppointmentAction =
  | "confirm"
  | "decline"
  | "cancel"
  | "complete"
  | "reschedule"
  | "update_note";

export function updateAppointmentByAdmin(
  db: DatabaseSync,
  appointmentId: number,
  action: AdminAppointmentAction,
  payload?: {
    appointment_date?: string;
    start_time?: string;
    internal_note?: string;
  },
  options?: { now?: Date }
): AppointmentRecord {
  const referenceNow = options?.now ?? new Date();

  db.exec("BEGIN IMMEDIATE;");
  try {
    expireStalePendingBookings(db, referenceNow.toISOString());

    const appt = db
      .prepare("SELECT * FROM appointments WHERE id = ?")
      .get(appointmentId) as unknown as
      | Omit<AppointmentRecord, "services">
      | undefined;

    if (!appt) {
      throw new BookingValidationError("Appointment not found.", 404, "NOT_FOUND");
    }

    if (action === "update_note") {
      db.prepare(
        "UPDATE appointments SET internal_note = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(payload?.internal_note ?? "", appointmentId);
    } else if (action === "confirm") {
      if (appt.status === "declined" || appt.status === "cancelled") {
        throw new BookingValidationError(
          `Cannot confirm an appointment that is ${appt.status}.`
        );
      }
      // Verify slot doesn't overlap another active appointment
      const conflict = db
        .prepare(
          `SELECT booking_ref FROM appointments
           WHERE appointment_date = ?
             AND id != ?
             AND status IN ('pending', 'confirmed')
             AND start_minutes < ?
             AND end_minutes > ?`
        )
        .get(
          appt.appointment_date,
          appointmentId,
          appt.end_minutes,
          appt.start_minutes
        ) as { booking_ref: string } | undefined;

      if (conflict) {
        throw new BookingConflictError(
          `Cannot confirm: overlaps with appointment ${conflict.booking_ref}.`
        );
      }

      db.prepare(
        `UPDATE appointments
         SET status = 'confirmed',
             hold_expires_at = NULL,
             internal_note = COALESCE(?, internal_note),
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(payload?.internal_note ?? null, appointmentId);
    } else if (action === "decline" || action === "cancel") {
      const targetStatus: AppointmentStatus =
        action === "decline" ? "declined" : "cancelled";
      db.prepare(
        `UPDATE appointments
         SET status = ?,
             hold_expires_at = NULL,
             internal_note = COALESCE(?, internal_note),
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(targetStatus, payload?.internal_note ?? null, appointmentId);
    } else if (action === "complete") {
      db.prepare(
        `UPDATE appointments
         SET status = 'completed',
             hold_expires_at = NULL,
             internal_note = COALESCE(?, internal_note),
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(payload?.internal_note ?? null, appointmentId);
    } else if (action === "reschedule") {
      const newDate = payload?.appointment_date || appt.appointment_date;
      const newStartTime = payload?.start_time || appt.start_time;

      if (!isValidDateString(newDate)) {
        throw new BookingValidationError("Invalid reschedule date.");
      }

      const availability = getAvailableTimeSlots(
        db,
        newDate,
        appt.total_duration_minutes,
        { now: referenceNow, excludeAppointmentId: appointmentId }
      );
      if (!availability.is_open) {
        throw new BookingConflictError(
          availability.closed_reason || "Salon is closed on the chosen date."
        );
      }

      const slot = availability.slots.find((s) => s.start_time === newStartTime);
      if (!slot || !slot.available) {
        throw new BookingConflictError(
          slot?.reason || "Requested reschedule slot is not available."
        );
      }

      const newStartMins = timeToMinutes(newStartTime);
      const newEndMins = newStartMins + appt.total_duration_minutes;
      const newEndTime = minutesToTime(newEndMins);

      db.prepare(
        `UPDATE appointments
         SET appointment_date = ?,
             start_time = ?,
             end_time = ?,
             start_minutes = ?,
             end_minutes = ?,
             status = 'confirmed',
             hold_expires_at = NULL,
             internal_note = COALESCE(?, internal_note),
             updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        newDate,
        newStartTime,
        newEndTime,
        newStartMins,
        newEndMins,
        payload?.internal_note ?? null,
        appointmentId
      );
    }

    db.exec("COMMIT;");
    const updated = db
      .prepare("SELECT * FROM appointments WHERE id = ?")
      .get(appointmentId) as unknown as Omit<AppointmentRecord, "services">;
    return attachServicesToAppointments(db, [updated])[0];
  } catch (err) {
    try {
      db.exec("ROLLBACK;");
    } catch {
      // ignore
    }
    throw err;
  }
}

export interface CreateBridalConsultationInput {
  bridal_service_type: string;
  wedding_date: string;
  event_location: string;
  preferred_consultation_date: string;
  customer_name: string;
  customer_mobile: string;
  customer_whatsapp: string;
  customer_email?: string;
  notes?: string;
}

export function createBridalConsultation(
  db: DatabaseSync,
  input: CreateBridalConsultationInput
) {
  const name = (input.customer_name || "").trim();
  const mobile = (input.customer_mobile || "").trim();
  const whatsapp = (input.customer_whatsapp || "").trim();
  const serviceType = (input.bridal_service_type || "").trim();
  const location = (input.event_location || "").trim();

  if (name.length < 2) {
    throw new BookingValidationError("Please enter your full name.");
  }
  if (!serviceType) {
    throw new BookingValidationError("Please choose a bridal service type.");
  }
  if (!isValidDateString(input.wedding_date)) {
    throw new BookingValidationError("Please choose a valid wedding date.");
  }
  if (!isValidDateString(input.preferred_consultation_date)) {
    throw new BookingValidationError(
      "Please choose a valid preferred consultation date."
    );
  }
  if (location.length < 2) {
    throw new BookingValidationError("Please enter your event location.");
  }
  if (mobile.replace(/\D/g, "").length < 9 || whatsapp.replace(/\D/g, "").length < 9) {
    throw new BookingValidationError(
      "Please provide valid mobile and WhatsApp numbers."
    );
  }

  const ref = generateBookingRef("BRD", input.wedding_date);
  const res = db
    .prepare(
      `INSERT INTO bridal_consultations (
        consultation_ref, bridal_service_type, wedding_date, event_location,
        preferred_consultation_date, customer_name, customer_mobile,
        customer_whatsapp, customer_email, notes, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
    )
    .run(
      ref,
      serviceType,
      input.wedding_date,
      location,
      input.preferred_consultation_date,
      name,
      mobile,
      whatsapp,
      (input.customer_email || "").trim() || null,
      (input.notes || "").trim()
    );

  return db
    .prepare("SELECT * FROM bridal_consultations WHERE id = ?")
    .get(Number(res.lastInsertRowid));
}
