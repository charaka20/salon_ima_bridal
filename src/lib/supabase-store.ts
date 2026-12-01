import crypto from "node:crypto";
import path from "node:path";
import {
  createServerDataClient,
  isSupabaseAdminConfigured,
} from "@/utils/supabase/admin";
import { hashPassword, verifyPassword } from "./auth";
import {
  type AdminAppointmentAction,
  BookingConflictError,
  BookingValidationError,
  type CreateBookingInput,
  type CreateBridalConsultationInput,
  type DateAvailabilityResult,
  type TimeSlotAvailability,
} from "./booking-engine";
import type {
  AdminDashboardData,
  CustomerSummary,
  PublicSalonData,
} from "./salon-queries";
import {
  getColomboNow,
  getDayOfWeek,
  isValidDateString,
  minutesToTime,
  timeToMinutes,
} from "./timezone";
import type {
  AppointmentRecord,
  AppointmentServiceSnapshot,
  AppointmentStatus,
  BlockedDateRecord,
  BlockedSlotRecord,
  BridalConsultationRecord,
  BridalConsultationStatus,
  BusinessHourRecord,
  GalleryImageRecord,
  SalonSettingsMap,
  ServiceCategory,
  ServiceItem,
  SpecialOfferRecord,
  TestimonialRecord,
} from "./types";

function boolNum(val: unknown): number {
  return val ? 1 : 0;
}

function mapCategory(row: Record<string, unknown>): ServiceCategory {
  return {
    id: Number(row.id),
    slug: String(row.slug),
    name: String(row.name),
    description: String(row.description || ""),
    sort_order: Number(row.sort_order || 0),
    is_bridal: boolNum(row.is_bridal),
  };
}

function mapService(
  row: Record<string, unknown>,
  catMap?: Map<number, ServiceCategory>
): ServiceItem {
  const catId = Number(row.category_id);
  const cat = catMap?.get(catId);
  return {
    id: Number(row.id),
    category_id: catId,
    category_slug: cat?.slug ?? (row.category_slug as string | undefined),
    category_name: cat?.name ?? (row.category_name as string | undefined),
    name: String(row.name),
    description: String(row.description || ""),
    duration_minutes: Number(row.duration_minutes),
    price_lkr:
      row.price_lkr === null || row.price_lkr === undefined
        ? null
        : Number(row.price_lkr),
    is_consultation: boolNum(row.is_consultation),
    is_available: boolNum(row.is_available),
    sort_order: Number(row.sort_order || 0),
  };
}

function mapBusinessHour(row: Record<string, unknown>): BusinessHourRecord {
  return {
    id: Number(row.id),
    day_of_week: Number(row.day_of_week),
    day_name: String(row.day_name),
    is_open: boolNum(row.is_open),
    open_time: String(row.open_time),
    close_time: String(row.close_time),
    break_start: row.break_start ? String(row.break_start) : null,
    break_end: row.break_end ? String(row.break_end) : null,
  };
}

function mapOffer(row: Record<string, unknown>): SpecialOfferRecord {
  const rawBenefits = row.benefits_json;
  const benefits = Array.isArray(rawBenefits)
    ? rawBenefits.map((b) => String(b))
    : [];
  return {
    id: Number(row.id),
    title: String(row.title),
    subtitle: String(row.subtitle || ""),
    original_price_lkr:
      row.original_price_lkr !== null && row.original_price_lkr !== undefined
        ? Number(row.original_price_lkr)
        : null,
    offer_price_lkr:
      row.offer_price_lkr !== null && row.offer_price_lkr !== undefined
        ? Number(row.offer_price_lkr)
        : null,
    badge_text: String(row.badge_text || "Special Offer"),
    benefits,
    image_url: row.image_url ? String(row.image_url) : null,
    valid_until: row.valid_until ? String(row.valid_until) : null,
    is_active: boolNum(row.is_active),
    sort_order: Number(row.sort_order || 0),
  };
}

function mapAppointment(
  row: Record<string, unknown>,
  snapshots: AppointmentServiceSnapshot[] = []
): AppointmentRecord {
  return {
    id: String(row.id),
    booking_ref: String(row.booking_ref),
    customer_id: row.customer_id ? String(row.customer_id) : null,
    customer_name: String(row.customer_name),
    customer_mobile: String(row.customer_mobile),
    customer_whatsapp: String(row.customer_whatsapp),
    customer_email: row.customer_email ? String(row.customer_email) : null,
    appointment_date: String(row.appointment_date),
    start_time: String(row.start_time),
    end_time: String(row.end_time),
    start_minutes: Number(row.start_minutes),
    end_minutes: Number(row.end_minutes),
    total_duration_minutes: Number(row.total_duration_minutes),
    total_estimated_lkr: Number(row.total_estimated_lkr || 0),
    status: String(row.status) as AppointmentStatus,
    customer_notes: String(row.customer_notes || ""),
    internal_note: String(row.internal_note || ""),
    hold_expires_at: row.hold_expires_at ? String(row.hold_expires_at) : null,
    created_at: String(row.created_at || ""),
    updated_at: String(row.updated_at || ""),
    services: snapshots,
  };
}

