import assert from "node:assert/strict";
import test from "node:test";
import { createSessionToken, verifyPassword, verifySessionToken } from "../src/lib/auth.ts";
import {
  BookingConflictError,
  BookingValidationError,
  createAtomicBooking,
  createBridalConsultation,
  expireStalePendingBookings,
  getAvailableTimeSlots,
  updateAppointmentByAdmin,
} from "../src/lib/booking-engine.ts";
import { createDatabaseConnection } from "../src/lib/db.ts";
import { formatDuration, formatLkr, getColomboNow } from "../src/lib/timezone.ts";

function setupFreshTestDb() {
  return createDatabaseConnection(":memory:");
}

function getFutureOpenDate(daysAhead = 5): string {
  const now = new Date();
  now.setUTCDate(now.getUTCDate() + daysAhead);
  return getColomboNow(now).dateStr;
}

test("1 & 2. Multiple services calculate exact combined LKR price and duration", () => {
  const db = setupFreshTestDb();
  const targetDate = getFutureOpenDate(4);

  const hairColour = db
    .prepare("SELECT id FROM services WHERE name = ?")
    .get("Hair colouring") as { id: number };
  const hairWash = db
    .prepare("SELECT id FROM services WHERE name = ?")
    .get("Hair washing") as { id: number };
  const hairStyle = db
    .prepare("SELECT id FROM services WHERE name = ?")
    .get("Hair styling") as { id: number };

  const booking = createAtomicBooking(db, {
    service_ids: [hairColour.id, hairWash.id, hairStyle.id],
    appointment_date: targetDate,
    start_time: "10:00",
    customer_name: "Nethmi Perera",
    customer_mobile: "0771234567",
    customer_whatsapp: "0771234567",
  });

  // 120 + 45 + 60 = 225 min (3 hrs 45 min), 8000 + 1000 + 2500 = 11500
  assert.equal(booking.total_duration_minutes, 225);
  assert.equal(formatDuration(booking.total_duration_minutes), "3 hrs 45 min");
  assert.equal(booking.total_estimated_lkr, 11500);
  assert.equal(formatLkr(booking.total_estimated_lkr), "LKR 11,500");
  assert.equal(booking.end_time, "13:45");
  assert.equal(booking.status, "pending");
  assert.ok(booking.booking_ref.startsWith("IMA-"));
  assert.equal(booking.services.length, 3);
});

test("3. Closed weekdays, blocked holiday dates, and past dates are disabled", () => {
  const db = setupFreshTestDb();
  const futureDate = getFutureOpenDate(7);

  // Past date check
  const pastRes = getAvailableTimeSlots(db, "2020-01-15", 60);
  assert.equal(pastRes.is_open, false);
  assert.equal(pastRes.slots.length, 0);

  // Block future date as a Poya holiday
  db.prepare("INSERT INTO blocked_dates (blocked_date, reason) VALUES (?, ?)").run(
    futureDate,
    "Full Moon Poya Day"
  );
  const holidayRes = getAvailableTimeSlots(db, futureDate, 60);
  assert.equal(holidayRes.is_open, false);
  assert.match(holidayRes.closed_reason || "", /Poya/);

  // Close a weekday
  const anotherDate = getFutureOpenDate(8);
  const [y, m, d] = anotherDate.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  db.prepare("UPDATE business_hours SET is_open = 0 WHERE day_of_week = ?").run(dow);
  const closedWeekdayRes = getAvailableTimeSlots(db, anotherDate, 60);
  assert.equal(closedWeekdayRes.is_open, false);
});

test("4. Time slots ensure sufficient uninterrupted time before closing", () => {
  const db = setupFreshTestDb();
  const openDate = getFutureOpenDate(6);

  // Force 09:00 - 18:00 open hours for that day
  const [y, m, d] = openDate.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  db.prepare(
    "UPDATE business_hours SET is_open = 1, open_time = '09:00', close_time = '18:00' WHERE day_of_week = ?"
  ).run(dow);

  // 3-hour (180 min) duration: last valid start is 15:00 (ends at 18:00)
  const avail = getAvailableTimeSlots(db, openDate, 180);
  assert.equal(avail.is_open, true);
  const slot1500 = avail.slots.find((s) => s.start_time === "15:00");
  const slot1530 = avail.slots.find((s) => s.start_time === "15:30");
  assert.ok(slot1500 && slot1500.available);
  assert.equal(slot1530, undefined);
});

