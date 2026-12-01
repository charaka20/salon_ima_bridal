import type { DatabaseSync } from "node:sqlite";
import { attachServicesToAppointments, expireStalePendingBookings } from "./booking-engine";
import { getSettingsMap } from "./db";
import { getColomboNow } from "./timezone";
import type {
  AppointmentRecord,
  BlockedDateRecord,
  BlockedSlotRecord,
  BridalConsultationRecord,
  BusinessHourRecord,
  GalleryImageRecord,
  SalonSettingsMap,
  ServiceCategory,
  ServiceItem,
  SpecialOfferRecord,
  TestimonialRecord,
} from "./types";

export interface PublicSalonData {
  categories: ServiceCategory[];
  services: ServiceItem[];
  businessHours: BusinessHourRecord[];
  blockedDates: BlockedDateRecord[];
  gallery: GalleryImageRecord[];
  testimonials: TestimonialRecord[];
  offers: SpecialOfferRecord[];
  settings: SalonSettingsMap;
}

export interface CustomerSummary {
  id: string | number;
  full_name: string;
  mobile: string;
  whatsapp: string;
  email: string | null;
  notes: string;
  created_at: string;
  appointment_count: number;
  confirmed_count: number;
  completed_count: number;
  last_appointment_date: string | null;
  total_spent_lkr: number;
}

export interface AdminDashboardData extends PublicSalonData {
  appointments: AppointmentRecord[];
  consultations: BridalConsultationRecord[];
  blockedSlots: BlockedSlotRecord[];
  customers: CustomerSummary[];
  stats: {
    totalAppointments: number;
    pendingCount: number;
    confirmedUpcomingCount: number;
    todayAppointmentsCount: number;
    completedCount: number;
    estimatedRevenueLkr: number;
    pendingConsultationsCount: number;
    totalCustomers: number;
  };
  colomboToday: string;
}

function parseOfferRow(row: {
  id: number;
  title: string;
  subtitle: string;
  original_price_lkr: number | null;
  offer_price_lkr: number | null;
  badge_text: string;
  benefits_json: string;
  image_url: string | null;
  valid_until: string | null;
  is_active: number;
  sort_order: number;
}): SpecialOfferRecord {
  let benefits: string[] = [];
  try {
    const parsed = JSON.parse(row.benefits_json || "[]");
    if (Array.isArray(parsed)) {
      benefits = parsed.map((b) => String(b));
    }
  } catch {
    benefits = [];
  }
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle,
    original_price_lkr: row.original_price_lkr,
    offer_price_lkr: row.offer_price_lkr,
    badge_text: row.badge_text,
    benefits,
    image_url: row.image_url,
    valid_until: row.valid_until,
    is_active: row.is_active,
    sort_order: row.sort_order,
  };
}

function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function getPublicSalonData(db: DatabaseSync): PublicSalonData {
  expireStalePendingBookings(db);

  const categories = db
    .prepare("SELECT * FROM service_categories ORDER BY sort_order ASC, id ASC")
    .all() as unknown as ServiceCategory[];

  const services = db
    .prepare(
      `SELECT s.*, c.slug AS category_slug, c.name AS category_name
       FROM services s
       JOIN service_categories c ON c.id = s.category_id
       ORDER BY c.sort_order ASC, s.sort_order ASC, s.id ASC`
    )
    .all() as unknown as ServiceItem[];

  const businessHours = db
    .prepare("SELECT * FROM business_hours ORDER BY day_of_week ASC")
    .all() as unknown as BusinessHourRecord[];

  const blockedDates = db
    .prepare("SELECT * FROM blocked_dates ORDER BY blocked_date ASC")
    .all() as unknown as BlockedDateRecord[];

  const gallery = db
    .prepare("SELECT * FROM gallery_images ORDER BY sort_order ASC, id DESC")
    .all() as unknown as GalleryImageRecord[];

  const testimonials = db
    .prepare("SELECT * FROM testimonials WHERE is_featured = 1 ORDER BY id DESC")
    .all() as unknown as TestimonialRecord[];

  const rawOffers = db
    .prepare(
      "SELECT * FROM special_offers WHERE is_active = 1 ORDER BY sort_order ASC, id DESC"
    )
    .all() as unknown as Array<Parameters<typeof parseOfferRow>[0]>;

  const settings = getSettingsMap(db);

  return toPlain({
    categories,
    services,
    businessHours,
    blockedDates,
    gallery,
    testimonials,
    offers: rawOffers.map(parseOfferRow),
    settings,
  });
}