function buildSettingsMap(
  rows: Array<{ key: string; value: string }> | null
): SalonSettingsMap {
  const defaults: SalonSettingsMap = {
    salon_name: "Salon Ima & Bridal",
    owner_name: "Imalka",
    tagline: "Beauty Is Our Passion",
    address: "Colombo Road, Avissawella, Sri Lanka",
    whatsapp_number: "94771234567",
    phone_display: "+94 77 123 4567",
    email: "hello@salonima.lk",
    instagram_url: "https://instagram.com/salonimaandbridal",
    facebook_url: "https://facebook.com/salonimaandbridal",
    pending_hold_minutes: "30",
    slot_interval_minutes: "30",
    payment_policy:
      "Pay directly at the salon upon completion of your appointment. No online card payment or advance deposit is required for standard salon bookings.",
    google_maps_url: "https://maps.google.com/?q=Avissawella,Sri+Lanka",
  };
  for (const r of rows || []) {
    defaults[r.key] = r.value;
  }
  return defaults;
}

function translateRpcError(err: { message?: string } | null): never {
  const msg = err?.message || "Database operation failed.";
  if (msg.startsWith("VALIDATION:")) {
    throw new BookingValidationError(msg.slice("VALIDATION:".length));
  }
  if (msg.startsWith("CONFLICT:")) {
    throw new BookingConflictError(msg.slice("CONFLICT:".length));
  }
  throw new BookingValidationError(msg, 500, "SUPABASE_ERROR");
}

function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number
): boolean {
  return aStart < bEnd && aEnd > bStart;
}

export async function getPublicSalonDataSupabase(): Promise<PublicSalonData> {
  const supabase = createServerDataClient(false);

  // Best-effort expire stale holds
  await supabase.rpc("expire_stale_pending_bookings");

  const [
    catRes,
    svcRes,
    hoursRes,
    blockedDatesRes,
    galleryRes,
    testimonialsRes,
    offersRes,
    settingsRes,
  ] = await Promise.all([
    supabase
      .from("service_categories")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("services")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("business_hours")
      .select("*")
      .order("day_of_week", { ascending: true }),
    supabase
      .from("blocked_dates")
      .select("*")
      .order("blocked_date", { ascending: true }),
    supabase
      .from("gallery_images")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: false }),
    supabase
      .from("testimonials")
      .select("*")
      .eq("is_featured", true)
      .order("id", { ascending: false }),
    supabase
      .from("special_offers")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("id", { ascending: false }),
    supabase.from("salon_settings").select("key, value"),
  ]);

  if (catRes.error) throw new Error(catRes.error.message);
  if (svcRes.error) throw new Error(svcRes.error.message);

  const categories = (catRes.data || []).map(mapCategory);
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const services = (svcRes.data || [])
    .map((row) => mapService(row, catMap))
    .sort((a, b) => {
      const ca = catMap.get(a.category_id)?.sort_order ?? 0;
      const cb = catMap.get(b.category_id)?.sort_order ?? 0;
      return ca - cb || a.sort_order - b.sort_order || a.id - b.id;
    });

  return {
    categories,
    services,
    businessHours: (hoursRes.data || []).map(mapBusinessHour),
    blockedDates: (blockedDatesRes.data || []) as BlockedDateRecord[],
    gallery: (galleryRes.data || []) as GalleryImageRecord[],
    testimonials: (testimonialsRes.data || []).map((t) => ({
      ...(t as Omit<TestimonialRecord, "is_featured">),
      is_featured: boolNum((t as { is_featured: boolean }).is_featured),
    })),
    offers: (offersRes.data || []).map(mapOffer),
    settings: buildSettingsMap(
      (settingsRes.data || []) as Array<{ key: string; value: string }>
    ),
  };
}