test("5 & 6. Overlapping booking is rejected while pending/confirmed slot is held", () => {
  const db = setupFreshTestDb();
  const openDate = getFutureOpenDate(5);
  const [y, m, d] = openDate.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  db.prepare(
    "UPDATE business_hours SET is_open = 1, open_time = '09:00', close_time = '18:00' WHERE day_of_week = ?"
  ).run(dow);

  const hairColour = db
    .prepare("SELECT id FROM services WHERE name = ?")
    .get("Hair colouring") as { id: number }; // 120 min

  // Book 10:00 - 12:00
  createAtomicBooking(db, {
    service_ids: [hairColour.id],
    appointment_date: openDate,
    start_time: "10:00",
    customer_name: "Guest One",
    customer_mobile: "0771111111",
    customer_whatsapp: "0771111111",
  });

  // Attempt overlapping 11:00 - 13:00
  assert.throws(
    () =>
      createAtomicBooking(db, {
        service_ids: [hairColour.id],
        appointment_date: openDate,
        start_time: "11:00",
        customer_name: "Guest Two",
        customer_mobile: "0772222222",
        customer_whatsapp: "0772222222",
      }),
    BookingConflictError
  );

  // Non-overlapping 12:00 - 14:00 succeeds
  const second = createAtomicBooking(db, {
    service_ids: [hairColour.id],
    appointment_date: openDate,
    start_time: "12:00",
    customer_name: "Guest Three",
    customer_mobile: "0773333333",
    customer_whatsapp: "0773333333",
  });
  assert.equal(second.status, "pending");
});

test("7, 8 & 9. Confirm, decline releases slot, and 30-min pending hold expiration releases slot", () => {
  const db = setupFreshTestDb();
  const openDate = getFutureOpenDate(5);
  const [y, m, d] = openDate.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  db.prepare(
    "UPDATE business_hours SET is_open = 1, open_time = '09:00', close_time = '18:00' WHERE day_of_week = ?"
  ).run(dow);

  const facial = db
    .prepare("SELECT id FROM services WHERE name = ?")
    .get("Facial treatment") as { id: number }; // 60 min

  const t0 = new Date();
  const pending1 = createAtomicBooking(
    db,
    {
      service_ids: [facial.id],
      appointment_date: openDate,
      start_time: "09:30",
      customer_name: "Dilani",
      customer_mobile: "0774444444",
      customer_whatsapp: "0774444444",
    },
    { now: t0 }
  );

  // Admin declines -> slot 09:30 is immediately released
  const declined = updateAppointmentByAdmin(db, Number(pending1.id), "decline");
  assert.equal(declined.status, "declined");
  assert.equal(declined.hold_expires_at, null);

  // Another guest can now book 09:30
  const pending2 = createAtomicBooking(
    db,
    {
      service_ids: [facial.id],
      appointment_date: openDate,
      start_time: "09:30",
      customer_name: "Tharushi",
      customer_mobile: "0775555555",
      customer_whatsapp: "0775555555",
    },
    { now: t0 }
  );
  assert.equal(pending2.status, "pending");

  // Simulate 31 minutes elapsing -> pending2 expires and releases 09:30
  const t31 = new Date(t0.getTime() + 31 * 60_000);
  const expiredCount = expireStalePendingBookings(db, t31.toISOString());
  assert.equal(expiredCount, 1);

  const pending3 = createAtomicBooking(
    db,
    {
      service_ids: [facial.id],
      appointment_date: openDate,
      start_time: "09:30",
      customer_name: "Kavindi",
      customer_mobile: "0776666666",
      customer_whatsapp: "0776666666",
    },
    { now: t31 }
  );

  // Admin confirms pending3
  const confirmed = updateAppointmentByAdmin(db, Number(pending3.id), "confirm", {
    internal_note: "VIP guest confirmed",
  });
  assert.equal(confirmed.status, "confirmed");
  assert.equal(confirmed.hold_expires_at, null);
  assert.equal(confirmed.internal_note, "VIP guest confirmed");
});

