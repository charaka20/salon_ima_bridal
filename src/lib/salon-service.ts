import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isSupabaseConfigured } from "@/utils/supabase/admin";
import { verifyPassword } from "./auth";
import {
  type AdminAppointmentAction,
  attachServicesToAppointments,
  createAtomicBooking,
  createBridalConsultation,
  expireStalePendingBookings,
  getAvailableTimeSlots,
  updateAppointmentByAdmin,
  type CreateBookingInput,
  type CreateBridalConsultationInput,
  type DateAvailabilityResult,
} from "./booking-engine";
import { getDb, getSettingsMap } from "./db";
import {
  getAdminDashboardData,
  getPublicSalonData,
  type AdminDashboardData,
  type PublicSalonData,
} from "./salon-queries";
import {
  addBlockedDateSupabase,
  addBlockedSlotSupabase,
  addGalleryImageSupabase,
  addOfferSupabase,
  addTestimonialSupabase,
  createAtomicBookingSupabase,
  createBridalConsultationSupabase,
  createServiceSupabase,
  deleteBlockedDateSupabase,
  deleteBlockedSlotSupabase,
  deleteGalleryImageSupabase,
  deleteOfferSupabase,
  deleteServiceSupabase,
  deleteTestimonialSupabase,
  getAdminDashboardDataSupabase,
  getAvailableTimeSlotsSupabase,
  getPublicSalonDataSupabase,
  lookupCustomerBookingSupabase,
  updateAppointmentByAdminSupabase,
  updateBusinessHoursSupabase,
  updateConsultationByAdminSupabase,
  updateOfferSupabase,
  updateServiceSupabase,
  updateSettingsSupabase,
  updateTestimonialSupabase,
  verifyAdminLoginSupabase,
} from "./supabase-store";
import type {
  AppointmentRecord,
  BlockedDateRecord,
  BlockedSlotRecord,
  BridalConsultationRecord,
  BridalConsultationStatus,
  BusinessHourRecord,
  GalleryImageRecord,
  SalonSettingsMap,
  ServiceItem,
  SpecialOfferRecord,
  TestimonialRecord,
} from "./types";

export async function fetchPublicSalonData(): Promise<PublicSalonData> {
  if (isSupabaseConfigured()) {
    return getPublicSalonDataSupabase();
  }
  return getPublicSalonData(getDb());
}

export async function fetchAvailability(
  dateStr: string,
  durationMinutes: number,
  excludeAppointmentId?: string | number
): Promise<DateAvailabilityResult> {
  if (isSupabaseConfigured()) {
    return getAvailableTimeSlotsSupabase(dateStr, durationMinutes, {
      excludeAppointmentId,
    });
  }
  return getAvailableTimeSlots(getDb(), dateStr, durationMinutes, {
    excludeAppointmentId:
      excludeAppointmentId !== undefined ? Number(excludeAppointmentId) : undefined,
  });
}

export async function fetchSalonSettings(): Promise<SalonSettingsMap> {
  if (isSupabaseConfigured()) {
    const data = await getPublicSalonDataSupabase();
    return data.settings;
  }
  return getSettingsMap(getDb());
}

export async function submitCustomerBooking(
  input: CreateBookingInput
): Promise<AppointmentRecord> {
  if (isSupabaseConfigured()) {
    return createAtomicBookingSupabase(input);
  }
  return createAtomicBooking(getDb(), input);
}

export async function lookupCustomerBooking(
  ref: string,
  mobileDigits: string
): Promise<Omit<AppointmentRecord, "internal_note"> | null> {
  if (isSupabaseConfigured()) {
    return lookupCustomerBookingSupabase(ref, mobileDigits);
  }
  const db = getDb();
  expireStalePendingBookings(db);
  const appt = db
    .prepare("SELECT * FROM appointments WHERE UPPER(booking_ref) = ?")
    .get(ref.toUpperCase()) as unknown as
    | Omit<AppointmentRecord, "services">
    | undefined;
  if (!appt) return null;

  const storedDigits = appt.customer_mobile.replace(/\D/g, "");
  const matchesMobile =
    storedDigits.endsWith(mobileDigits.slice(-9)) ||
    mobileDigits.endsWith(storedDigits.slice(-9));
  if (!matchesMobile) return null;

  const [full] = attachServicesToAppointments(db, [appt]);
  const { internal_note: _omit, ...publicBooking } = full;
  void _omit;
  return publicBooking;
}