export async function getAvailableTimeSlotsSupabase(
  dateStr: string,
  totalDurationMinutes: number,
  options?: { excludeAppointmentId?: string | number }
): Promise<DateAvailabilityResult> {
  if (!isValidDateString(dateStr)) {
    throw new BookingValidationError("Please choose a valid date (YYYY-MM-DD).");
  }
  if (!Number.isFinite(totalDurationMinutes) || totalDurationMinutes <= 0) {
    throw new BookingValidationError("Please select at least one service first.");
  }

  const colomboNow = getColomboNow();
  if (dateStr < colomboNow.dateStr) {
    return {
      date: dateStr,
      is_open: false,
      closed_reason: "Past dates cannot be booked.",
      total_duration_minutes: totalDurationMinutes,
      slots: [],
    };
  }

  const supabase = createServerDataClient(false);
  const dayOfWeek = getDayOfWeek(dateStr);

  const [blockedDateRes, hoursRes, settingsRes, blockedSlotsRes, occupiedRes] =
    await Promise.all([
      supabase
        .from("blocked_dates")
        .select("reason")
        .eq("blocked_date", dateStr)
        .maybeSingle(),
      supabase
        .from("business_hours")
        .select("*")
        .eq("day_of_week", dayOfWeek)
        .maybeSingle(),
      supabase
        .from("salon_settings")
        .select("key, value")
        .eq("key", "slot_interval_minutes")
        .maybeSingle(),
      supabase.from("blocked_slots").select("*").eq("slot_date", dateStr),
      supabase.rpc("get_occupied_slots_for_date", { p_date: dateStr }),
    ]);

  if (blockedDateRes.data) {
    return {
      date: dateStr,
      is_open: false,
      closed_reason:
        blockedDateRes.data.reason || "Salon is closed on this date.",
      total_duration_minutes: totalDurationMinutes,
      slots: [],
    };
  }

  if (!hoursRes.data || !hoursRes.data.is_open) {
    return {
      date: dateStr,
      is_open: false,
      closed_reason: "Salon is closed on this day of the week.",
      total_duration_minutes: totalDurationMinutes,
      slots: [],
    };
  }

  const hours = mapBusinessHour(hoursRes.data);
  const intervalMinutes = Math.max(
    15,
    Number(settingsRes.data?.value || 30)
  );
  const openMinutes = timeToMinutes(hours.open_time);
  const closeMinutes = timeToMinutes(hours.close_time);

  const occupied: Array<{ start: number; end: number; reason: string }> = [];

  if (hours.break_start && hours.break_end) {
    occupied.push({
      start: timeToMinutes(hours.break_start),
      end: timeToMinutes(hours.break_end),
      reason: "Salon break",
    });
  }

  for (const bs of (blockedSlotsRes.data || []) as BlockedSlotRecord[]) {
    occupied.push({
      start: timeToMinutes(bs.start_time),
      end: timeToMinutes(bs.end_time),
      reason: bs.reason || "Unavailable",
    });
  }

  const excludeStr =
    options?.excludeAppointmentId !== undefined
      ? String(options.excludeAppointmentId)
      : undefined;

  for (const appt of (occupiedRes.data || []) as Array<{
    id: string;
    start_minutes: number;
    end_minutes: number;
    status: string;
  }>) {
    if (excludeStr && String(appt.id) === excludeStr) continue;
    occupied.push({
      start: appt.start_minutes,
      end: appt.end_minutes,
      reason:
        appt.status === "pending"
          ? "Temporarily held by another request"
          : "Already booked",
    });
  }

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

export async function createAtomicBookingSupabase(
  input: CreateBookingInput
): Promise<AppointmentRecord> {
  const uniqueServiceIds = Array.from(
    new Set(
      (input.service_ids || []).map((id) => Number(id)).filter((id) => id > 0)
    )
  );
  if (uniqueServiceIds.length === 0) {
    throw new BookingValidationError("Please select at least one service.");
  }
  if (!isValidDateString(input.appointment_date)) {
    throw new BookingValidationError("Please select a valid appointment date.");
  }

  const supabase = createServerDataClient(false);
  const { data, error } = await supabase.rpc("create_atomic_booking", {
    p_service_ids: uniqueServiceIds,
    p_appointment_date: input.appointment_date,
    p_start_time: input.start_time,
    p_customer_name: input.customer_name,
    p_customer_mobile: input.customer_mobile,
    p_customer_whatsapp: input.customer_whatsapp,
    p_customer_email: input.customer_email || null,
    p_customer_notes: input.customer_notes || "",
  });

  if (error) {
    translateRpcError(error);
  }

  const payload = data as Record<string, unknown>;
  const snapshots = ((payload.services as Array<Record<string, unknown>>) || []).map(
    (s) => ({
      id: Number(s.id),
      appointment_id: String(s.appointment_id),
      service_id: s.service_id ? Number(s.service_id) : null,
      service_name_snapshot: String(s.service_name_snapshot),
      price_lkr_snapshot:
        s.price_lkr_snapshot !== null && s.price_lkr_snapshot !== undefined
          ? Number(s.price_lkr_snapshot)
          : null,
      duration_minutes_snapshot: Number(s.duration_minutes_snapshot),
      is_consultation_snapshot: boolNum(s.is_consultation_snapshot),
    })
  );

  return mapAppointment(payload, snapshots);
}

export async function lookupCustomerBookingSupabase(
  ref: string,
  mobileDigits: string
): Promise<Omit<AppointmentRecord, "internal_note"> | null> {
  const supabase = createServerDataClient(false);
  const { data, error } = await supabase.rpc("lookup_customer_booking", {
    p_ref: ref,
    p_mobile_digits: mobileDigits,
  });

  if (error) throw new Error(error.message);
  if (!data) return null;

  const payload = data as Record<string, unknown>;
  const snapshots = ((payload.services as Array<Record<string, unknown>>) || []).map(
    (s) => ({
      id: Number(s.id),
      appointment_id: String(s.appointment_id),
      service_id: s.service_id ? Number(s.service_id) : null,
      service_name_snapshot: String(s.service_name_snapshot),
      price_lkr_snapshot:
        s.price_lkr_snapshot !== null && s.price_lkr_snapshot !== undefined
          ? Number(s.price_lkr_snapshot)
          : null,
      duration_minutes_snapshot: Number(s.duration_minutes_snapshot),
      is_consultation_snapshot: boolNum(s.is_consultation_snapshot),
    })
  );

  const full = mapAppointment(payload, snapshots);
  const { internal_note: _omit, ...publicBooking } = full;
  void _omit;
  return publicBooking;
}

export async function createBridalConsultationSupabase(
  input: CreateBridalConsultationInput
): Promise<BridalConsultationRecord> {
  if (!isValidDateString(input.wedding_date)) {
    throw new BookingValidationError("Please choose a valid wedding date.");
  }
  if (!isValidDateString(input.preferred_consultation_date)) {
    throw new BookingValidationError(
      "Please choose a valid preferred consultation date."
    );
  }

  const supabase = createServerDataClient(false);
  const { data, error } = await supabase.rpc("create_bridal_consultation", {
    p_bridal_service_type: input.bridal_service_type,
    p_wedding_date: input.wedding_date,
    p_event_location: input.event_location,
    p_preferred_consultation_date: input.preferred_consultation_date,
    p_customer_name: input.customer_name,
    p_customer_mobile: input.customer_mobile,
    p_customer_whatsapp: input.customer_whatsapp,
    p_customer_email: input.customer_email || null,
    p_notes: input.notes || "",
  });

  if (error) {
    translateRpcError(error);
  }

  return data as BridalConsultationRecord;
}

export async function verifyAdminLoginSupabase(
  email: string,
  password: string
): Promise<{
  id: string;
  email: string;
  name: string;
  role: string;
} | null> {
  const normalizedEmail = email.trim().toLowerCase();

  if (isSupabaseAdminConfigured()) {
    const supabase = createServerDataClient(true);
    const { data: existingAdmin } = await supabase
      .from("admins")
      .select("id, email, full_name, password_hash, role")
      .eq("email", normalizedEmail)
      .maybeSingle();

    if (existingAdmin && existingAdmin.password_hash) {
      if (!verifyPassword(password, existingAdmin.password_hash)) {
        return null;
      }
      return {
        id: String(existingAdmin.id),
        email: existingAdmin.email,
        name: existingAdmin.full_name,
        role: existingAdmin.role,
      };
    }

    // Seed initial owner admin on first login if admins table has no password_hash yet
    const defaultEmail = (
      process.env.ADMIN_DEFAULT_EMAIL || "imalka@salonima.lk"
    ).toLowerCase();
    const defaultPass = process.env.ADMIN_DEFAULT_PASSWORD || "SalonIma@2026";
    if (normalizedEmail === defaultEmail && password === defaultPass) {
      const hashed = hashPassword(defaultPass);
      const { data: inserted } = await supabase
        .from("admins")
        .upsert(
          {
            email: defaultEmail,
            full_name: "Imalka",
            password_hash: hashed,
            role: "owner",
          },
          { onConflict: "email" }
        )
        .select("id, email, full_name, role")
        .single();

      if (inserted) {
        return {
          id: String(inserted.id),
          email: inserted.email,
          name: inserted.full_name,
          role: inserted.role,
        };
      }
    }
    return null;
  }

  // Fallback check against env credentials when SUPABASE_SERVICE_ROLE_KEY is not yet set
  const defaultEmail = (
    process.env.ADMIN_DEFAULT_EMAIL || "imalka@salonima.lk"
  ).toLowerCase();
  const defaultPass = process.env.ADMIN_DEFAULT_PASSWORD || "SalonIma@2026";
  if (normalizedEmail === defaultEmail && password === defaultPass) {
    return {
      id: "owner-1",
      email: defaultEmail,
      name: "Imalka",
      role: "owner",
    };
  }
  return null;
}

export async function getAdminDashboardDataSupabase(): Promise<AdminDashboardData> {
  const supabase = createServerDataClient(true);
  await supabase.rpc("expire_stale_pending_bookings");
  const colomboToday = getColomboNow().dateStr;

  const [
    catRes,
    svcRes,
    apptRes,
    snapRes,
    consultRes,
    hoursRes,
    blockedDatesRes,
    blockedSlotsRes,
    galleryRes,
    testimonialsRes,
    offersRes,
    customersRes,
    settingsRes,
  ] = await Promise.all([
    supabase
      .from("service_categories")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("services")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("appointments")
      .select("*")
      .order("appointment_date", { ascending: false })
      .order("start_minutes", { ascending: true }),
    supabase
      .from("appointment_services")
      .select("*")
      .order("id", { ascending: true }),
    supabase
      .from("bridal_consultations")
      .select("*")
      .order("preferred_consultation_date", { ascending: true }),
    supabase
      .from("business_hours")
      .select("*")
      .order("day_of_week", { ascending: true }),
    supabase
      .from("blocked_dates")
      .select("*")
      .order("blocked_date", { ascending: true }),
    supabase
      .from("blocked_slots")
      .select("*")
      .order("slot_date", { ascending: true })
      .order("start_time", { ascending: true }),
    supabase
      .from("gallery_images")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: false }),
    supabase.from("testimonials").select("*").order("id", { ascending: false }),
    supabase
      .from("special_offers")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: false }),
    supabase.from("customers").select("*").order("created_at", { ascending: false }),
    supabase.from("salon_settings").select("key, value"),
  ]);

  const categories = (catRes.data || []).map(mapCategory);
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const services = (svcRes.data || []).map((s) => mapService(s, catMap));

  const snapByAppt = new Map<string, AppointmentServiceSnapshot[]>();
  for (const s of (snapRes.data || []) as Array<Record<string, unknown>>) {
    const key = String(s.appointment_id);
    const list = snapByAppt.get(key) || [];
    list.push({
      id: Number(s.id),
      appointment_id: key,
      service_id: s.service_id ? Number(s.service_id) : null,
      service_name_snapshot: String(s.service_name_snapshot),
      price_lkr_snapshot:
        s.price_lkr_snapshot !== null && s.price_lkr_snapshot !== undefined
          ? Number(s.price_lkr_snapshot)
          : null,
      duration_minutes_snapshot: Number(s.duration_minutes_snapshot),
      is_consultation_snapshot: boolNum(s.is_consultation_snapshot),
    });
    snapByAppt.set(key, list);
  }

  const appointments = (apptRes.data || []).map((a) =>
    mapAppointment(a, snapByAppt.get(String(a.id)) || [])
  );

  const consultations = (consultRes.data || []) as BridalConsultationRecord[];

  const customers: CustomerSummary[] = (customersRes.data || []).map((c) => {
    const custAppts = appointments.filter(
      (a) =>
        a.customer_id === String(c.id) || a.customer_mobile === String(c.mobile)
    );
    const lastDate =
      custAppts.length > 0
        ? custAppts.reduce(
            (max, a) => (a.appointment_date > max ? a.appointment_date : max),
            custAppts[0].appointment_date
          )
        : null;
    return {
      id: String(c.id),
      full_name: String(c.full_name),
      mobile: String(c.mobile),
      whatsapp: String(c.whatsapp),
      email: c.email ? String(c.email) : null,
      notes: String(c.notes || ""),
      created_at: String(c.created_at || ""),
      appointment_count: custAppts.length,
      confirmed_count: custAppts.filter((a) => a.status === "confirmed").length,
      completed_count: custAppts.filter((a) => a.status === "completed").length,
      last_appointment_date: lastDate,
      total_spent_lkr: custAppts
        .filter((a) => a.status === "confirmed" || a.status === "completed")
        .reduce((sum, a) => sum + (a.total_estimated_lkr || 0), 0),
    };
  });

  const stats = {
    totalAppointments: appointments.length,
    pendingCount: appointments.filter((a) => a.status === "pending").length,
    confirmedUpcomingCount: appointments.filter(
      (a) => a.status === "confirmed" && a.appointment_date >= colomboToday
    ).length,
    todayAppointmentsCount: appointments.filter(
      (a) =>
        a.appointment_date === colomboToday &&
        (a.status === "pending" || a.status === "confirmed")
    ).length,
    completedCount: appointments.filter((a) => a.status === "completed").length,
    estimatedRevenueLkr: appointments
      .filter((a) => a.status === "confirmed" || a.status === "completed")
      .reduce((sum, a) => sum + (a.total_estimated_lkr || 0), 0),
    pendingConsultationsCount: consultations.filter(
      (c) => c.status === "pending"
    ).length,
    totalCustomers: customers.length,
  };

  return {
    categories,
    services,
    businessHours: (hoursRes.data || []).map(mapBusinessHour),
    blockedDates: (blockedDatesRes.data || []) as BlockedDateRecord[],
    blockedSlots: (blockedSlotsRes.data || []) as BlockedSlotRecord[],
    gallery: (galleryRes.data || []) as GalleryImageRecord[],
    testimonials: (testimonialsRes.data || []).map((t) => ({
      ...(t as Omit<TestimonialRecord, "is_featured">),
      is_featured: boolNum((t as { is_featured: boolean }).is_featured),
    })),
    offers: (offersRes.data || []).map(mapOffer),
    settings: buildSettingsMap(
      (settingsRes.data || []) as Array<{ key: string; value: string }>
    ),
    appointments,
    consultations,
    customers,
    stats,
    colomboToday,
  };
}