test("10. Changing a service price applies to future bookings while existing bookings retain snapshot", () => {
  const db = setupFreshTestDb();
  const openDate = getFutureOpenDate(6);
  const facial = db
    .prepare("SELECT id, price_lkr FROM services WHERE name = ?")
    .get("Facial treatment") as { id: number; price_lkr: number };

  assert.equal(facial.price_lkr, 3500);

  const firstBooking = createAtomicBooking(db, {
    service_ids: [facial.id],
    appointment_date: openDate,
    start_time: "10:00",
    customer_name: "Existing Guest",
    customer_mobile: "0777777777",
    customer_whatsapp: "0777777777",
  });
  assert.equal(firstBooking.total_estimated_lkr, 3500);

  // Owner updates price from 3500 to 4200
  db.prepare("UPDATE services SET price_lkr = 4200 WHERE id = ?").run(facial.id);

  const secondBooking = createAtomicBooking(db, {
    service_ids: [facial.id],
    appointment_date: openDate,
    start_time: "12:00",
    customer_name: "Future Guest",
    customer_mobile: "0778888888",
    customer_whatsapp: "0778888888",
  });
  assert.equal(secondBooking.total_estimated_lkr, 4200);

  // Re-fetch first booking to verify original snapshot price is preserved
  const reloadedFirst = db
    .prepare("SELECT total_estimated_lkr FROM appointments WHERE id = ?")
    .get(firstBooking.id) as { total_estimated_lkr: number };
  assert.equal(reloadedFirst.total_estimated_lkr, 3500);
});

test("11 & 12. Admin authentication & Bridal consultation workflow remain separate and protected", () => {
  const db = setupFreshTestDb();
  const adminRow = db
    .prepare("SELECT id, email, name, password_hash, role FROM admins LIMIT 1")
    .get() as {
    id: number;
    email: string;
    name: string;
    password_hash: string;
    role: string;
  };

  assert.ok(verifyPassword("SalonIma@2026", adminRow.password_hash));
  assert.equal(verifyPassword("wrong-password", adminRow.password_hash), false);

  const token = createSessionToken({
    adminId: adminRow.id,
    email: adminRow.email,
    name: adminRow.name,
    role: adminRow.role,
  });
  const verified = verifySessionToken(token);
  assert.ok(verified);
  assert.equal(verified.email, adminRow.email);
  assert.equal(verifySessionToken(`${token}tampered`), null);

  // Bridal service cannot be booked through regular appointment flow
  const kandyan = db
    .prepare("SELECT id FROM services WHERE name = ?")
    .get("Kandyan bridal dressing") as { id: number };
  const openDate = getFutureOpenDate(6);
  assert.throws(
    () =>
      createAtomicBooking(db, {
        service_ids: [kandyan.id],
        appointment_date: openDate,
        start_time: "10:00",
        customer_name: "Bride",
        customer_mobile: "0779999999",
        customer_whatsapp: "0779999999",
      }),
    BookingValidationError
  );

  // Bridal consultation request succeeds via separate workflow
  const consult = createBridalConsultation(db, {
    bridal_service_type: "Kandyan bridal dressing",
    wedding_date: getFutureOpenDate(90),
    event_location: "Avissawella",
    preferred_consultation_date: getFutureOpenDate(10),
    customer_name: "Sanduni",
    customer_mobile: "0779999999",
    customer_whatsapp: "0779999999",
  }) as { consultation_ref: string; status: string };
  assert.ok(consult.consultation_ref.startsWith("BRD-"));
  assert.equal(consult.status, "pending");
});