export async function submitBridalConsultation(
  input: CreateBridalConsultationInput
): Promise<BridalConsultationRecord> {
  if (isSupabaseConfigured()) {
    return createBridalConsultationSupabase(input);
  }
  return createBridalConsultation(
    getDb(),
    input
  ) as unknown as BridalConsultationRecord;
}

export async function authenticateAdmin(
  email: string,
  password: string
): Promise<{
  id: string | number;
  email: string;
  name: string;
  role: string;
} | null> {
  if (isSupabaseConfigured()) {
    return verifyAdminLoginSupabase(email, password);
  }
  const db = getDb();
  const admin = db
    .prepare("SELECT id, email, name, password_hash, role FROM admins WHERE email = ?")
    .get(email.toLowerCase()) as
    | {
        id: number;
        email: string;
        name: string;
        password_hash: string;
        role: string;
      }
    | undefined;
  if (!admin || !verifyPassword(password, admin.password_hash)) {
    return null;
  }
  return {
    id: admin.id,
    email: admin.email,
    name: admin.name,
    role: admin.role,
  };
}

export async function fetchAdminDashboard(): Promise<AdminDashboardData> {
  if (isSupabaseConfigured()) {
    return getAdminDashboardDataSupabase();
  }
  return getAdminDashboardData(getDb());
}

export async function adminUpdateAppointment(
  appointmentId: string,
  action: AdminAppointmentAction,
  payload?: {
    appointment_date?: string;
    start_time?: string;
    internal_note?: string;
  }
): Promise<AppointmentRecord> {
  if (isSupabaseConfigured()) {
    return updateAppointmentByAdminSupabase(appointmentId, action, payload);
  }
  const numericId = Number(appointmentId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new Error("Invalid appointment ID.");
  }
  return updateAppointmentByAdmin(getDb(), numericId, action, payload);
}