export async function updateAppointmentByAdminSupabase(
  appointmentId: string,
  action: AdminAppointmentAction,
  payload?: {
    appointment_date?: string;
    start_time?: string;
    internal_note?: string;
  }
): Promise<AppointmentRecord> {
  const supabase = createServerDataClient(true);
  await supabase.rpc("expire_stale_pending_bookings");

  const { data: apptRow, error: fetchErr } = await supabase
    .from("appointments")
    .select("*")
    .eq("id", appointmentId)
    .maybeSingle();

  if (fetchErr) throw new Error(fetchErr.message);
  if (!apptRow) {
    throw new BookingValidationError("Appointment not found.", 404, "NOT_FOUND");
  }

  const appt = mapAppointment(apptRow);
  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (action === "update_note") {
    updates.internal_note = payload?.internal_note ?? "";
  } else if (action === "confirm") {
    if (appt.status === "declined" || appt.status === "cancelled") {
      throw new BookingValidationError(
        `Cannot confirm an appointment that is ${appt.status}.`
      );
    }
    const { data: conflicts } = await supabase
      .from("appointments")
      .select("booking_ref")
      .eq("appointment_date", appt.appointment_date)
      .neq("id", appointmentId)
      .in("status", ["pending", "confirmed"])
      .lt("start_minutes", appt.end_minutes)
      .gt("end_minutes", appt.start_minutes)
      .limit(1);

    if (conflicts && conflicts.length > 0) {
      throw new BookingConflictError(
        `Cannot confirm: overlaps with appointment ${conflicts[0].booking_ref}.`
      );
    }

    updates.status = "confirmed";
    updates.hold_expires_at = null;
    if (payload?.internal_note !== undefined) {
      updates.internal_note = payload.internal_note;
    }
  } else if (action === "decline" || action === "cancel") {
    updates.status = action === "decline" ? "declined" : "cancelled";
    updates.hold_expires_at = null;
    if (payload?.internal_note !== undefined) {
      updates.internal_note = payload.internal_note;
    }
  } else if (action === "complete") {
    updates.status = "completed";
    updates.hold_expires_at = null;
    if (payload?.internal_note !== undefined) {
      updates.internal_note = payload.internal_note;
    }
  } else if (action === "reschedule") {
    const newDate = payload?.appointment_date || appt.appointment_date;
    const newStartTime = payload?.start_time || appt.start_time;

    if (!isValidDateString(newDate)) {
      throw new BookingValidationError("Invalid reschedule date.");
    }

    const availability = await getAvailableTimeSlotsSupabase(
      newDate,
      appt.total_duration_minutes,
      { excludeAppointmentId: appointmentId }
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

    updates.appointment_date = newDate;
    updates.start_time = newStartTime;
    updates.end_time = minutesToTime(newEndMins);
    updates.start_minutes = newStartMins;
    updates.end_minutes = newEndMins;
    updates.status = "confirmed";
    updates.hold_expires_at = null;
    if (payload?.internal_note !== undefined) {
      updates.internal_note = payload.internal_note;
    }
  }

  const { data: updatedRow, error: updErr } = await supabase
    .from("appointments")
    .update(updates)
    .eq("id", appointmentId)
    .select("*")
    .single();

  if (updErr) throw new Error(updErr.message);

  const { data: snapRows } = await supabase
    .from("appointment_services")
    .select("*")
    .eq("appointment_id", appointmentId)
    .order("id", { ascending: true });

  const snapshots = ((snapRows || []) as Array<Record<string, unknown>>).map(
    (s) => ({
      id: Number(s.id),
      appointment_id: String(s.appointment_id),
      service_id: s.service_id ? Number(s.service_id) : null,
      service_name_snapshot: String(s.service_name_snapshot),
      price_lkr_snapshot:
        s.price_lkr_snapshot !== null && s.price_lkr_snapshot !== undefined
          ? Number(s.price_lkr_snapshot)
          : null,
      duration_minutes_snapshot: Number(s.duration_minutes_snapshot),
      is_consultation_snapshot: boolNum(s.is_consultation_snapshot),
    })
  );

  return mapAppointment(updatedRow, snapshots);
}

export async function updateConsultationByAdminSupabase(
  id: string,
  status?: BridalConsultationStatus,
  internalNote?: string
): Promise<BridalConsultationRecord> {
  const supabase = createServerDataClient(true);
  const { data: existing } = await supabase
    .from("bridal_consultations")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!existing) {
    throw new BookingValidationError("Bridal consultation not found.", 404);
  }

  const { data: updated, error } = await supabase
    .from("bridal_consultations")
    .update({
      status: status ?? existing.status,
      internal_note: internalNote ?? existing.internal_note,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) throw new Error(error.message);
  return updated as BridalConsultationRecord;
}

export async function createServiceSupabase(input: {
  category_id: number;
  name: string;
  description: string;
  duration_minutes: number;
  price_lkr: number | null;
  is_consultation: boolean;
  is_available: boolean;
}): Promise<ServiceItem> {
  const supabase = createServerDataClient(true);
  const { data: maxRow } = await supabase
    .from("services")
    .select("sort_order")
    .eq("category_id", input.category_id)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data, error } = await supabase
    .from("services")
    .insert({
      category_id: input.category_id,
      name: input.name,
      description: input.description,
      duration_minutes: input.duration_minutes,
      price_lkr: input.price_lkr,
      is_consultation: input.is_consultation,
      is_available: input.is_available,
      sort_order: Number(maxRow?.sort_order || 0) + 1,
    })
    .select("*")
    .single();

  if (error) throw new Error(error.message);
  return mapService(data);
}