export function getAdminDashboardData(db: DatabaseSync): AdminDashboardData {
  expireStalePendingBookings(db);
  const colomboToday = getColomboNow().dateStr;

  const categories = db
    .prepare("SELECT * FROM service_categories ORDER BY sort_order ASC, id ASC")
    .all() as unknown as ServiceCategory[];

  const services = db
    .prepare(
      `SELECT s.*, c.slug AS category_slug, c.name AS category_name
       FROM services s
       JOIN service_categories c ON c.id = s.category_id
       ORDER BY c.sort_order ASC, s.sort_order ASC, s.id ASC`
    )
    .all() as unknown as ServiceItem[];

  const rawAppointments = db
    .prepare(
      `SELECT * FROM appointments
       ORDER BY appointment_date DESC, start_minutes ASC, id DESC`
    )
    .all() as unknown as Array<Omit<AppointmentRecord, "services">>;

  const appointments = attachServicesToAppointments(db, rawAppointments);

  const consultations = db
    .prepare(
      `SELECT * FROM bridal_consultations
       ORDER BY
         CASE status WHEN 'pending' THEN 0 WHEN 'contacted' THEN 1 ELSE 2 END,
         preferred_consultation_date ASC,
         id DESC`
    )
    .all() as unknown as BridalConsultationRecord[];

  const businessHours = db
    .prepare("SELECT * FROM business_hours ORDER BY day_of_week ASC")
    .all() as unknown as BusinessHourRecord[];

  const blockedDates = db
    .prepare("SELECT * FROM blocked_dates ORDER BY blocked_date ASC")
    .all() as unknown as BlockedDateRecord[];

  const blockedSlots = db
    .prepare("SELECT * FROM blocked_slots ORDER BY slot_date ASC, start_time ASC")
    .all() as unknown as BlockedSlotRecord[];

  const gallery = db
    .prepare("SELECT * FROM gallery_images ORDER BY sort_order ASC, id DESC")
    .all() as unknown as GalleryImageRecord[];

  const testimonials = db
    .prepare("SELECT * FROM testimonials ORDER BY id DESC")
    .all() as unknown as TestimonialRecord[];

  const rawOffers = db
    .prepare("SELECT * FROM special_offers ORDER BY sort_order ASC, id DESC")
    .all() as unknown as Array<Parameters<typeof parseOfferRow>[0]>;

  const customers = db
    .prepare(
      `SELECT
         c.id, c.full_name, c.mobile, c.whatsapp, c.email, c.notes, c.created_at,
         COUNT(a.id) AS appointment_count,
         SUM(CASE WHEN a.status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed_count,
         SUM(CASE WHEN a.status = 'completed' THEN 1 ELSE 0 END) AS completed_count,
         MAX(a.appointment_date) AS last_appointment_date,
         COALESCE(SUM(CASE WHEN a.status IN ('confirmed', 'completed') THEN a.total_estimated_lkr ELSE 0 END), 0) AS total_spent_lkr
       FROM customers c
       LEFT JOIN appointments a ON a.customer_id = c.id
       GROUP BY c.id
       ORDER BY MAX(a.appointment_date) DESC, c.id DESC`
    )
    .all() as unknown as CustomerSummary[];

  const settings = getSettingsMap(db);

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

  return toPlain({
    categories,
    services,
    businessHours,
    blockedDates,
    blockedSlots,
    gallery,
    testimonials,
    offers: rawOffers.map(parseOfferRow),
    settings,
    appointments,
    consultations,
    customers,
    stats,
    colomboToday,
  });
}