export async function adminUpdateConsultation(
  id: string,
  status?: BridalConsultationStatus,
  internalNote?: string
): Promise<BridalConsultationRecord> {
  if (isSupabaseConfigured()) {
    return updateConsultationByAdminSupabase(id, status, internalNote);
  }
  const db = getDb();
  const numericId = Number(id);
  const existing = db
    .prepare("SELECT * FROM bridal_consultations WHERE id = ?")
    .get(numericId) as unknown as BridalConsultationRecord | undefined;
  if (!existing) {
    throw new Error("Bridal consultation not found.");
  }
  db.prepare(
    `UPDATE bridal_consultations
     SET status = ?, internal_note = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(status ?? existing.status, internalNote ?? existing.internal_note, numericId);
  return db
    .prepare("SELECT * FROM bridal_consultations WHERE id = ?")
    .get(numericId) as unknown as BridalConsultationRecord;
}

export async function adminCreateService(input: {
  category_id: number;
  name: string;
  description: string;
  duration_minutes: number;
  price_lkr: number | null;
  is_consultation: boolean;
  is_available: boolean;
}): Promise<ServiceItem> {
  if (isSupabaseConfigured()) {
    return createServiceSupabase(input);
  }
  const db = getDb();
  const maxSort = db
    .prepare(
      "SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM services WHERE category_id = ?"
    )
    .get(input.category_id) as { max_sort: number };
  const res = db
    .prepare(
      `INSERT INTO services
        (category_id, name, description, duration_minutes, price_lkr, is_consultation, is_available, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.category_id,
      input.name,
      input.description,
      input.duration_minutes,
      input.price_lkr,
      input.is_consultation ? 1 : 0,
      input.is_available ? 1 : 0,
      maxSort.max_sort + 1
    );
  return db
    .prepare(
      `SELECT s.*, c.slug AS category_slug, c.name AS category_name
       FROM services s JOIN service_categories c ON c.id = s.category_id
       WHERE s.id = ?`
    )
    .get(Number(res.lastInsertRowid)) as unknown as ServiceItem;
}

export async function adminUpdateService(
  serviceId: number,
  patch: Partial<{
    category_id: number;
    name: string;
    description: string;
    duration_minutes: number;
    price_lkr: number | null;
    is_consultation: boolean;
    is_available: boolean;
  }>
): Promise<ServiceItem | null> {
  if (isSupabaseConfigured()) {
    return updateServiceSupabase(serviceId, patch);
  }
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM services WHERE id = ?")
    .get(serviceId) as unknown as ServiceItem | undefined;
  if (!existing) return null;

  const isConsultation =
    patch.is_consultation !== undefined
      ? patch.is_consultation
        ? 1
        : 0
      : existing.is_consultation;
  const priceLkr = isConsultation
    ? null
    : patch.price_lkr !== undefined
      ? patch.price_lkr
      : existing.price_lkr;

  db.prepare(
    `UPDATE services
     SET category_id = ?, name = ?, description = ?, duration_minutes = ?,
         price_lkr = ?, is_consultation = ?, is_available = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    patch.category_id ?? existing.category_id,
    patch.name ?? existing.name,
    patch.description ?? existing.description,
    patch.duration_minutes ?? existing.duration_minutes,
    priceLkr,
    isConsultation,
    patch.is_available !== undefined
      ? patch.is_available
        ? 1
        : 0
      : existing.is_available,
    serviceId
  );

  return db
    .prepare(
      `SELECT s.*, c.slug AS category_slug, c.name AS category_name
       FROM services s JOIN service_categories c ON c.id = s.category_id
       WHERE s.id = ?`
    )
    .get(serviceId) as unknown as ServiceItem;
}

export async function adminDeleteService(serviceId: number): Promise<boolean> {
  if (isSupabaseConfigured()) {
    await deleteServiceSupabase(serviceId);
    return true;
  }
  const res = getDb().prepare("DELETE FROM services WHERE id = ?").run(serviceId);
  return res.changes > 0;
}

export async function adminUpdateBusinessHours(
  hours: Array<{
    day_of_week: number;
    is_open: boolean;
    open_time: string;
    close_time: string;
    break_start: string | null;
    break_end: string | null;
  }>
): Promise<BusinessHourRecord[]> {
  if (isSupabaseConfigured()) {
    return updateBusinessHoursSupabase(hours);
  }
  const db = getDb();
  const stmt = db.prepare(
    `UPDATE business_hours
     SET is_open = ?, open_time = ?, close_time = ?, break_start = ?, break_end = ?
     WHERE day_of_week = ?`
  );
  db.exec("BEGIN IMMEDIATE;");
  try {
    for (const h of hours) {
      stmt.run(
        h.is_open ? 1 : 0,
        h.open_time,
        h.close_time,
        h.break_start,
        h.break_end,
        h.day_of_week
      );
    }
    db.exec("COMMIT;");
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }
  return db
    .prepare("SELECT * FROM business_hours ORDER BY day_of_week ASC")
    .all() as unknown as BusinessHourRecord[];
}

export async function adminAddBlockedDate(
  blockedDate: string,
  reason: string
): Promise<BlockedDateRecord> {
  if (isSupabaseConfigured()) {
    return addBlockedDateSupabase(blockedDate, reason);
  }
  const db = getDb();
  db.prepare(
    `INSERT INTO blocked_dates (blocked_date, reason)
     VALUES (?, ?)
     ON CONFLICT(blocked_date) DO UPDATE SET reason = excluded.reason`
  ).run(blockedDate, reason);
  return db
    .prepare("SELECT * FROM blocked_dates WHERE blocked_date = ?")
    .get(blockedDate) as unknown as BlockedDateRecord;
}

export async function adminDeleteBlockedDate(id: number): Promise<boolean> {
  if (isSupabaseConfigured()) {
    await deleteBlockedDateSupabase(id);
    return true;
  }
  const res = getDb()
    .prepare("DELETE FROM blocked_dates WHERE id = ?")
    .run(id);
  return res.changes > 0;
}

export async function adminAddBlockedSlot(input: {
  slot_date: string;
  start_time: string;
  end_time: string;
  reason: string;
}): Promise<BlockedSlotRecord> {
  if (isSupabaseConfigured()) {
    return addBlockedSlotSupabase(input);
  }
  const db = getDb();
  const res = db
    .prepare(
      "INSERT INTO blocked_slots (slot_date, start_time, end_time, reason) VALUES (?, ?, ?, ?)"
    )
    .run(input.slot_date, input.start_time, input.end_time, input.reason);
  return db
    .prepare("SELECT * FROM blocked_slots WHERE id = ?")
    .get(Number(res.lastInsertRowid)) as unknown as BlockedSlotRecord;
}

export async function adminDeleteBlockedSlot(id: number): Promise<boolean> {
  if (isSupabaseConfigured()) {
    await deleteBlockedSlotSupabase(id);
    return true;
  }
  const res = getDb()
    .prepare("DELETE FROM blocked_slots WHERE id = ?")
    .run(id);
  return res.changes > 0;
}

export async function adminAddGalleryImage(input: {
  title: string;
  category: string;
  alt_text: string;
  image_url?: string;
  file?: File | null;
}): Promise<GalleryImageRecord> {
  if (isSupabaseConfigured()) {
    return addGalleryImageSupabase(input);
  }
  let finalUrl = input.image_url || "";
  if (input.file && input.file.size > 0) {
    const ext = path.extname(input.file.name).toLowerCase() || ".jpg";
    const uploadsDir = path.join(process.cwd(), "data", "uploads");
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    const safeFileName = `gallery-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${ext}`;
    const buffer = Buffer.from(await input.file.arrayBuffer());
    fs.writeFileSync(path.join(uploadsDir, safeFileName), buffer);
    finalUrl = `/api/uploads/${safeFileName}`;
  }
  const db = getDb();
  const maxSort = db
    .prepare("SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM gallery_images")
    .get() as { max_sort: number };
  const res = db
    .prepare(
      "INSERT INTO gallery_images (title, category, image_url, alt_text, sort_order) VALUES (?, ?, ?, ?, ?)"
    )
    .run(
      input.title,
      input.category,
      finalUrl,
      input.alt_text,
      maxSort.max_sort + 1
    );
  return db
    .prepare("SELECT * FROM gallery_images WHERE id = ?")
    .get(Number(res.lastInsertRowid)) as unknown as GalleryImageRecord;
}

export async function adminDeleteGalleryImage(id: number): Promise<boolean> {
  if (isSupabaseConfigured()) {
    await deleteGalleryImageSupabase(id);
    return true;
  }
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM gallery_images WHERE id = ?")
    .get(id) as unknown as GalleryImageRecord | undefined;
  if (!existing) return false;
  db.prepare("DELETE FROM gallery_images WHERE id = ?").run(id);
  if (existing.image_url.startsWith("/api/uploads/")) {
    const localPath = path.join(
      process.cwd(),
      "data",
      "uploads",
      path.basename(existing.image_url)
    );
    if (fs.existsSync(localPath)) fs.unlinkSync(localPath);
  }
  return true;
}

export async function adminAddTestimonial(input: {
  customer_name: string;
  service_tag: string;
  rating: number;
  quote: string;
  is_featured: boolean;
}): Promise<TestimonialRecord> {
  if (isSupabaseConfigured()) {
    return addTestimonialSupabase(input);
  }
  const db = getDb();
  const res = db
    .prepare(
      "INSERT INTO testimonials (customer_name, service_tag, rating, quote, is_featured) VALUES (?, ?, ?, ?, ?)"
    )
    .run(
      input.customer_name,
      input.service_tag,
      input.rating,
      input.quote,
      input.is_featured ? 1 : 0
    );
  return db
    .prepare("SELECT * FROM testimonials WHERE id = ?")
    .get(Number(res.lastInsertRowid)) as unknown as TestimonialRecord;
}

export async function adminUpdateTestimonial(
  id: number,
  patch: Partial<{
    customer_name: string;
    service_tag: string;
    rating: number;
    quote: string;
    is_featured: boolean;
  }>
): Promise<TestimonialRecord | null> {
  if (isSupabaseConfigured()) {
    return updateTestimonialSupabase(id, patch);
  }
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM testimonials WHERE id = ?")
    .get(id) as unknown as TestimonialRecord | undefined;
  if (!existing) return null;
  db.prepare(
    "UPDATE testimonials SET customer_name = ?, service_tag = ?, rating = ?, quote = ?, is_featured = ? WHERE id = ?"
  ).run(
    patch.customer_name ?? existing.customer_name,
    patch.service_tag ?? existing.service_tag,
    patch.rating ?? existing.rating,
    patch.quote ?? existing.quote,
    patch.is_featured !== undefined
      ? patch.is_featured
        ? 1
        : 0
      : existing.is_featured,
    id
  );
  return db
    .prepare("SELECT * FROM testimonials WHERE id = ?")
    .get(id) as unknown as TestimonialRecord;
}

export async function adminDeleteTestimonial(id: number): Promise<boolean> {
  if (isSupabaseConfigured()) {
    await deleteTestimonialSupabase(id);
    return true;
  }
  const res = getDb()
    .prepare("DELETE FROM testimonials WHERE id = ?")
    .run(id);
  return res.changes > 0;
}

export async function adminAddOffer(input: {
  title: string;
  subtitle: string;
  original_price_lkr: number | null;
  offer_price_lkr: number | null;
  badge_text: string;
  benefits: string[];
  image_url: string | null;
  valid_until: string | null;
  is_active: boolean;
}): Promise<SpecialOfferRecord> {
  if (isSupabaseConfigured()) {
    return addOfferSupabase(input);
  }
  const db = getDb();
  const maxSort = db
    .prepare("SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM special_offers")
    .get() as { max_sort: number };
  const res = db
    .prepare(
      `INSERT INTO special_offers
        (title, subtitle, original_price_lkr, offer_price_lkr, badge_text, benefits_json, image_url, valid_until, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.title,
      input.subtitle,
      input.original_price_lkr,
      input.offer_price_lkr,
      input.badge_text,
      JSON.stringify(input.benefits),
      input.image_url,
      input.valid_until,
      input.is_active ? 1 : 0,
      maxSort.max_sort + 1
    );
  const row = db
    .prepare("SELECT * FROM special_offers WHERE id = ?")
    .get(Number(res.lastInsertRowid)) as Record<string, unknown>;
  return {
    ...(row as unknown as SpecialOfferRecord),
    benefits: input.benefits,
  };
}

export async function adminUpdateOffer(
  id: number,
  patch: Partial<{
    title: string;
    subtitle: string;
    original_price_lkr: number | null;
    offer_price_lkr: number | null;
    badge_text: string;
    benefits: string[];
    image_url: string | null;
    valid_until: string | null;
    is_active: boolean;
  }>
): Promise<SpecialOfferRecord | null> {
  if (isSupabaseConfigured()) {
    const sbPatch: Record<string, unknown> = { ...patch };
    if (patch.benefits !== undefined) {
      sbPatch.benefits_json = patch.benefits;
      delete sbPatch.benefits;
    }
    return updateOfferSupabase(id, sbPatch);
  }
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM special_offers WHERE id = ?")
    .get(id) as
    | {
        title: string;
        subtitle: string;
        original_price_lkr: number | null;
        offer_price_lkr: number | null;
        badge_text: string;
        benefits_json: string;
        image_url: string | null;
        valid_until: string | null;
        is_active: number;
      }
    | undefined;
  if (!existing) return null;
  const benefits =
    patch.benefits ?? (JSON.parse(existing.benefits_json || "[]") as string[]);
  db.prepare(
    `UPDATE special_offers
     SET title = ?, subtitle = ?, original_price_lkr = ?, offer_price_lkr = ?,
         badge_text = ?, benefits_json = ?, image_url = ?, valid_until = ?, is_active = ?
     WHERE id = ?`
  ).run(
    patch.title ?? existing.title,
    patch.subtitle ?? existing.subtitle,
    patch.original_price_lkr !== undefined
      ? patch.original_price_lkr
      : existing.original_price_lkr,
    patch.offer_price_lkr !== undefined
      ? patch.offer_price_lkr
      : existing.offer_price_lkr,
    patch.badge_text ?? existing.badge_text,
    JSON.stringify(benefits),
    patch.image_url !== undefined ? patch.image_url : existing.image_url,
    patch.valid_until !== undefined ? patch.valid_until : existing.valid_until,
    patch.is_active !== undefined
      ? patch.is_active
        ? 1
        : 0
      : existing.is_active,
    id
  );
  const row = db
    .prepare("SELECT * FROM special_offers WHERE id = ?")
    .get(id) as Record<string, unknown>;
  return {
    ...(row as unknown as SpecialOfferRecord),
    benefits,
  };
}

export async function adminDeleteOffer(id: number): Promise<boolean> {
  if (isSupabaseConfigured()) {
    await deleteOfferSupabase(id);
    return true;
  }
  const res = getDb()
    .prepare("DELETE FROM special_offers WHERE id = ?")
    .run(id);
  return res.changes > 0;
}

export async function adminUpdateSettings(
  entries: Array<{ key: string; value: string }>
): Promise<SalonSettingsMap> {
  if (isSupabaseConfigured()) {
    return updateSettingsSupabase(entries);
  }
  const db = getDb();
  const stmt = db.prepare(
    `INSERT INTO salon_settings (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  );
  db.exec("BEGIN IMMEDIATE;");
  try {
    for (const item of entries) {
      stmt.run(item.key, item.value);
    }
    db.exec("COMMIT;");
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }
  return getSettingsMap(db);
}