export async function updateServiceSupabase(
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
): Promise<ServiceItem> {
  const supabase = createServerDataClient(true);
  const { data, error } = await supabase
    .from("services")
    .update({
      ...patch,
      updated_at: new Date().toISOString(),
    })
    .eq("id", serviceId)
    .select("*")
    .single();

  if (error) throw new Error(error.message);
  return mapService(data);
}

export async function deleteServiceSupabase(serviceId: number): Promise<void> {
  const supabase = createServerDataClient(true);
  const { error } = await supabase.from("services").delete().eq("id", serviceId);
  if (error) throw new Error(error.message);
}

export async function updateBusinessHoursSupabase(
  hours: Array<{
    day_of_week: number;
    is_open: boolean;
    open_time: string;
    close_time: string;
    break_start: string | null;
    break_end: string | null;
  }>
): Promise<BusinessHourRecord[]> {
  const supabase = createServerDataClient(true);
  for (const h of hours) {
    const { error } = await supabase
      .from("business_hours")
      .update({
        is_open: h.is_open,
        open_time: h.open_time,
        close_time: h.close_time,
        break_start: h.break_start,
        break_end: h.break_end,
      })
      .eq("day_of_week", h.day_of_week);
    if (error) throw new Error(error.message);
  }
  const { data, error } = await supabase
    .from("business_hours")
    .select("*")
    .order("day_of_week", { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []).map(mapBusinessHour);
}

export async function addBlockedDateSupabase(
  blocked_date: string,
  reason: string
): Promise<BlockedDateRecord> {
  const supabase = createServerDataClient(true);
  const { data, error } = await supabase
    .from("blocked_dates")
    .upsert({ blocked_date, reason }, { onConflict: "blocked_date" })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as BlockedDateRecord;
}

export async function deleteBlockedDateSupabase(id: number): Promise<void> {
  const supabase = createServerDataClient(true);
  const { error } = await supabase.from("blocked_dates").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function addBlockedSlotSupabase(input: {
  slot_date: string;
  start_time: string;
  end_time: string;
  reason: string;
}): Promise<BlockedSlotRecord> {
  const supabase = createServerDataClient(true);
  const { data, error } = await supabase
    .from("blocked_slots")
    .insert(input)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as BlockedSlotRecord;
}

export async function deleteBlockedSlotSupabase(id: number): Promise<void> {
  const supabase = createServerDataClient(true);
  const { error } = await supabase.from("blocked_slots").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function addGalleryImageSupabase(input: {
  title: string;
  category: string;
  alt_text: string;
  image_url?: string;
  file?: File | null;
}): Promise<GalleryImageRecord> {
  const supabase = createServerDataClient(true);
  let finalUrl = input.image_url || "";

  if (input.file && input.file.size > 0) {
    const ext = path.extname(input.file.name).toLowerCase() || ".jpg";
    const fileName = `gallery-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${ext}`;
    const buffer = Buffer.from(await input.file.arrayBuffer());
    const { error: uploadErr } = await supabase.storage
      .from("salon-gallery")
      .upload(fileName, buffer, {
        contentType: input.file.type || "image/jpeg",
        upsert: false,
      });

    if (uploadErr) {
      throw new Error(
        `Storage upload failed: ${uploadErr.message}. Ensure 'salon-gallery' bucket exists.`
      );
    }

    const { data: pub } = supabase.storage
      .from("salon-gallery")
      .getPublicUrl(fileName);
    finalUrl = pub.publicUrl;
  }

  const { data: maxRow } = await supabase
    .from("gallery_images")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data, error } = await supabase
    .from("gallery_images")
    .insert({
      title: input.title,
      category: input.category,
      image_url: finalUrl,
      alt_text: input.alt_text,
      sort_order: Number(maxRow?.sort_order || 0) + 1,
    })
    .select("*")
    .single();

  if (error) throw new Error(error.message);
  return data as GalleryImageRecord;
}

export async function deleteGalleryImageSupabase(id: number): Promise<void> {
  const supabase = createServerDataClient(true);
  const { error } = await supabase.from("gallery_images").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function addTestimonialSupabase(input: {
  customer_name: string;
  service_tag: string;
  rating: number;
  quote: string;
  is_featured: boolean;
}): Promise<TestimonialRecord> {
  const supabase = createServerDataClient(true);
  const { data, error } = await supabase
    .from("testimonials")
    .insert(input)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return {
    ...(data as Omit<TestimonialRecord, "is_featured">),
    is_featured: boolNum((data as { is_featured: boolean }).is_featured),
  };
}

export async function updateTestimonialSupabase(
  id: number,
  patch: Partial<{
    customer_name: string;
    service_tag: string;
    rating: number;
    quote: string;
    is_featured: boolean;
  }>
): Promise<TestimonialRecord> {
  const supabase = createServerDataClient(true);
  const { data, error } = await supabase
    .from("testimonials")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return {
    ...(data as Omit<TestimonialRecord, "is_featured">),
    is_featured: boolNum((data as { is_featured: boolean }).is_featured),
  };
}

export async function deleteTestimonialSupabase(id: number): Promise<void> {
  const supabase = createServerDataClient(true);
  const { error } = await supabase.from("testimonials").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function addOfferSupabase(input: {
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
  const supabase = createServerDataClient(true);
  const { data: maxRow } = await supabase
    .from("special_offers")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data, error } = await supabase
    .from("special_offers")
    .insert({
      title: input.title,
      subtitle: input.subtitle,
      original_price_lkr: input.original_price_lkr,
      offer_price_lkr: input.offer_price_lkr,
      badge_text: input.badge_text,
      benefits_json: input.benefits,
      image_url: input.image_url,
      valid_until: input.valid_until,
      is_active: input.is_active,
      sort_order: Number(maxRow?.sort_order || 0) + 1,
    })
    .select("*")
    .single();

  if (error) throw new Error(error.message);
  return mapOffer(data);
}

export async function updateOfferSupabase(
  id: number,
  patch: Partial<{
    title: string;
    subtitle: string;
    original_price_lkr: number | null;
    offer_price_lkr: number | null;
    badge_text: string;
    benefits_json: string[];
    image_url: string | null;
    valid_until: string | null;
    is_active: boolean;
  }>
): Promise<SpecialOfferRecord> {
  const supabase = createServerDataClient(true);
  const { data, error } = await supabase
    .from("special_offers")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return mapOffer(data);
}

export async function deleteOfferSupabase(id: number): Promise<void> {
  const supabase = createServerDataClient(true);
  const { error } = await supabase.from("special_offers").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function updateSettingsSupabase(
  entries: Array<{ key: string; value: string }>
): Promise<SalonSettingsMap> {
  const supabase = createServerDataClient(true);
  for (const item of entries) {
    const { error } = await supabase.from("salon_settings").upsert(
      {
        key: item.key,
        value: item.value,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" }
    );
    if (error) throw new Error(error.message);
  }
  const { data } = await supabase.from("salon_settings").select("key, value");
  return buildSettingsMap(
    (data || []) as Array<{ key: string; value: string }>
  );
}
